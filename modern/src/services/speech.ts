export type SpeechPhase='idle'|'loading'|'playing';
let phase:SpeechPhase='idle',owner:string|null=null;
const listeners=new Set<()=>void>();
let state: {phase:SpeechPhase;owner:string|null}={phase,owner};
export function getSpeechState(){return state;}
export function subscribeSpeech(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
function publish(next:SpeechPhase,key:string|null){phase=next;owner=key;state={phase,owner};listeners.forEach(fn=>fn());}
let audio:HTMLAudioElement|null=null;let lookup:AbortController|null=null;const urls=new Map<string,string[]>();const successfulAudio=new Map<string,string>();const successfulVoice=new Map<string,string>();
let request=0;let timer:ReturnType<typeof setTimeout>|undefined;let active:SpeechSynthesisUtterance|null=null;
const quality=/natural|neural|premium|enhanced|google.*english/i;
const unwanted=/compact|espeak|robot|microsoft david|microsoft mark|google uk english male/i;
export function preferredVoices(voices:SpeechSynthesisVoice[]){
 return voices.filter(v=>/^en(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>score(b)-score(a));
}
function score(v:SpeechSynthesisVoice){return (/natural|neural/i.test(v.name)?200:0)+(quality.test(v.name)?80:0)+(unwanted.test(v.name)?-60:0)+(/^en[-_]us$/i.test(v.lang)?40:0)+(/google/i.test(v.name)?20:0);}
export function stopSpeech(){
 request++;clearTimeout(timer);lookup?.abort();lookup=null;
 if(audio){const player=audio;audio=null;player.onended=null;player.onerror=null;player.onplaying=null;player.pause();player.removeAttribute('src');player.load();}
 const wasActive=!!active;active=null;
 if(phase!=='idle'||owner!==null)publish('idle',null);
 if(typeof window!=='undefined'){const synth=window.speechSynthesis;if(synth&&(wasActive||synth.speaking||synth.pending)){try{synth.cancel();}catch{}}}
}
// Ask the browser for its voice catalogue before the first click. Some
// engines populate it asynchronously after the initial getVoices call.
if(typeof window!=='undefined'){
 try{
  const synth=window.speechSynthesis;
  if(synth){
   synth.getVoices();
   synth.addEventListener?.('voiceschanged',()=>{try{synth.getVoices();}catch{}});
  }
 }catch{}
}
async function dictionaryAudio(value:string,signal:AbortSignal):Promise<string[]>{
 if(!/^[a-z]+(?:['’-][a-z]+)*$/i.test(value))return [];
 const word=value.toLowerCase();const cached=urls.get(word);if(cached)return [...cached];
 const response=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word),{signal});
 if(!response.ok)return [];
 const entries=await response.json() as {phonetics?:{audio?:string}[]}[];
 if(!Array.isArray(entries))return [];
 const result=[...new Set(entries.flatMap(e=>(e.phonetics??[]).map(p=>p.audio??'')).map(u=>u.startsWith('//')?'https:'+u:u).filter(u=>{try{const parsed=new URL(u);return parsed.protocol==='https:'&&['api.dictionaryapi.dev','ssl.gstatic.com','upload.wikimedia.org','commons.wikimedia.org'].includes(parsed.hostname);}catch{return false;}}))];
 if(result.length){if(urls.size>=200)urls.delete(urls.keys().next().value!);urls.set(word,result);}
 return [...result];
}
export function speakEnglish(text:string,onError:(message:string)=>void=()=>{},key:string|null=null){
 const value=text.trim();if(!value)return;
 stopSpeech();const id=request;publish('loading',key);
 const synth=window.speechSynthesis;
 const fail=()=>{if(id!==request)return;stopSpeech();onError('Audio temporarily unavailable');};
 let browserTried=false,recordedTried=false;
 const recorded=async()=>{
  if(id!==request)return;
  if(recordedTried){fail();return;}recordedTried=true;
  if(!/^[a-z]+(?:['’-][a-z]+)*$/i.test(value)){if(!browserTried)browser();else fail();return;}
  const deadline=Date.now()+7000;
  publish('loading',key);const controller=new AbortController();lookup=controller;
  const timeout=setTimeout(()=>controller.abort(),1800);
  let candidates:string[]=[];
  const known=successfulAudio.get(value.toLowerCase());
  try{candidates=known?[known,...(urls.get(value.toLowerCase())??[]).filter(u=>u!==known)]:await dictionaryAudio(value,controller.signal);}catch{}finally{clearTimeout(timeout);if(lookup===controller)lookup=null;}
  if(id!==request)return;
  const remembered=successfulAudio.get(value.toLowerCase());if(remembered)candidates=[remembered,...candidates.filter(u=>u!==remembered)];
  const playNext=()=>{
   if(id!==request)return;
   const url=candidates.shift();if(!url||Date.now()>=deadline){if(!browserTried)browser();else fail();return;}
   const player=new Audio(url);audio=player;
   const current=()=>id===request&&audio===player;
   let started=false;
   const fallback=()=>{if(!current())return;if(started){stopSpeech();return;}clearTimeout(timer);audio=null;player.onplaying=null;player.onended=null;player.onerror=null;player.pause();player.removeAttribute('src');player.load();playNext();};
   player.onplaying=()=>{if(current()){started=true;if(successfulAudio.size>=200)successfulAudio.delete(successfulAudio.keys().next().value!);successfulAudio.set(value.toLowerCase(),url);clearTimeout(timer);publish('playing',key);timer=setTimeout(()=>{if(current())stopSpeech();},30000);}};
   player.onended=()=>{if(current()){clearTimeout(timer);audio=null;publish('idle',null);}};
   player.onerror=fallback;timer=setTimeout(fallback,Math.max(1,Math.min(2200,deadline-Date.now())));
   void player.play().catch(fallback);
  };playNext();
 };
 const browser=()=>{
  if(id!==request)return;
  if(browserTried){fail();return;}browserTried=true;
  const fallbackRecorded=()=>{if(!recordedTried)void recorded();else fail();};
  if(!synth||typeof SpeechSynthesisUtterance==='undefined'){fallbackRecorded();return;}
  try{if(synth.paused)synth.resume();}catch{}
  let voices:SpeechSynthesisVoice[]=[];try{voices=preferredVoices(synth.getVoices());}catch{}
  const remembered=successfulVoice.get(value);
  // Voice quality takes precedence over local availability or a previous fallback.
  voices.sort((a,b)=>score(b)-score(a)||Number(b.voiceURI===remembered)-Number(a.voiceURI===remembered)||Number(b.localService)-Number(a.localService));
  // The implicit English voice also works when the initial voice list is empty.
  const primary=voices.slice(0,3);
  const localFallback=voices.find(voice=>voice.localService&&!primary.includes(voice));
  const choices:(SpeechSynthesisVoice|undefined)[]=[...primary,...(localFallback?[localFallback]:[]),undefined];
  let index=0;
  const attempted=new Set<string>();
  // If the catalogue was cold, include newly discovered voices on retry.
  const refreshChoices=()=>{
   try{
    const discovered=preferredVoices(synth.getVoices()).filter(v=>!attempted.has(v.voiceURI)&&!choices.slice(index).some(c=>c?.voiceURI===v.voiceURI));
    if(discovered.length)choices.splice(index,0,...discovered.slice(0,3));
   }catch{}
  };
  function play(){
   if(id!==request)return;
   if(index>=choices.length){fallbackRecorded();return;}
   const voice=choices[index++],utterance=new SpeechSynthesisUtterance(value);
   if(voice)attempted.add(voice.voiceURI);
   utterance.lang=voice?.lang||'en-US';if(voice)utterance.voice=voice;
   utterance.rate=.96;utterance.pitch=1;utterance.volume=1;active=utterance;
   const current=()=>id===request&&active===utterance;
   // Never replay an utterance that already produced speech. Only recover
   // before playback begins, otherwise the learner hears multiple voices.
   let started=false;
   const fallback=()=>{
    if(!current())return;
    if(started){stopSpeech();return;}
    clearTimeout(timer);active=null;
    utterance.onstart=null;utterance.onend=null;utterance.onerror=null;utterance.onboundary=null;
    try{synth.cancel();}catch{}
    publish('loading',key);
    // Allow the cancel event to settle before queuing another utterance.
    timer=setTimeout(()=>{if(id===request){try{synth.resume?.();}catch{}refreshChoices();play();}},120);
   };
   const markStarted=()=>{if(current()&&!started){started=true;clearTimeout(timer);publish('playing',key);timer=setTimeout(()=>{if(current())stopSpeech();},Math.min(90000,Math.max(12000,value.length*180)));}};
   utterance.onstart=markStarted;utterance.onboundary=markStarted;
   utterance.onend=()=>{if(current()){if(voice){if(successfulVoice.size>=200)successfulVoice.delete(successfulVoice.keys().next().value!);successfulVoice.set(value,voice.voiceURI);}clearTimeout(timer);active=null;publish('idle',null);}};
   utterance.onerror=fallback;
   // 'speaking' can be true while the platform is still initializing.
   // Give that engine time to emit onstart, rather than cancelling it.
   // If it never reports playback, stop silently instead of risking a duplicate.
   const watchStartup=()=>{
    if(!current()||started)return;
    if(synth.speaking){
     timer=setTimeout(()=>{if(current()&&!started){if(synth.speaking)stopSpeech();else fallback();}},4500);
    }else fallback();
   };
   timer=setTimeout(watchStartup,2500);
   // Keep the first speak() inside the user's click. Resume even when
   // paused is incorrectly reported false by the platform.
   try{synth.resume?.();synth.speak(utterance);}catch{fallback();}
  }
  play();
 };
 if(synth&&typeof SpeechSynthesisUtterance!=='undefined')browser();else void recorded();
}
