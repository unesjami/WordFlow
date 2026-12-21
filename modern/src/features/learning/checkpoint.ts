import type {Word,Review} from '../../domain';
import type {Mode} from './model';
import type {StudyStep} from './learnRecognition';
export type LessonPhase='plan'|'study'|'recall'|'exercise'|'result';
export type Score={right:number;total:number};
type PendingReview={known:boolean;review:Review};
export type LessonCheckpoint={id:string;phase:Exclude<LessonPhase,'plan'>;queue:Word[];index:number;answer:string;revealed:boolean;reverse:boolean;remembered:number;missed:number;exerciseIndex:number;exerciseScores:Score[];lastFeedback:'remembered'|'review'|null;pending?:PendingReview;studyStep?:StudyStep;mapVisible?:boolean;finished?:boolean;learnSkipped?:boolean};
export type ExerciseCheckpoint={mode:Mode;queue:Word[];index:number;right:number;answer:string;feedback:boolean|null;options:string[];speaking?:'prompt'|'passed';speechTarget?:string};
export const lessonKey=(userId:string)=>'wf-memorize-session:'+userId;
export const exerciseKey=(userId:string)=>'wf-memorize-exercise:'+userId;
export const wordIdentity=(word:Word)=>JSON.stringify([word.timestamp,word.en,word.fa]);
function integer(n:unknown,min:number,max:number):n is number{return typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;}
function record(value:unknown):value is Record<string,unknown>{return typeof value==='object'&&value!==null&&!Array.isArray(value);}
function resolveQueue(ids:unknown,words:readonly Word[]):Word[]|null{
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)return null;
 const map=new Map(words.map(word=>[wordIdentity(word),word]));
 const queue=ids.map(id=>map.get(id));
 return queue.every((word):word is Word=>!!word)?queue:null;
}
function score(value:unknown):value is Score{return record(value)&&integer(value.total,0,Number.MAX_SAFE_INTEGER)&&integer(value.right,0,value.total);}
function review(value:unknown):value is Review{return record(value)&&integer(value.count,1,Number.MAX_SAFE_INTEGER)&&integer(value.correct,0,value.count)&&integer(value.interval,0,365)&&typeof value.due==='number'&&Number.isFinite(value.due);}
export function encodeLesson(state:LessonCheckpoint){return JSON.stringify({...state,version:1,queue:state.queue.map(wordIdentity)});}
export function decodeLesson(raw:string|null,words:readonly Word[]):LessonCheckpoint|null{
 try{
  if(!raw)return null;const value:unknown=JSON.parse(raw);
  if(!record(value)||value.version!==1||typeof value.id!=='string'||!value.id||!['study','recall','exercise','result'].includes(String(value.phase)))return null;
  const queue=resolveQueue(value.queue,words);
  if(!queue?.length||!integer(value.index,0,queue.length-1)||typeof value.answer!=='string'||typeof value.revealed!=='boolean'||typeof value.reverse!=='boolean'||!integer(value.remembered,0,queue.length)||!integer(value.missed,0,queue.length-value.remembered)||!integer(value.exerciseIndex,0,3)||!Array.isArray(value.exerciseScores)||value.exerciseScores.length>4||!value.exerciseScores.every(score)||!(value.lastFeedback===null||value.lastFeedback==='remembered'||value.lastFeedback==='review'))return null;
  const state:LessonCheckpoint={id:value.id,phase:value.phase as LessonCheckpoint['phase'],queue,index:value.index,answer:value.answer,revealed:value.revealed,reverse:value.reverse,remembered:value.remembered,missed:value.missed,exerciseIndex:value.exerciseIndex,exerciseScores:value.exerciseScores,lastFeedback:value.lastFeedback};
  if(value.studyStep==='word'||value.studyStep==='sentence'||value.studyStep==='complete')state.studyStep=value.studyStep;
  if(typeof value.mapVisible==='boolean')state.mapVisible=value.mapVisible;
  if(typeof value.finished==='boolean'&&state.phase==='result')state.finished=value.finished;
  if(typeof value.learnSkipped==='boolean')state.learnSkipped=value.learnSkipped;
  // A refresh may interrupt the await after the review was already committed
  // to the local vocabulary store. Reconcile against that durable review.
  if(state.phase==='recall'&&record(value.pending)&&typeof value.pending.known==='boolean'&&review(value.pending.review)){
   const saved=queue[state.index].review,expected=value.pending.review;
   if(saved&&saved.count>=expected.count){
    if(value.pending.known)state.remembered++;else state.missed++;
    state.lastFeedback=value.pending.known?'remembered':'review';state.answer='';state.revealed=false;
    if(state.index+1>=queue.length){state.phase='exercise';state.exerciseIndex=0;if(value.mapVisible!==undefined)state.mapVisible=true;}else state.index++;
   }
  }
  return state;
 }catch{return null;}
}
export function readLesson(userId:string,words:readonly Word[]){try{return decodeLesson(localStorage.getItem(lessonKey(userId)),words);}catch{return null;}}
export function saveLesson(userId:string,state:LessonCheckpoint|null){
 try{if(state)localStorage.setItem(lessonKey(userId),encodeLesson(state));else{localStorage.removeItem(lessonKey(userId));localStorage.removeItem(exerciseKey(userId));}}catch{}
}
export function encodeExercise(id:string,stage:number,state:ExerciseCheckpoint){return JSON.stringify({...state,version:1,id,stage,queue:state.queue.map(wordIdentity)});}
export function decodeExercise(raw:string|null,id:string,stage:number,mode:Mode,words:readonly Word[]):ExerciseCheckpoint|null{
 try{
  if(!raw)return null;const value:unknown=JSON.parse(raw);
  if(!record(value)||value.version!==1||value.id!==id||value.stage!==stage||value.mode!==mode)return null;
  const queue=resolveQueue(value.queue,words);
  if(!queue||!integer(value.index,0,queue.length)||!integer(value.right,0,queue.length)||typeof value.answer!=='string'||!(value.feedback===null||typeof value.feedback==='boolean')||!Array.isArray(value.options)||!value.options.every(option=>typeof option==='string'))return null;
  if(value.index===queue.length&&value.feedback!==null)return null;
  if(mode==='choice'&&value.index<queue.length&&!value.options.includes(queue[value.index].fa))return null;
  const state:ExerciseCheckpoint={mode,queue,index:value.index,right:value.right,answer:value.answer,feedback:value.feedback,options:value.options};
  // Optional substep; older checkpoints retain the original dictation flow.
  if(mode==='listen'&&value.index<queue.length&&typeof value.feedback==='boolean'&&(value.speaking==='prompt'||value.speaking==='passed')){
   state.speaking=value.speaking;
   if(typeof value.speechTarget==='string'&&value.speechTarget.length<=1000)state.speechTarget=value.speechTarget;
   if(state.speaking==='passed'&&!state.speechTarget?.trim())state.speaking='prompt';
  }
  return state;
 }catch{return null;}
}
export function readExercise(userId:string,id:string,stage:number,mode:Mode,words:readonly Word[]){try{return decodeExercise(localStorage.getItem(exerciseKey(userId)),id,stage,mode,words);}catch{return null;}}
export function saveExercise(userId:string,id:string,stage:number,state:ExerciseCheckpoint){try{localStorage.setItem(exerciseKey(userId),encodeExercise(id,stage,state));}catch{}}
