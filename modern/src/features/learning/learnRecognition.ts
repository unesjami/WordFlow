import {useEffect,useRef,useState} from 'react';
import {normalizeAnswer} from './model';
export type StudyStep='word'|'sentence'|'complete';
type Result={isFinal:boolean;length:number;[index:number]:{transcript:string}};
type RecognitionEvent={results:ArrayLike<Result>};
interface Recognition {lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;onstart:(()=>void)|null;onresult:((e:RecognitionEvent)=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;start():void;abort():void;stop():void;}
function browserRecognition(){if(typeof window==='undefined')return;const w=window as Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};return w.SpeechRecognition??w.webkitSpeechRecognition;}
function tokens(text:string){return normalizeAnswer(text).replace(/[’‘]/g,"'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)??[];}
export function spokenMatch(expected:string,actual:string):number{
 const a=tokens(expected),b=tokens(actual);if(!a.length||!b.length)return 0;
 // Word error rate with insertions, deletions, substitutions. An unrelated
 // prefix or repeated single word cannot pass a multi-word sentence.
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row.push(Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1])));prev=row;}
 return Math.max(0,1-prev[b.length]/a.length);
}
export function passesSpeech(step:'word'|'sentence',expected:string,actual:string){return spokenMatch(expected,actual)+1e-9>=(step==='word'?1:.7);}
export type MicPhase='idle'|'starting'|'listening'|'retry'|'unavailable';
export function useLearnRecognition(){
 const [phase,setPhase]=useState<MicPhase>('idle');
 const active=useRef<{dispose:()=>void}|null>(null);
 function cancel(){const old=active.current;active.current=null;old?.dispose();setPhase('idle');}
 useEffect(()=>()=>{const old=active.current;active.current=null;old?.dispose();},[]);
 function start(step:'word'|'sentence',expected:string,onPass:()=>void){
  cancel();const Ctor=browserRecognition();if(!Ctor){setPhase('unavailable');return;}
  let rec:Recognition;try{rec=new Ctor();}catch{setPhase('unavailable');return;}
  let deadline:ReturnType<typeof setTimeout>|undefined,finalText='';
  const session={dispose:()=>{clearTimeout(deadline);rec.onstart=rec.onresult=rec.onerror=rec.onend=null;try{rec.abort();}catch{}}};
  const current=()=>active.current===session;
  const finish=(status:MicPhase,pass=false)=>{if(!current())return;active.current=null;session.dispose();setPhase(status);if(pass)onPass();};
  rec.lang='en-US';rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=3;
  rec.onstart=()=>{if(current())setPhase('listening');};
  rec.onresult=e=>{
   if(!current())return;
   const results=Array.from(e.results).filter(r=>r.isFinal);
   finalText=results.map(r=>r[0]?.transcript??'').join(' ');
   const alternative=results.length===1?Array.from(results[0]).some(r=>passesSpeech(step,expected,r.transcript)):false;
   if(alternative||passesSpeech(step,expected,finalText))finish('idle',true);
  };
  rec.onend=()=>finish('retry',false);
  rec.onerror=e=>finish(['not-allowed','service-not-allowed','audio-capture','network','language-not-supported'].includes(e.error)?'unavailable':'retry');
  active.current=session;setPhase('starting');deadline=setTimeout(()=>finish('retry'),16000);
  try{rec.start();}catch{finish('unavailable');}
 }
 return {phase,supported:!!browserRecognition(),start,cancel};
}
