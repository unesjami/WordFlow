import {describe,it,expect,vi,afterEach} from 'vitest';
import {preferredVoices,speakEnglish,stopSpeech,getSpeechState} from './speech';
const voice=(name:string,lang:string)=>({name,lang,voiceURI:name,default:false,localService:true} as SpeechSynthesisVoice);
describe('pronunciation compatibility',()=>{
 afterEach(()=>{stopSpeech();vi.unstubAllGlobals();});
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
