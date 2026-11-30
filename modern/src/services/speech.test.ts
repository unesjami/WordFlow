import {describe,it,expect,vi,afterEach} from 'vitest';
import {preferredVoices,speakEnglish,stopSpeech,getSpeechState} from './speech';
const voice=(name:string,lang:string)=>({name,lang,voiceURI:name,default:false,localService:true} as SpeechSynthesisVoice);
describe('pronunciation compatibility',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('keeps ordinary English voices while prioritizing natural voices',()=>{
  expect(preferredVoices([voice('English','en-US'),voice('French','fr-FR'),voice('Natural English','en-GB')]).map(v=>v.name)).toEqual(['Natural English','English']);
 });
 it('starts directly from the click even when the voice list is empty',()=>{
  class Utterance{lang='';constructor(public text:string){}}
  const speak=vi.fn(),cancel=vi.fn();
  vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[],speak,cancel,paused:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Hurricane Plans',vi.fn(),'test');
  expect(speak).toHaveBeenCalledTimes(1);
  expect(speak.mock.calls[0][0]).toMatchObject({text:'Hurricane Plans',lang:'en-US'});
  expect(getSpeechState()).toEqual({phase:'loading',owner:'test'});
 });
});

describe('interrupted speech recovery',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:()=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('English','en-US'),voice('English second','en-GB')],speak:vi.fn((u:Utterance)=>spoken.push(u)),cancel:vi.fn(),paused:false,speaking:false,pending:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  return {spoken,synth};
 }
 it('never replays with another voice after speech has started',()=>{
  const {spoken,synth}=setup(),error=vi.fn();
  speakEnglish('I like apples.',error,'test');
  expect(synth.cancel).not.toHaveBeenCalled();
  spoken[0].onstart?.();spoken[0].onerror?.();
  vi.advanceTimersByTime(5000);
  expect(spoken).toHaveLength(1);
  expect(getSpeechState().phase).toBe('idle');expect(error).not.toHaveBeenCalled();
 });
 it('retries only when a voice fails before playback starts',()=>{
  const {spoken}=setup(),error=vi.fn();
  speakEnglish('I like apples.',error,'test');
  spoken[0].onerror?.();vi.advanceTimersByTime(120);
  expect(spoken).toHaveLength(2);
  spoken[1].onstart?.();spoken[1].onend?.();
  expect(getSpeechState().phase).toBe('idle');expect(error).not.toHaveBeenCalled();
 });
 it('does not restart after the user stops playback',()=>{
  const {spoken}=setup(),error=vi.fn();
  speakEnglish('I like apples.',error,'test');
  spoken[0].onstart?.();spoken[0].onerror?.();stopSpeech();
  vi.advanceTimersByTime(500);
  expect(spoken).toHaveLength(1);expect(error).not.toHaveBeenCalled();
 });
});

describe('natural voice priority',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('prefers a natural network voice over an ordinary local voice, retaining local fallback',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:()=>void;onerror?:()=>void;constructor(public text:string){}}
  const natural={...voice('Google US English','en-US'),localService:false};
  const local=voice('Microsoft David','en-US');
  const spoken:Utterance[]=[];
  vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[local,natural],speak:(u:Utterance)=>spoken.push(u),cancel:vi.fn(),paused:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Natural voice example',vi.fn(),'voice-test');
  expect(spoken[0].voice).toEqual(natural);
  spoken[0].onerror?.();vi.advanceTimersByTime(120);
  expect(spoken[1].voice).toEqual(local);spoken[1].onstart?.();spoken[1].onend?.();
  speakEnglish('Natural voice example',vi.fn(),'voice-test');
  expect(spoken[2].voice).toEqual(natural);
 });
});
