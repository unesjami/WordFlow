import {useEffect,useRef,useState} from 'react';
import {TRANSLATION_LIMIT,type Language} from '../../services/translation';
import {startVoiceMeter,quietVoiceLevels} from './voiceMeter';
type SpeechResult={isFinal:boolean;0:{transcript:string}};
type SpeechEvent={results:ArrayLike<SpeechResult>};
interface Recognition{lang:string;continuous:boolean;interimResults:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;onstart:(()=>void)|null;onspeechstart:(()=>void)|null;onspeechend:(()=>void)|null;start():void;stop():void;abort():void}
type RecognitionConstructor=new()=>Recognition;
function constructorForBrowser(){if(typeof window==='undefined')return undefined;const browser=window as Window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};return browser.SpeechRecognition??browser.webkitSpeechRecognition;}
export function recognitionText(results:ArrayLike<SpeechResult>):string{
 // The browser supplies the full result list, including mutable interim text.
 // Rebuild rather than append it, otherwise corrected interim words duplicate.
 return Array.from(results).map(result=>result[0]?.transcript.trim()??'').filter(Boolean).join(' ').slice(0,TRANSLATION_LIMIT);
}
export function configureRecognition(rec:Pick<Recognition,'lang'|'continuous'|'interimResults'>,language:Language){
 rec.lang=language==='en'?'en-US':'fa-IR';rec.continuous=true;rec.interimResults=true;
}
export const voiceSilenceMs=1800;
export const recognitionWatchdogMs=4200;
export function createVoiceTimer(callback:()=>void){
 let timer:ReturnType<typeof setTimeout>|undefined;
 function clear(){clearTimeout(timer);timer=undefined;}
 return {clear,arm(delay=voiceSilenceMs){clear();timer=setTimeout(()=>{timer=undefined;callback();},delay);}};
}
export function useVoiceInput(onTranscript:(language:Language,text:string)=>void){
 const [listening,setListening]=useState<Language|null>(null),[error,setError]=useState('');
 const meterRef=useRef<HTMLSpanElement>(null);
 const [phase,setPhase]=useState<'idle'|'starting'|'listening'|'speaking'|'stopping'>('idle');
 const active=useRef<{recognition:Recognition;language:Language;stopping:boolean;stop:()=>void;dispose:()=>void}|null>(null),callback=useRef(onTranscript);callback.current=onTranscript;
 function disconnect(rec:Recognition){rec.onresult=null;rec.onerror=null;rec.onend=null;rec.onstart=null;rec.onspeechstart=null;rec.onspeechend=null;}
 function cancel(){const session=active.current;active.current=null;session?.dispose();setListening(null);setPhase('idle');setError('');}
 useEffect(()=>()=>{const session=active.current;active.current=null;session?.dispose();},[]);
 function toggle(language:Language){
  const previous=active.current;
  if(previous?.language===language){previous.stop();return;}
  cancel();const Ctor=constructorForBrowser();if(!Ctor){setError('Voice input is unavailable in this browser.');return;}
  try{
   const rec=new Ctor();configureRecognition(rec,language);
   const current=()=>active.current?.recognition===rec;
   let lastText='',speaking=false;
   let stopMeter:()=>void=()=>{};
   const silence=createVoiceTimer(stop);
   // Speech-start can be triggered incorrectly by noise. Only new recognized
   // words extend this independent deadline, so a stuck event cannot hold the mic open.
   const watchdog=createVoiceTimer(stop);
   function updateMeter(levels:readonly number[]){meterRef.current&&levels.forEach((level,i)=>meterRef.current?.style.setProperty('--voice-'+i,String(level)));}
   const finishTimer=createVoiceTimer(()=>{if(current()){active.current=null;dispose();setListening(null);setPhase('idle');}});
   function dispose(){silence.clear();watchdog.clear();finishTimer.clear();stopMeter();disconnect(rec);try{rec.abort();}catch{}}
   function finish(){if(!current())return;active.current=null;silence.clear();watchdog.clear();finishTimer.clear();stopMeter();disconnect(rec);setListening(null);setPhase('idle');}
   function stop(){
    const session=active.current;
    if(!session||session.recognition!==rec||session.stopping)return;
    session.stopping=true;silence.clear();watchdog.clear();stopMeter();setPhase('stopping');
    // Preserve final recognition events before closing, but never leave the UI stuck.
    finishTimer.arm(2200);
    try{rec.stop();}catch{active.current=null;dispose();setListening(null);setPhase('idle');}
   }
   active.current={recognition:rec,language,stopping:false,stop,dispose};setListening(language);setPhase('starting');
   rec.onstart=()=>{if(current()&&!active.current?.stopping){setPhase('listening');watchdog.arm(8000);}};
   rec.onspeechstart=()=>{if(current()&&!active.current?.stopping){speaking=true;setPhase('speaking');}};
   rec.onspeechend=()=>{if(current()&&!active.current?.stopping){speaking=false;updateMeter(quietVoiceLevels);setPhase('listening');silence.arm();}};
   rec.onresult=event=>{
    if(!current())return;
    const text=recognitionText(event.results);
    if(text&&text!==lastText){
     lastText=text;callback.current(language,text);
     if(!active.current?.stopping){watchdog.arm(recognitionWatchdogMs);if(speaking)silence.clear();else silence.arm();}
    }
    if(text.length>=TRANSLATION_LIMIT){stop();return;}
   };
   rec.onerror=event=>{
    if(!current())return;const stopped=!!active.current?.stopping;finish();
    setError(stopped||event.error==='aborted'?'':event.error==='not-allowed'||event.error==='service-not-allowed'?'Allow microphone access to use voice input.':event.error==='no-speech'?'No speech detected. Try again.':'Voice input unavailable. Try again.');
   };
   rec.onend=finish;
   watchdog.arm(12000);
   rec.start();
   if(current()&&!active.current?.stopping)stopMeter=startVoiceMeter(()=>current()&&speaking&&!active.current?.stopping,updateMeter);
  }catch{cancel();setError('Could not start voice input.');}
 }
 return {supported:!!constructorForBrowser(),listening,phase,error,toggle,cancel,meterRef};
}
