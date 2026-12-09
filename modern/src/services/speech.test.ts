import {describe,it,expect,vi,afterEach} from 'vitest';
import {preferredVoices,pronunciationLookupWord,speakEnglish,speakHistory,speakPersian,speakLesson,speakLearningText,stopSpeech,stopSpeechForOwner,getSpeechState} from './speech';
import {saveWord} from '../features/vocabulary/model';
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

describe('cold audio startup',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('lets a slow starting voice finish initialization on the first click',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:()=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('Google US English','en-US')],speak:(u:Utterance)=>{spoken.push(u);synth.speaking=true;},cancel:vi.fn(),resume:vi.fn(),speaking:false,paused:false,pending:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Apple',vi.fn(),'cold');
  expect(spoken).toHaveLength(1);expect(synth.resume).toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(synth.cancel).not.toHaveBeenCalled();
  spoken[0].onstart?.();synth.speaking=false;spoken[0].onend?.();
  vi.advanceTimersByTime(8000);expect(spoken).toHaveLength(1);expect(getSpeechState().phase).toBe('idle');
 });
 it('recovers from an explicit pre-start error even when speaking is stale and voices arrive late',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onerror?:()=>void;onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];let voices:SpeechSynthesisVoice[]=[];
  const synth={getVoices:()=>voices,speak:(u:Utterance)=>{spoken.push(u);synth.speaking=true;},cancel:vi.fn(()=>{synth.speaking=false;}),resume:vi.fn(),speaking:false,paused:false,pending:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('First click',vi.fn(),'cold');
  voices=[voice('Natural English','en-US')];
  spoken[0].onerror?.();vi.advanceTimersByTime(120);
  expect(spoken).toHaveLength(2);expect(spoken[1].voice).toEqual(voices[0]);
  spoken[1].onstart?.();synth.speaking=false;spoken[1].onend?.();
  expect(getSpeechState().phase).toBe('idle');
 });
});

describe('silent first-click completion and stalled engine recovery',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const preferred=voice('Google US English','en-US');
  const synth={getVoices:()=>[preferred,voice('Ordinary English','en-US')],speak:vi.fn((u:Utterance)=>{spoken.push(u);synth.speaking=true;}),cancel:vi.fn(()=>{synth.speaking=false;}),resume:vi.fn(),paused:false,speaking:false,pending:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  return {spoken,synth,preferred};
 }
 it('retries the same natural voice after a silent immediate end',()=>{
  const {spoken,synth,preferred}=setup(),error=vi.fn();
  speakEnglish('Apple',error,'first');
  expect(synth.speak).toHaveBeenCalledTimes(1);
  expect(synth.speak.mock.invocationCallOrder[0]).toBeLessThan(synth.resume.mock.invocationCallOrder[0]);
  spoken[0].onend?.({elapsedTime:0});vi.advanceTimersByTime(120);
  expect(spoken).toHaveLength(2);expect(spoken[1].voice).toBe(preferred);
  spoken[1].onstart?.();synth.speaking=false;spoken[1].onend?.({elapsedTime:.5});
  vi.advanceTimersByTime(10000);expect(spoken).toHaveLength(2);expect(error).not.toHaveBeenCalled();expect(getSpeechState().phase).toBe('idle');
 });
 it('recovers a stuck engine without another click and preserves the selected voice',()=>{
  const {spoken,synth,preferred}=setup();
  speakEnglish('A short sentence.',vi.fn(),'first');vi.advanceTimersByTime(4620);
  expect(spoken).toHaveLength(2);expect(spoken[1].voice).toBe(preferred);
  spoken[1].onstart?.();synth.speaking=false;spoken[1].onend?.({elapsedTime:1});
  vi.advanceTimersByTime(10000);expect(spoken).toHaveLength(2);
 });
 it('does not restart after an actual start even if the end reports zero duration',()=>{
  const {spoken,synth}=setup();
  speakEnglish('Apple',vi.fn(),'first');spoken[0].onstart?.();synth.speaking=false;spoken[0].onend?.({elapsedTime:0});
  vi.advanceTimersByTime(10000);expect(spoken).toHaveLength(1);
 });
});

describe('repeat pronunciation',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];const natural=voice('Google US English','en-US');
  let cancelUntil=0;
  const synth={getVoices:()=>[natural],speaking:false,pending:false,paused:false,resume:vi.fn(),cancel:vi.fn(()=>{synth.speaking=false;synth.pending=false;cancelUntil=Date.now()+100;}),speak:vi.fn((u:Utterance)=>{if(Date.now()<cancelUntil)throw Error('Native cancel is still settling');spoken.push(u);synth.speaking=true;})};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  return {spoken,synth,natural};
 }
 it('plays the same word three times without reloading or changing voices',()=>{
  const {spoken,synth,natural}=setup();
  for(let i=0;i<3;i++){
   speakEnglish('Apple',vi.fn(),'same-button');
   expect(spoken).toHaveLength(i+1);expect(spoken[i].voice).toBe(natural);
   spoken[i].onstart?.();synth.speaking=false;spoken[i].onend?.({elapsedTime:.6});
   expect(getSpeechState()).toEqual({phase:'idle',owner:null});
  }
  expect(synth.cancel).not.toHaveBeenCalled();
 });
 it('restarts cleanly when clicked during active playback and waits for cancel to settle',()=>{
  const {spoken,synth,natural}=setup();const error=vi.fn();
  speakEnglish('Apple',error,'same-button');spoken[0].onstart?.();
  const staleEnd=spoken[0].onend;
  speakEnglish('Apple',error,'same-button');
  expect(spoken).toHaveLength(1);expect(synth.cancel).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(120);expect(spoken).toHaveLength(2);expect(spoken[1].voice).toBe(natural);
  spoken[1].onstart?.();staleEnd?.({elapsedTime:1});expect(getSpeechState().phase).toBe('playing');
  synth.speaking=false;spoken[1].onend?.({elapsedTime:.6});
  expect(getSpeechState().phase).toBe('idle');expect(error).not.toHaveBeenCalled();
 });
 it('recovers when the browser finishes without delivering onend',()=>{
  const {spoken,synth}=setup();speakEnglish('Apple',vi.fn(),'same-button');spoken[0].onstart?.();
  synth.speaking=false;vi.advanceTimersByTime(900);
  expect(getSpeechState().phase).toBe('idle');
  speakEnglish('Apple',vi.fn(),'same-button');expect(spoken).toHaveLength(2);
 });
 it('starts only the latest click while a native cancel is settling',()=>{
  const {spoken}=setup();speakEnglish('Apple',vi.fn(),'one');spoken[0].onstart?.();
  speakEnglish('Banana',vi.fn(),'two');speakEnglish('Cherry',vi.fn(),'three');
  vi.advanceTimersByTime(240);expect(spoken.map(u=>u.text)).toEqual(['Apple','Cherry']);
 });
});

describe('newly saved vocabulary playback',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const natural=voice('Natural English','en-US');
  let cancelUntil=0;
  const synth={getVoices:()=>[natural],speaking:false,pending:false,paused:false,resume:vi.fn(),cancel:vi.fn(()=>{synth.speaking=false;synth.pending=false;cancelUntil=Date.now()+100;}),speak:vi.fn((u:Utterance)=>{if(Date.now()<cancelUntil)throw Error('Cancel settling');spoken.push(u);synth.speaking=true;})};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  return {spoken,synth,natural};
 }
 it('plays a new word immediately after saving and replays it without reload',()=>{
  const {spoken,synth,natural}=setup();
  const old=saveWord([],'Apple','سیب');
  const added=saveWord(old,'Extraordinary','فوق العاده');
  for(const word of [old[0],added[1],added[1]]){
   speakEnglish(word.en,vi.fn(),String(word.en));
   const u=spoken.at(-1)!;expect(u.text).toBe(word.en);expect(u.voice).toBe(natural);
   u.onstart?.();synth.speaking=false;u.onend?.({elapsedTime:1});
  }
  expect(spoken.map(u=>u.text)).toEqual(['Apple','Extraordinary','Extraordinary']);
  expect(getSpeechState().phase).toBe('idle');
 });
 it('speaks a newly saved sentence, removing invisible direction marks',()=>{
  const {spoken,synth}=setup();
  const word=saveWord([],'\u200eI am learning English.\u200f','من انگلیسی یاد می گیرم.')[0];
  speakEnglish(word.en,vi.fn(),'new');expect(spoken[0].text).toBe('I am learning English.');
  spoken[0].onstart?.();synth.speaking=false;spoken[0].onend?.({elapsedTime:1});
 });
 it('preserves the cancellation deadline when a new word is clicked during recovery',()=>{
  const {spoken}=setup();speakEnglish('Apple',vi.fn(),'old');spoken[0].onerror?.();
  const added=saveWord([],'Banana','موز')[0];speakEnglish(added.en,vi.fn(),'new');
  expect(spoken).toHaveLength(1);vi.advanceTimersByTime(120);
  expect(spoken.map(u=>u.text)).toEqual(['Apple','Banana']);
 });
 it('does not cancel a queued pronunciation when native resume throws',()=>{
  const {spoken,synth}=setup();synth.resume.mockImplementation(()=>{throw Error('resume unavailable');});
  speakEnglish('New word',vi.fn(),'new');expect(spoken).toHaveLength(1);
  expect(synth.cancel).not.toHaveBeenCalled();
  spoken[0].onstart?.();synth.speaking=false;spoken[0].onend?.({elapsedTime:1});
  expect(getSpeechState().phase).toBe('idle');
 });
 it('exposes a void cleanup function compatible with React effects',()=>{
  expect(stopSpeech()).toBeUndefined();
 });
});

describe('first-click reliability',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('does not cancel a pending first click when the user taps the same button again',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('Natural English','en-US')],speaking:false,pending:false,paused:false,resume:vi.fn(),cancel:vi.fn(),speak:vi.fn((u:Utterance)=>spoken.push(u))};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Apple',vi.fn(),'same');speakEnglish('Apple',vi.fn(),'same');speakEnglish('Apple',vi.fn(),'same');
  expect(spoken).toHaveLength(1);expect(synth.cancel).not.toHaveBeenCalled();
  spoken[0].onstart?.();spoken[0].onend?.({elapsedTime:.5});
  speakEnglish('Apple',vi.fn(),'same');expect(spoken).toHaveLength(2);
 });
 it('recovers a silent zero-duration end even after delayed initialization',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('Natural English','en-US')],speaking:false,pending:false,paused:false,resume:vi.fn(),cancel:vi.fn(),speak:(u:Utterance)=>spoken.push(u)};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('First word',vi.fn(),'first');vi.advanceTimersByTime(900);
  spoken[0].onend?.({elapsedTime:0});vi.advanceTimersByTime(120);
  expect(spoken).toHaveLength(2);spoken[1].onstart?.();spoken[1].onend?.({elapsedTime:.5});
  expect(getSpeechState().phase).toBe('idle');
 });
});

describe('Memorize pronunciation lifecycle',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('keeps Memorize playback alive when an old control unmounts',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('Natural English','en-US')],speak:(u:Utterance)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Apple',vi.fn(),'translate');spoken[0].onstart?.();
  speakEnglish('Banana',vi.fn(),'memorize');stopSpeechForOwner('translate');
  vi.advanceTimersByTime(120);expect(spoken.map(u=>u.text)).toEqual(['Apple','Banana']);
  spoken[1].onstart?.();expect(getSpeechState()).toEqual({phase:'playing',owner:'memorize'});
  stopSpeechForOwner('memorize');expect(getSpeechState().phase).toBe('idle');
 });
 it('recovers immediate silent end without elapsedTime',()=>{
  vi.useFakeTimers();
  class Utterance{lang='';onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('Natural English','en-US')],speak:(u:Utterance)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Practice',vi.fn(),'memorize');spoken[0].onend?.();vi.advanceTimersByTime(120);
  expect(spoken).toHaveLength(2);spoken[1].onstart?.();spoken[1].onend?.();expect(getSpeechState().phase).toBe('idle');
 });
});

describe('audible learning playback',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('uses full native speech volume for learning cards',()=>{
  class Utterance{lang='';volume=0;constructor(public text:string){}}
  const speak=vi.fn();
  vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[],speak,cancel:vi.fn(),paused:false,speaking:false,pending:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  speakEnglish('Learning',vi.fn(),'learn-card');
  expect(speak.mock.calls[0][0]).toMatchObject({text:'Learning',volume:1});
 });
 it('unmutes recorded fallback and sets full volume before playback',async()=>{
  vi.stubGlobal('window',{});
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>[{phonetics:[{audio:'https://api.dictionaryapi.dev/media/pronunciations/en/audible.mp3'}]}]}));
  const instances:Player[]=[];
  class Player{muted=true;volume=0;preload='';onplaying:(()=>void)|null=null;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;constructor(public src:string){instances.push(this);}play=vi.fn(async()=>{this.onplaying?.();});pause=vi.fn();removeAttribute=vi.fn();load=vi.fn();}
  vi.stubGlobal('Audio',Player);
  speakEnglish('audible',vi.fn(),'learn-recorded');
  await vi.waitFor(()=>expect(instances).toHaveLength(1));
  expect(instances[0].muted).toBe(false);expect(instances[0].volume).toBe(1);expect(instances[0].play).toHaveBeenCalledTimes(1);
  expect(getSpeechState().phase).toBe('playing');instances[0].onended?.();expect(getSpeechState().phase).toBe('idle');
 });
});

describe('recorded-first pronunciation for visible controls',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('uses a recorded pronunciation before the native engine can silently acknowledge playback',async()=>{
  const speak=vi.fn();vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[],speak,cancel:vi.fn(),paused:false,speaking:false,pending:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',class{});
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>[{phonetics:[{audio:'https://api.dictionaryapi.dev/media/pronunciations/en/emphasizes.mp3'}]}]}));
  const instances:Player[]=[];
  class Player{muted=true;volume=0;preload='';onplaying:(()=>void)|null=null;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;constructor(public src:string){instances.push(this);}play=vi.fn(async()=>{this.onplaying?.();});pause=vi.fn();removeAttribute=vi.fn();load=vi.fn();}
  vi.stubGlobal('Audio',Player);
  speakEnglish('emphasizes',vi.fn(),'learn',true);
  await vi.waitFor(()=>expect(instances).toHaveLength(1));
  expect(speak).not.toHaveBeenCalled();expect(instances[0].volume).toBe(1);expect(instances[0].muted).toBe(false);
  expect(getSpeechState()).toEqual({phase:'playing',owner:'learn'});instances[0].onended?.();
  expect(getSpeechState().phase).toBe('idle');
 });
 it('falls back to local native speech if an exact recording is unavailable',async()=>{
  const local={...voice('English local','en-US'),localService:true};const remote={...voice('Natural English','en-US'),localService:false};
  class Utterance{lang='';voice?:SpeechSynthesisVoice;constructor(public text:string){}}
  const speak=vi.fn();vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[remote,local],speak,cancel:vi.fn(),paused:false,speaking:false,pending:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',Utterance);vi.stubGlobal('Audio',class{});
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false}));
  speakEnglish('unrecordedword',vi.fn(),'learn',true);
  await vi.waitFor(()=>expect(speak).toHaveBeenCalledTimes(1));expect(speak.mock.calls[0][0].voice).toBe(local);
 });
});

describe('bilingual lesson playback',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class Utterance{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const spoken:Utterance[]=[];
  const synth={getVoices:()=>[voice('English','en-US'),voice('Persian','fa-IR'),voice('Dari','fa-AF')],speak:(u:Utterance)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  return {spoken,synth};
 }
 it('speaks English first and then prefers Dari when available',()=>{
  const {spoken}=setup();const error=vi.fn();speakLesson('you','شما',error,'lesson');
  expect(spoken.map(u=>u.text)).toEqual(['you']);spoken[0].onstart?.();spoken[0].onend?.();vi.advanceTimersByTime(120);
  expect(spoken.map(u=>[u.text,u.lang])).toEqual([['you','en-US'],['شما','fa-AF']]);spoken[1].onstart?.();spoken[1].onend?.();expect(error).not.toHaveBeenCalled();
 });
 it('does not start the old meaning after moving away',()=>{
  const {spoken}=setup();speakLesson('you','شما',vi.fn(),'lesson');spoken[0].onstart?.();const old=spoken[0].onend;stopSpeech();old?.();vi.advanceTimersByTime(1000);expect(spoken).toHaveLength(1);
 });
 it('reports missing Persian voice rather than speaking with an English voice',()=>{
  const {spoken,synth}=setup();synth.getVoices=()=>[voice('English','en-US')];const error=vi.fn();speakLesson('you','شما',error,'lesson');spoken[0].onstart?.();spoken[0].onend?.();vi.advanceTimersByTime(1120);expect(spoken).toHaveLength(1);expect(error).toHaveBeenCalledWith('Persian audio unavailable on this device.');
 });
});

describe('lesson audio continuity',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class U{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:()=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:U[]=[];let voices=[voice('English','en-US')];
  const synth={getVoices:()=>voices,speak:(u:U)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',U);
  return {spoken,setVoices:(v:SpeechSynthesisVoice[])=>voices=v};
 }
 it('waits for late Persian voices before reporting a failure',()=>{
  const {spoken,setVoices}=setup(),error=vi.fn();speakLesson('you','شما',error,'lesson');
  spoken[0].onstart?.();spoken[0].onend?.();setVoices([voice('Persian','fa-IR')]);vi.advanceTimersByTime(1120);
  expect(spoken.map(u=>u.lang)).toEqual(['en-US','fa-IR']);expect(error).not.toHaveBeenCalled();
 });
 it('cancels the delayed Persian voice lookup on navigation',()=>{
  const {spoken,setVoices}=setup();speakLesson('you','شما',vi.fn(),'lesson');spoken[0].onstart?.();spoken[0].onend?.();stopSpeech();setVoices([voice('Persian','fa-IR')]);vi.advanceTimersByTime(2000);expect(spoken).toHaveLength(1);
 });
 it('plays the example with the same control after both words',()=>{
  const {spoken,setVoices}=setup();setVoices([voice('English','en-US'),voice('Persian','fa-IR')]);speakLesson('you','شما',vi.fn(),'lesson',()=>({en:'You are my friend.',fa:'شما دوست من هستید.'}));
  for(let i=0;i<4;i++){expect(spoken[i]).toBeDefined();spoken[i].onstart?.();spoken[i].onend?.();vi.advanceTimersByTime(120);}
  expect(spoken.map(u=>u.text)).toEqual(['you','شما','You are my friend.','شما دوست من هستید.']);
 });
});

describe('single learning segment',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('only completes after a real speech start and end',()=>{
  class U{lang='';onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const spoken:U[]=[];vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[voice('English','en-US')],speak:(u:U)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false}});vi.stubGlobal('SpeechSynthesisUtterance',U);
  const done=vi.fn();speakLearningText('hello',done,vi.fn(),'learn');expect(done).not.toHaveBeenCalled();spoken[0].onstart?.();expect(done).not.toHaveBeenCalled();spoken[0].onend?.();expect(done).toHaveBeenCalledTimes(1);
 });
});

describe('learner-friendly speech rate',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('uses a slower rate and prefers a natural voice over a basic local voice',()=>{
  const natural={...voice('Natural English','en-US'),localService:false};const basic=voice('Basic English','en-US');
  const speak=vi.fn();vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[basic,natural],speak,cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false}});vi.stubGlobal('SpeechSynthesisUtterance',class{constructor(public text:string){}});
  speakLearningText('you',vi.fn(),vi.fn(),'learn');expect(speak.mock.calls[0][0]).toMatchObject({rate:.72,voice:natural});
 });
});

describe('history pronunciation click reliability',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 it('starts native speech for a history word directly in the click without dictionary lookup',()=>{
  class U{lang='';onstart?:()=>void;onend?:()=>void;constructor(public text:string){}}
  const speak=vi.fn(),fetchAudio=vi.fn(()=>new Promise(()=>{}));
  vi.stubGlobal('window',{speechSynthesis:{getVoices:()=>[voice('Natural English','en-US')],speak,cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false}});
  vi.stubGlobal('SpeechSynthesisUtterance',U);vi.stubGlobal('Audio',class{});vi.stubGlobal('fetch',fetchAudio);
  speakEnglish('magnificent!',vi.fn(),'history',false);
  expect(speak).toHaveBeenCalledTimes(1);expect(speak.mock.calls[0][0].text).toBe('magnificent!');expect(fetchAudio).not.toHaveBeenCalled();
  speak.mock.calls[0][0].onstart?.();speak.mock.calls[0][0].onend?.();expect(getSpeechState().phase).toBe('idle');
 });
 it('normalizes punctuation for a dictionary fallback without treating sentences as a word',()=>{
  expect(pronunciationLookupWord('“Magnificent!”')).toBe('magnificent');
  expect(pronunciationLookupWord('well-being.')).toBe('well-being');
  expect(pronunciationLookupWord("don't!")).toBe("don't");
  expect(pronunciationLookupWord('national wide')).toBeNull();
  expect(pronunciationLookupWord('!')).toBeNull();
 });
 it('uses a recording for a punctuated history word when native speech is absent',async()=>{
  vi.stubGlobal('window',{});
  const fetchAudio=vi.fn().mockResolvedValue({ok:true,json:async()=>[{phonetics:[{audio:'https://api.dictionaryapi.dev/media/pronunciations/en/magnificent.mp3'}]}]});
  vi.stubGlobal('fetch',fetchAudio);
  const players:Player[]=[];
  class Player{muted=true;volume=0;preload='';onplaying:(()=>void)|null=null;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;constructor(public src:string){players.push(this);}play=vi.fn(async()=>{this.onplaying?.();});pause=vi.fn();removeAttribute=vi.fn();load=vi.fn();}
  vi.stubGlobal('Audio',Player);
  speakEnglish('magnificent!',vi.fn(),'history',false);
  await vi.waitFor(()=>expect(players).toHaveLength(1));
  expect(fetchAudio.mock.calls[0][0]).toBe('https://api.dictionaryapi.dev/api/v2/entries/en/magnificent');
  expect(getSpeechState()).toEqual({phase:'playing',owner:'history'});
  players[0].onended?.();expect(getSpeechState().phase).toBe('idle');
 });
});

describe('history native false-start recovery',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(){
  vi.useFakeTimers();
  class U{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onend?:(event?:{elapsedTime:number})=>void;onerror?:()=>void;onboundary?:()=>void;constructor(public text:string){}}
  const spoken:U[]=[];
  const local=voice('History test local','en-US'),remote={...voice('History test Natural English','en-US'),localService:false};
  const synth={getVoices:()=>[remote,local],speaking:false,pending:false,paused:false,resume:vi.fn(),cancel:vi.fn(()=>{synth.speaking=false;}),speak:vi.fn((u:U)=>{spoken.push(u);synth.speaking=true;})};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',U);
  return {spoken,synth,local,remote};
 }
 it('prefers a local voice and retries a silent start/end from one click',()=>{
  const {spoken,synth,local}=setup();const error=vi.fn();
  speakHistory('History apple',error,'history');
  expect(spoken[0].voice).toBe(local);
  spoken[0].onstart?.();expect(getSpeechState().phase).toBe('loading');
  synth.speaking=false;spoken[0].onend?.({elapsedTime:0});
  vi.advanceTimersByTime(120);expect(spoken).toHaveLength(2);
  spoken[1].onstart?.();spoken[1].onboundary?.();expect(getSpeechState().phase).toBe('playing');
  synth.speaking=false;spoken[1].onend?.({elapsedTime:.7});
  expect(getSpeechState().phase).toBe('idle');expect(error).not.toHaveBeenCalled();
 });
 it('moves to another voice after the same voice fails twice',()=>{
  const {spoken,synth,remote}=setup();speakHistory('History banana',vi.fn(),'history');
  for(let i=0;i<2;i++){spoken[i].onstart?.();synth.speaking=false;spoken[i].onend?.({elapsedTime:0});vi.advanceTimersByTime(120);}
  expect(spoken).toHaveLength(3);expect(spoken[2].voice).toBe(remote);
 });
 it('does not replay a short but genuinely completed pronunciation',()=>{
  const {spoken,synth}=setup();speakHistory('go',vi.fn(),'history');
  spoken[0].onstart?.();spoken[0].onboundary?.();synth.speaking=false;spoken[0].onend?.({elapsedTime:.1});
  vi.advanceTimersByTime(1000);expect(spoken).toHaveLength(1);expect(getSpeechState().phase).toBe('idle');
 });
 it('recovers an engine that starts then becomes idle without an end event',()=>{
  const {spoken,synth}=setup();speakHistory('History cherry',vi.fn(),'history');
  spoken[0].onstart?.();synth.speaking=false;vi.advanceTimersByTime(420);
  expect(spoken).toHaveLength(2);
 });
 it('cancels all pending recovery when the user leaves the history row',()=>{
  const {spoken,synth}=setup();speakHistory('History pear',vi.fn(),'history');
  spoken[0].onstart?.();synth.speaking=false;spoken[0].onend?.({elapsedTime:0});
  stopSpeechForOwner('history');vi.advanceTimersByTime(1000);expect(spoken).toHaveLength(1);expect(getSpeechState().phase).toBe('idle');
 });
});

describe('Persian and Dari pronunciation controls',()=>{
 afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals();});
 function setup(voices:SpeechSynthesisVoice[]){
  vi.useFakeTimers();
  class U{lang='';voice?:SpeechSynthesisVoice;onstart?:()=>void;onboundary?:()=>void;onend?:(e?:{elapsedTime:number})=>void;onerror?:()=>void;constructor(public text:string){}}
  const spoken:U[]=[];
  const synth={getVoices:()=>voices,speak:(u:U)=>spoken.push(u),cancel:vi.fn(),resume:vi.fn(),speaking:false,pending:false,paused:false};
  vi.stubGlobal('window',{speechSynthesis:synth});vi.stubGlobal('SpeechSynthesisUtterance',U);
  return {spoken,synth};
 }
 it('prefers Dari when both Persian and English voices are installed',()=>{
  const dari=voice('Dari voice','fa-AF'),persian=voice('Persian voice','fa-IR');
  const {spoken}=setup([voice('English','en-US'),persian,dari]);
  speakPersian('سلام',vi.fn(),'translate-fa');
  expect(spoken[0]).toMatchObject({text:'سلام',lang:'fa-AF',voice:dari});
  spoken[0].onstart?.();spoken[0].onboundary?.();spoken[0].onend?.({elapsedTime:.6});expect(getSpeechState().phase).toBe('idle');
 });
 it('plays a Persian history entry with Persian when Dari is not installed',()=>{
  const persian=voice('Persian voice','fa-IR');const {spoken}=setup([voice('English','en-US'),persian]);
  speakHistory('من خوب هستم.',vi.fn(),'history-fa','fa');expect(spoken[0]).toMatchObject({text:'من خوب هستم.',lang:'fa-IR',voice:persian});
 });
 it('never reads Persian using an English voice when no Persian voice exists',()=>{
  const {spoken}=setup([voice('English','en-US')]);const error=vi.fn();
  speakPersian('سلام',error,'translate-fa');vi.advanceTimersByTime(1000);
  expect(spoken).toHaveLength(0);expect(error).toHaveBeenCalledWith('Persian audio unavailable on this device.');expect(getSpeechState().phase).toBe('idle');
 });
 it('retries a silent Persian start without requiring another click',()=>{
  const {spoken}=setup([voice('Persian voice','fa-IR')]);speakHistory('سلام',vi.fn(),'history-fa','fa');
  spoken[0].onstart?.();spoken[0].onend?.({elapsedTime:0});vi.advanceTimersByTime(120);expect(spoken).toHaveLength(2);expect(spoken[1].lang).toBe('fa-IR');
 });
});
