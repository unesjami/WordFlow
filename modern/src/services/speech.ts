export type SpeechPhase='idle'|'loading'|'playing';
let phase:SpeechPhase='idle',owner:string|null=null;
const listeners=new Set<()=>void>();
let state: {phase:SpeechPhase;owner:string|null}={phase,owner};
export function getSpeechState(){return state;}
export function subscribeSpeech(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
function publish(next:SpeechPhase,key:string|null){phase=next;owner=key;state={phase,owner};listeners.forEach(fn=>fn());}
let audio:HTMLAudioElement|null=null;let lookup:AbortController|null=null;const urls=new Map<string,string[]>();const successfulAudio=new Map<string,string>();const successfulVoice=new Map<string,string>();
let request=0;let pendingText='';let cancelSettlesAt=0;let canceledEngine:SpeechSynthesis|null=null;let timer:ReturnType<typeof setTimeout>|undefined;let active:SpeechSynthesisUtterance|null=null;
const quality=/natural|neural|premium|enhanced|google.*english/i;
const unwanted=/compact|espeak|robot|microsoft david|microsoft mark|google uk english male/i;
export function preferredVoices(voices:SpeechSynthesisVoice[]){
 return voices.filter(v=>/^en(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>score(b)-score(a));
}
function score(v:SpeechSynthesisVoice){return (/natural|neural/i.test(v.name)?200:0)+(quality.test(v.name)?80:0)+(unwanted.test(v.name)?-60:0)+(/^en[-_]us$/i.test(v.lang)?40:0)+(/google/i.test(v.name)?20:0);}
function cancelPlayback():boolean{
 request++;pendingText='';clearTimeout(timer);lookup?.abort();lookup=null;
 if(audio){const player=audio;audio=null;player.onended=null;player.onerror=null;player.onplaying=null;try{player.pause();player.removeAttribute('src');player.load();}catch{}}
 const previous=active;active=null;
 if(previous){previous.onstart=null;previous.onboundary=null;previous.onend=null;previous.onerror=null;}
 if(phase!=='idle'||owner!==null)publish('idle',null);
 let canceled=false;
 if(typeof window!=='undefined'){
  const synth=window.speechSynthesis;
  if(synth&&(previous||synth.speaking||synth.pending)){
   try{synth.cancel();canceled=true;canceledEngine=synth;cancelSettlesAt=Date.now()+120;}catch{}
  }
 }
 return canceled;
}
// React effect cleanup must return void, not an internal cancellation flag.
export function stopSpeech():void{cancelPlayback();}
export function stopSpeechForOwner(key:string):void{if(owner===key)stopSpeech();}
// Ask the browser for its voice catalogue before the first click. Some
// engines populate it asynchronously after the initial getVoices call.
if(typeof window!=='undefined'){
 try{
  const synth=window.speechSynthesis;
  if(synth){
   synth.getVoices();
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
export function speakEnglish(text:string,onError:(message:string)=>void=()=>{},key:string|null=null,preferRecorded=false){
 const value=text.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').replace(/\s+/g,' ').trim();if(!value)return;
 // A second tap while the same word is starting must not reset its engine.
 if(phase==='loading'&&owner===key&&pendingText===value)return;
 const canceled=cancelPlayback();const id=request;pendingText=value;publish('loading',key);
 const browserEngine=typeof window!=='undefined'?window.speechSynthesis:undefined;
 const fail=()=>{if(id!==request)return;stopSpeech();onError('Audio temporarily unavailable');};
 let browserTried=false,recordedTried=false;
 const requestDeadline=Date.now()+18000;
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
   let player:HTMLAudioElement;
   try{player=new Audio(url);player.muted=false;player.volume=1;player.preload='auto';}catch{playNext();return;}audio=player;
   const current=()=>id===request&&audio===player;
   let started=false;
   const fallback=()=>{if(!current())return;if(started){stopSpeech();return;}clearTimeout(timer);audio=null;player.onplaying=null;player.onended=null;player.onerror=null;try{player.pause();player.removeAttribute('src');player.load();}catch{}playNext();};
   player.onplaying=()=>{if(current()){started=true;if(successfulAudio.size>=200)successfulAudio.delete(successfulAudio.keys().next().value!);successfulAudio.set(value.toLowerCase(),url);clearTimeout(timer);publish('playing',key);timer=setTimeout(()=>{if(current())stopSpeech();},30000);}};
   player.onended=()=>{if(current()){if(!started){fallback();return;}clearTimeout(timer);audio=null;player.onplaying=null;player.onerror=null;player.onended=null;publish('idle',null);}};
   player.onerror=fallback;timer=setTimeout(fallback,Math.max(1,Math.min(2200,deadline-Date.now())));
   try{void Promise.resolve(player.play()).catch(fallback);}catch{fallback();}
  };playNext();
 };
 const browser=()=>{
  if(id!==request)return;
  if(browserTried){fail();return;}browserTried=true;
  const fallbackRecorded=()=>{if(!recordedTried)void recorded();else fail();};
  if(!browserEngine||typeof SpeechSynthesisUtterance==='undefined'){fallbackRecorded();return;}
  const synth:SpeechSynthesis=browserEngine;
  try{if(synth.paused)synth.resume();}catch{}
  let voices:SpeechSynthesisVoice[]=[];try{voices=preferredVoices(synth.getVoices());}catch{}
  const remembered=successfulVoice.get(value);
  // Reuse a voice that previously completed this text to avoid repeated cold-engine failures and voice changes.
  voices.sort((a,b)=>(preferRecorded?Number(b.localService)-Number(a.localService):0)||Number(b.voiceURI===remembered)-Number(a.voiceURI===remembered)||score(b)-score(a)||Number(b.localService)-Number(a.localService));
  // The implicit English voice also works when the initial voice list is empty.
  const primary=voices.slice(0,3);
  const localFallback=voices.find(voice=>voice.localService&&!primary.includes(voice));
  const choices:(SpeechSynthesisVoice|undefined)[]=[...primary,...(localFallback?[localFallback]:[]),undefined];
  let index=0;
  const attempted=new Set<string>();
  const retriedCold=new Set<string>();
  // If the catalogue was cold, include newly discovered voices on retry.
  const refreshChoices=()=>{
   try{
    const discovered=preferredVoices(synth.getVoices()).filter(v=>!attempted.has(v.voiceURI)&&!choices.slice(index).some(c=>c?.voiceURI===v.voiceURI));
    if(discovered.length)choices.splice(index,0,...discovered.slice(0,3));
   }catch{}
  };
  function play(){
   if(id!==request)return;
   if(Date.now()>=requestDeadline){fallbackRecorded();return;}
   if(index>=choices.length){fallbackRecorded();return;}
   const voice=choices[index++];
   let utterance:SpeechSynthesisUtterance;
   try{utterance=new SpeechSynthesisUtterance(value);}catch{fallbackRecorded();return;}
   const voiceKey=voice?.voiceURI??'implicit-English';
   if(voice)attempted.add(voice.voiceURI);
   utterance.lang=voice?.lang||'en-US';if(voice)utterance.voice=voice;
   utterance.rate=.96;utterance.pitch=1;utterance.volume=1;active=utterance;
   const current=()=>id===request&&active===utterance;
   // Never replay an utterance that already produced speech. Only recover
   // before playback begins, otherwise the learner hears multiple voices.
   let started=false;
   const fallback=(retryCold=false)=>{
    if(!current())return;
    if(started){stopSpeech();return;}
    // A cold engine may acknowledge a request without producing audio.
    // Retry the same voice once before trying a different one.
    if(retryCold&&!retriedCold.has(voiceKey)){
     retriedCold.add(voiceKey);
     choices.splice(index,0,voice);
    }
    clearTimeout(timer);active=null;
    utterance.onstart=null;utterance.onend=null;utterance.onerror=null;utterance.onboundary=null;
    try{synth.cancel();canceledEngine=synth;cancelSettlesAt=Date.now()+120;}catch{}
    publish('loading',key);
    // Allow the cancel event to settle before queuing another utterance.
    timer=setTimeout(()=>{if(id===request){if(!retryCold)refreshChoices();play();}},120);
   };
   let playbackStartedAt=0,idleSince:number|null=null;
   const complete=()=>{
    if(!current())return;
    if(voice){if(successfulVoice.size>=200)successfulVoice.delete(successfulVoice.keys().next().value!);successfulVoice.set(value,voice.voiceURI);}
    clearTimeout(timer);active=null;
    utterance.onstart=null;utterance.onboundary=null;utterance.onend=null;utterance.onerror=null;
    publish('idle',null);
   };
   // Some engines fail to deliver an end event. Reconcile the native state
   // so the button is never left stuck on the previous pronunciation.
   const watchPlayback=()=>{
    if(!current())return;
    const now=performance.now();
    if(synth.speaking===false&&synth.pending===false&&!synth.paused){
     idleSince??=now;
     if(now-idleSince>=350){complete();return;}
    }else idleSince=null;
    if(now-playbackStartedAt>=Math.min(90000,Math.max(12000,value.length*180))){stopSpeech();return;}
    timer=setTimeout(watchPlayback,200);
   };
   const markStarted=()=>{if(current()&&!started){started=true;cancelSettlesAt=0;playbackStartedAt=performance.now();clearTimeout(timer);publish('playing',key);timer=setTimeout(watchPlayback,300);}};
   const queuedAt=performance.now();
   utterance.onstart=markStarted;utterance.onboundary=markStarted;
   utterance.onend=event=>{
    if(!current())return;
    // An immediate, zero-duration end with no start/boundary is not
    // successful playback. Do not require a second user click.
    if(!started&&(event?.elapsedTime===0||(!event?.elapsedTime&&performance.now()-queuedAt<350))){fallback(true);return;}
    complete();
   };
   utterance.onerror=()=>fallback();
   // Do not treat the engine's speaking flag as evidence of audible speech.
   // Once the browser has emitted start/boundary, never restart this request.
   const watchStartup=()=>{
    if(!current()||started)return;
    if(synth.speaking||synth.pending){
     try{synth.resume?.();}catch{}
     timer=setTimeout(()=>{if(current()&&!started)fallback(true);},2000);
    }else fallback(true);
   };
   timer=setTimeout(watchStartup,2500);
   // Queue in the trusted click, then resume the queued utterance. Resuming
   // an empty engine first can race its initial voice initialization.
   try{synth.speak(utterance);}catch{fallback();return;}
   // A resume exception must not cancel an already queued utterance.
   if(current()){try{synth.resume?.();}catch{}}
  }
  play();
 };
 const begin=()=>{if(id!==request)return;
  if(preferRecorded&&/^[a-z]+(?:['’-][a-z]+)*$/i.test(value)&&typeof Audio!=='undefined'){void recorded();return;}
  if(browserEngine&&typeof SpeechSynthesisUtterance!=='undefined')browser();else void recorded();
 };
 // Native cancel() is asynchronous on Chromium. Queuing immediately after
 // cancel can discard the new utterance along with the old one.
 const wait=canceled?120:canceledEngine===browserEngine?Math.max(0,Math.min(120,cancelSettlesAt-Date.now())):0;
 if(wait)timer=setTimeout(begin,wait);else begin();
}
