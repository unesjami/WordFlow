import {useEffect,useRef,useState} from 'react';
import type {Language} from '../../services/translation';
type SpeechResult={isFinal:boolean;0:{transcript:string}};
type SpeechEvent={results:ArrayLike<SpeechResult>};
interface Recognition{lang:string;continuous:boolean;interimResults:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;onstart:(()=>void)|null;onspeechstart:(()=>void)|null;onspeechend:(()=>void)|null;start():void;stop():void;abort():void}
type RecognitionConstructor=new()=>Recognition;
function constructorForBrowser(){if(typeof window==='undefined')return undefined;const browser=window as Window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};return browser.SpeechRecognition??browser.webkitSpeechRecognition;}
export function recognitionText(results:ArrayLike<SpeechResult>):string{
 // The browser supplies the full result list, including mutable interim text.
 // Rebuild rather than append it, otherwise corrected interim words duplicate.
 return Array.from(results).map(result=>result[0]?.transcript.trim()??'').filter(Boolean).join(' ').slice(0,500);
}
export function configureRecognition(rec:Pick<Recognition,'lang'|'continuous'|'interimResults'>,language:Language){
 rec.lang=language==='en'?'en-US':'fa-IR';rec.continuous=true;rec.interimResults=true;
}
export function useVoiceInput(onTranscript:(language:Language,text:string)=>void){
 const [listening,setListening]=useState<Language|null>(null),[error,setError]=useState('');
 const [phase,setPhase]=useState<'idle'|'starting'|'listening'|'speaking'|'stopping'>('idle');
 const active=useRef<{recognition:Recognition;language:Language;stopping:boolean}|null>(null),callback=useRef(onTranscript);callback.current=onTranscript;
 function disconnect(rec:Recognition){rec.onresult=null;rec.onerror=null;rec.onend=null;rec.onstart=null;rec.onspeechstart=null;rec.onspeechend=null;}
 function cancel(){const rec=active.current?.recognition;active.current=null;if(rec){disconnect(rec);try{rec.abort();}catch{}}setListening(null);setPhase('idle');setError('');}
 useEffect(()=>()=>{const rec=active.current?.recognition;active.current=null;if(rec){disconnect(rec);try{rec.abort();}catch{}}},[]);
 function toggle(language:Language){
  const previous=active.current;
  if(previous?.language===language){if(previous.stopping)return;previous.stopping=true;setPhase('stopping');try{previous.recognition.stop();}catch{cancel();}return;}
  cancel();const Ctor=constructorForBrowser();if(!Ctor){setError('Voice input is unavailable in this browser.');return;}
  try{
   const rec=new Ctor();configureRecognition(rec,language);
   active.current={recognition:rec,language,stopping:false};setListening(language);setPhase('starting');
   const current=()=>active.current?.recognition===rec;
   let lastText='';
   rec.onstart=()=>{if(current())setPhase('listening');};
   rec.onspeechstart=()=>{if(current()&&!active.current?.stopping)setPhase('speaking');};
   rec.onspeechend=()=>{if(current()&&!active.current?.stopping)setPhase(p=>p==='stopping'?p:'listening');};
   rec.onresult=event=>{if(!current())return;const text=recognitionText(event.results);if(text&&text!==lastText){lastText=text;callback.current(language,text);}if(text.length>=500&&!active.current?.stopping){if(active.current)active.current.stopping=true;setPhase('stopping');try{rec.stop();}catch{cancel();}}};
   rec.onerror=event=>{if(!current())return;active.current=null;disconnect(rec);setListening(null);setPhase('idle');setError(event.error==='not-allowed'||event.error==='service-not-allowed'?'Allow microphone access to use voice input.':event.error==='no-speech'?'No speech detected. Try again.':event.error==='aborted'?'':'Voice input unavailable. Try again.');};
   rec.onend=()=>{if(current()){active.current=null;disconnect(rec);setListening(null);setPhase('idle');}};
   rec.start();
  }catch{cancel();setError('Could not start voice input.');}
 }
 return {supported:!!constructorForBrowser(),listening,phase,error,toggle,cancel};
}
