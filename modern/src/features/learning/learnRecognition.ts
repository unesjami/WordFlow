import {useEffect,useRef,useState} from 'react';
import {normalizeAnswer} from './model';
export type StudyStep='word'|'sentence'|'complete';
type Result={isFinal:boolean;length:number;[index:number]:{transcript:string}};
type RecognitionEvent={results:ArrayLike<Result>};
interface Recognition {lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;onstart:(()=>void)|null;onresult:((e:RecognitionEvent)=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;onspeechend:(()=>void)|null;start():void;abort():void;stop():void;}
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
// Recognition engines sometimes transcribe the sound "you" as the letter U.
function spokenWordTokens(text:string){return tokens(text).map(token=>token==='u'?'you':token);}
export function passesSpeech(step:'word'|'sentence',expected:string,actual:string){
 if(step==='word'){const a=spokenWordTokens(expected),b=spokenWordTokens(actual);if(a.length===1)return b.length>0&&b.every(token=>token===a[0]);return spokenMatch(a.join(' '),b.join(' '))===1;}
 return spokenMatch(expected,actual)>.5;
}
// Align in sequence, so an incorrectly repeated token cannot highlight a
// different word. Preserve offsets for the actual rendered sentence.
export function matchedWordIndices(expected:string,actual:string):number[]{
 const a=spokenWordTokens(expected),b=spokenWordTokens(actual);
 const table=Array.from({length:a.length+1},()=>Array<number>(b.length+1).fill(0));
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)table[i][j]=a[i-1]===b[j-1]?table[i-1][j-1]+1:Math.max(table[i-1][j],table[i][j-1]);
 const indices:number[]=[];let i=a.length,j=b.length;
 while(i&&j){if(a[i-1]===b[j-1]){indices.push(i-1);i--;j--;}else if(table[i-1][j]>=table[i][j-1])i--;else j--;}
 return indices.reverse();
}
export function bestTranscript(results:ArrayLike<Result>,step:'word'|'sentence',expected:string,finalOnly=false):string{
 const rows=Array.from(results).filter(row=>!finalOnly||row.isFinal);
 // Evaluate the highest ranked alternatives for the short-word case and
 // retain the browser's full transcript for continuous sentence recognition.
 const primary=rows.map(row=>row[0]?.transcript??'').join(' ').trim();
 const candidates=rows.length===1?[primary,...Array.from(rows[0]).map(option=>option?.transcript??'')]:[primary];
 return candidates.reduce((best,next)=>{const rank=(text:string)=>Number(passesSpeech(step,expected,text))*2+spokenMatch(expected,text);return rank(next)>rank(best)?next:best;},primary);
}
export function passesExerciseSpeech(step:'word'|'sentence',expected:string,actual:string,minimumSentenceMatch=.8){
 return passesSpeech(step,expected,actual)&&(step!=='sentence'||spokenMatch(expected,actual)>=minimumSentenceMatch);
}
export function canAdvanceStudy(step:StudyStep,hasExample:boolean,loading:boolean){return step==='complete'||(step==='sentence'&&!hasExample&&!loading);}

export type MicPhase='idle'|'starting'|'listening'|'retry'|'unavailable';
export function useLearnRecognition(){
 const [phase,setPhase]=useState<MicPhase>('idle');
 const [transcript,setTranscript]=useState('');
 const active=useRef<{dispose:()=>void;stop:()=>void}|null>(null);
 function cancel(){const old=active.current;active.current=null;old?.dispose();setPhase('idle');setTranscript('');}
 function stop(){active.current?.stop();}
 useEffect(()=>()=>{const old=active.current;active.current=null;old?.dispose();},[]);
 function start(step:'word'|'sentence',expected:string,onPass:()=>void,minimumSentenceMatch?:number){
  cancel();const Ctor=browserRecognition();if(!Ctor){setPhase('unavailable');return;}
  let rec:Recognition;try{rec=new Ctor();}catch{setPhase('unavailable');return;}
  let deadline:ReturnType<typeof setTimeout>|undefined,ending:ReturnType<typeof setTimeout>|undefined,quiet:ReturnType<typeof setTimeout>|undefined;
  let finalText='',lastText='',stopping=false;
  const current=()=>active.current===session;
  const finish=(status:MicPhase,pass=false)=>{if(!current())return;active.current=null;session.dispose();setPhase(status);if(pass)onPass();};
  const accepted=(text:string)=>minimumSentenceMatch===undefined?passesSpeech(step,expected,text):passesExerciseSpeech(step,expected,text,minimumSentenceMatch);
  const settle=()=>{const pass=accepted(minimumSentenceMatch===undefined?finalText||lastText:finalText);finish(pass?'idle':'retry',pass);};
  function requestStop(){
   if(!current()||stopping)return;stopping=true;clearTimeout(deadline);clearTimeout(quiet);
   // Allow the engine to deliver its final result before closing.
   ending=setTimeout(settle,1800);try{rec.stop();}catch{settle();}
  }
  const session={stop:requestStop,dispose:()=>{clearTimeout(deadline);clearTimeout(ending);clearTimeout(quiet);rec.onstart=rec.onresult=rec.onerror=rec.onend=rec.onspeechend=null;try{rec.abort();}catch{}}};
  rec.lang='en-US';rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=5;
  rec.onstart=()=>{if(current())setPhase('listening');};
  rec.onresult=e=>{
   if(!current())return;
   const nextText=bestTranscript(e.results,step,expected);finalText=bestTranscript(e.results,step,expected,true);
   if(nextText&&nextText!==lastText){clearTimeout(quiet);quiet=setTimeout(requestStop,1100);}
   lastText=nextText;setTranscript(lastText);
   if(accepted(finalText)){finish('idle',true);return;}
  };
  rec.onspeechend=()=>requestStop();
  rec.onend=settle;
  rec.onerror=e=>{if(e.error==='no-speech'&&lastText){settle();return;}finish(['not-allowed','service-not-allowed','audio-capture','network','language-not-supported'].includes(e.error)?'unavailable':'retry');};
  active.current=session;setPhase('starting');deadline=setTimeout(requestStop,12000);
  try{rec.start();}catch{finish('unavailable');}
 }
 return {phase,transcript,supported:!!browserRecognition(),start,stop,cancel};
}
