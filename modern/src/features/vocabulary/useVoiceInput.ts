import {useEffect,useRef,useState} from 'react';
import type {Language} from '../../services/translation';
type SpeechResult={isFinal:boolean;0:{transcript:string}};
type SpeechEvent={results:ArrayLike<SpeechResult>};
interface Recognition{lang:string;continuous:boolean;interimResults:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;start():void;stop():void;abort():void}
type RecognitionConstructor=new()=>Recognition;
function constructorForBrowser(){if(typeof window==='undefined')return undefined;const browser=window as Window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};return browser.SpeechRecognition??browser.webkitSpeechRecognition;}
export function useVoiceInput(onTranscript:(language:Language,text:string)=>void){
 const [listening,setListening]=useState<Language|null>(null),[error,setError]=useState('');
 const active=useRef<Recognition|null>(null),callback=useRef(onTranscript);callback.current=onTranscript;
 function cancel(){const rec=active.current;active.current=null;if(rec){rec.onresult=null;rec.onerror=null;rec.onend=null;try{rec.abort();}catch{}}setListening(null);setError('');}
 useEffect(()=>()=>{const rec=active.current;active.current=null;if(rec){rec.onresult=null;rec.onerror=null;rec.onend=null;try{rec.abort();}catch{}}},[]);
 function toggle(language:Language){
  if(active.current&&listening===language){try{active.current.stop();}catch{cancel();}return;}
  cancel();const Ctor=constructorForBrowser();if(!Ctor){setError('Voice input is unavailable in this browser.');return;}
  try{
   const rec=new Ctor();rec.lang=language==='en'?'en-US':'fa-IR';rec.continuous=false;rec.interimResults=false;
   active.current=rec;setListening(language);
   rec.onresult=event=>{if(active.current!==rec)return;const text=Array.from(event.results).filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim();if(text)callback.current(language,text);};
   rec.onerror=event=>{if(active.current!==rec)return;active.current=null;setListening(null);setError(event.error==='not-allowed'||event.error==='service-not-allowed'?'Allow microphone access to use voice input.':event.error==='no-speech'?'No speech detected. Try again.':'Voice input unavailable. Try again.');};
   rec.onend=()=>{if(active.current===rec){active.current=null;setListening(null);}};
   rec.start();
  }catch{cancel();setError('Could not start voice input.');}
 }
 return {supported:!!constructorForBrowser(),listening,error,toggle,cancel};
}
