import {useRef,useState,useLayoutEffect,useEffect} from 'react';
import {ListChecks,Keyboard,Headphones,TextCursorInput,ArrowRight,X,Check,Mic,Volume2} from 'lucide-react';
import type {Word} from '../../domain';
import {practiceQueue,choices,cloze,normalizeAnswer,guidedQueue,guidedChoices,guidedCloze} from './model';
import type {Mode} from './model';
import {stopSpeech} from '../../services/speech';
import {PronounceButton} from './PronounceButton';
import {readExercise,saveExercise} from './checkpoint';
import {localLessonExample,fetchLessonExample} from './lessonExample';
import {useLearnRecognition,matchedWordIndices} from './learnRecognition';
import './exercise-flow.css';
import {SpeechWave} from './SpeechWave';

const modeIcons={choice:ListChecks,typing:Keyboard,listen:Headphones,cloze:TextCursorInput};
const modes:Record<Mode,string>={choice:'Multiple choice',typing:'English recall',listen:'Listening & speaking',cloze:'Fill in the blank'};
const instructions:Record<Mode,string>={choice:'Choose the correct meaning',typing:'Type the English translation',listen:'Type what you hear',cloze:'Complete the missing English word'};
type SpeakingPhase='prompt'|'passed';


function SpeakingExercise({word,target,phase,onTarget,onPass,onContinue,onError,continueLabel}:{word:Word;target:string;phase:SpeakingPhase;onTarget:(text:string)=>void;onPass:()=>void;onContinue:()=>void;onError:(message:string)=>void;continueLabel:string}){
 const mic=useLearnRecognition();
 const heading=useRef<HTMLHeadingElement>(null);
 useLayoutEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
 const [loading,setLoading]=useState(!target);
 const fallback=localLessonExample(word)??word.en;
 const spoken=target||fallback;
 const isSentence=spoken!==word.en;
 const active=mic.phase==='starting'||mic.phase==='listening';
 const passed=phase==='passed';
 const matched=new Set(matchedWordIndices(spoken,mic.transcript));
 useEffect(()=>{
  if(target||passed){setLoading(false);return;}
  const local=localLessonExample(word);
  if(local){onTarget(local);setLoading(false);return;}
  const controller=new AbortController();
  const timer=window.setTimeout(()=>{controller.abort();onTarget(word.en);setLoading(false);},4500);
  void fetchLessonExample(word,controller.signal).then(example=>{if(!controller.signal.aborted){onTarget(example??word.en);setLoading(false);}}).catch(()=>{if(!controller.signal.aborted){onTarget(word.en);setLoading(false);}}).finally(()=>clearTimeout(timer));
  return()=>{clearTimeout(timer);controller.abort();};
 },[word,target,passed]);
 function start(){if(active){mic.stop();return;}stopSpeech();mic.start(isSentence?'sentence':'word',spoken,onPass,.8);}
 function proceed(){mic.cancel();stopSpeech();onContinue();}
 return <>
  <div className="wf-exercise-main">
   <h3 ref={heading} tabIndex={-1} className="wf-exercise-instruction">{isSentence?'Speak the sentence':'Speak the word'}</h3>
   <div className="wf-exercise-prompt wf-exercise-speech-prompt">
    {(active||loading)?<span className="wf-exercise-audio-disabled" aria-hidden="true"><Volume2 size={18}/></span>:<PronounceButton text={spoken} onError={onError} label="Listen to the English pronunciation"/>}
    <p lang="en" dir="ltr">{spoken.split(/([\p{L}\p{N}]+(?:['’‘][\p{L}\p{N}]+)*)/gu).map((part,i)=>i%2?<span key={i} data-spoken={matched.has((i-1)/2)}>{part}</span>:part)}</p>
   </div>
   <button type="button" className="wf-exercise-record" data-phase={passed?'passed':mic.phase} disabled={passed||loading||!mic.supported} onClick={start} aria-label={active?'Stop and check speech':'Start speaking'}>
    {passed?<Check size={26}/>:mic.phase==='listening'?<SpeechWave/>:<Mic size={23}/>}
    <span>{passed?'Speech recognized':loading?'Preparing example…':mic.phase==='starting'?'Starting microphone…':mic.phase==='listening'?'Listening · tap to finish':mic.phase==='retry'||mic.phase==='unavailable'?'Try again':'Tap to speak'}</span>
   </button>
   {mic.transcript&&<p className="wf-exercise-transcript" aria-live="polite">Heard: <span lang="en">{mic.transcript}</span></p>}
   {!mic.supported||mic.phase==='unavailable'?<p className="wf-exercise-hint" role="status">Microphone or speech recognition unavailable. Check browser permissions or skip this speaking step.</p>:mic.phase==='retry'?<p className="wf-exercise-hint" role="status">Not quite. Listen again and repeat clearly.</p>:null}
  </div>
  <div className="wf-exercise-footer" data-state={passed?'correct':'idle'}>
   {passed?<div className="wf-exercise-result" role="status"><Check size={22}/><div><strong>Nice work!</strong><p>Your speech was recognized.</p></div></div>:<button type="button" className="wf-memo-text-button" onClick={proceed}>Skip speaking</button>}
   {passed&&<button type="button" className="wf-memo-primary" onClick={proceed}>{continueLabel}<ArrowRight size={18}/></button>}
  </div>
 </>;
}

export function PracticePanel({words,onActivity,guidedMode,choicePool=words,onComplete,checkpoint,nextLabel='Continue'}:{words:Word[];onActivity:(correct:boolean)=>void;guidedMode?:Mode;choicePool?:Word[];onComplete?:(right:number,total:number)=>void;nextLabel?:string;checkpoint?:{userId:string;id:string;stage:number}}){
 const [restored]=useState(()=>checkpoint&&guidedMode?readExercise(checkpoint.userId,checkpoint.id,checkpoint.stage,guidedMode,words):null);
 const [mode,setMode]=useState<Mode|null>(guidedMode??null);
 const [queue,setQueue]=useState<Word[]>(()=>restored?.queue??(guidedMode?guidedQueue(words,guidedMode,choicePool):[]));
 const [index,setIndex]=useState(restored?.index??0);
 const [right,setRight]=useState(restored?.right??0);
 const [answer,setAnswer]=useState(restored?.answer??'');
 const [feedback,setFeedback]=useState<boolean|null>(restored?.feedback??null);
 const [speaking,setSpeaking]=useState<SpeakingPhase|null>(restored?.speaking??null);
 const [speechTarget,setSpeechTarget]=useState(restored?.speechTarget??'');
 const [error,setError]=useState('');
 const [options,setOptions]=useState<string[]>(()=>restored?.options??(guidedMode==='choice'&&queue[0]?guidedChoices(queue[0],choicePool):[]));
 const answered=useRef(restored?.feedback!==null&&restored?.feedback!==undefined);
 const advancing=useRef(false);
 const continueRef=useRef<HTMLButtonElement>(null);
 const questionHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(!speaking&&feedback===null)questionHeading.current?.focus({preventScroll:true});},[index,mode]);
 useLayoutEffect(()=>{if(checkpoint&&guidedMode&&mode===guidedMode)saveExercise(checkpoint.userId,checkpoint.id,checkpoint.stage,{mode,queue,index,right,answer,feedback,options,...(speaking?{speaking,speechTarget}: {})});},[checkpoint?.userId,checkpoint?.id,checkpoint?.stage,guidedMode,mode,queue,index,right,answer,feedback,options,speaking,speechTarget]);
 useEffect(()=>{if(feedback!==null&&!speaking)continueRef.current?.focus({preventScroll:true});},[feedback,speaking]);
 const current=queue[index];
 const expected=current?(mode==='choice'?current.fa:current.en):'';
 function start(m:Mode){
  stopSpeech();setError('');const q=practiceQueue(words,m);
  if(!q.length){setError(m==='choice'?'Add at least two different meanings first.':m==='cloze'?'Add example sentences containing the English word.':'Translate a word or sentence first.');return;}
  setMode(m);setQueue(q);setIndex(0);setRight(0);setAnswer('');setFeedback(null);setSpeaking(null);setSpeechTarget('');answered.current=false;advancing.current=false;setOptions(m==='choice'?choices(q[0],words):[]);
 }
 function check(value:string){if(answered.current||!value.trim()||!current)return;answered.current=true;const ok=normalizeAnswer(value)===normalizeAnswer(expected);setFeedback(ok);setAnswer(value);if(ok)setRight(n=>n+1);onActivity(ok);}
 function next(){
  if(advancing.current)return;
  advancing.current=true;stopSpeech();setError('');
  if(guidedMode&&onComplete&&index+1>=queue.length){onComplete(right,queue.length);return;}
  setIndex(i=>i+1);setFeedback(null);setAnswer('');setSpeaking(null);setSpeechTarget('');answered.current=false;setOptions(mode==='choice'&&queue[index+1]?(guidedMode?guidedChoices(queue[index+1],choicePool):choices(queue[index+1],words)):[]);advancing.current=false;
 }
 function continueAnswer(){
  if(mode==='listen'&&!speaking&&current){stopSpeech();setError('');setSpeechTarget(localLessonExample(current)??'');setSpeaking('prompt');return;}
  next();
 }
 function exit(){stopSpeech();setMode(null);setSpeaking(null);setSpeechTarget('');setError('');}
 const nextText=guidedMode&&index+1>=queue.length?nextLabel:'Continue';
 const finishedQuestion=feedback!==null&&(mode!=='listen'||speaking==='passed');
 return <section className="wf-memo-exercise wf-exercise-flow rounded-xl border p-5">
 {error&&<p role="alert" className="wf-exercise-hint">{error}</p>}
 {mode===null?<div className="wf-exercise-menu">{(Object.keys(modes) as Mode[]).map(m=>{const Icon=modeIcons[m];return <button key={m} onClick={()=>start(m)} className="wf-learning-choice"><Icon size={22}/>{modes[m]}</button>;})}</div>
 :!current?<><h3>{queue.length?'Exercise complete':'No suitable items'}</h3><p>{queue.length?right+' of '+queue.length+' answers correct':'Continue to the next exercise.'}</p><button onClick={()=>guidedMode?onComplete?.(right,queue.length):exit()} className="wf-memo-primary">{guidedMode?nextLabel:'Choose another exercise'}<ArrowRight size={16}/></button></>
 :<>
  <div className="wf-exercise-meta"><div className="wf-memo-progress" role="progressbar" aria-label="Practice progress" aria-valuenow={index+Number(finishedQuestion)} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:(index+Number(finishedQuestion))/queue.length*100+'%'}}/></div><p><span>Question {index+1} / {queue.length}{mode==='listen'&&(speaking?' · Speaking':' · Dictation')}</span><span>{right} correct</span></p></div>
  {speaking?<SpeakingExercise key={index} word={current} target={speechTarget} phase={speaking} onTarget={setSpeechTarget} onPass={()=>setSpeaking('passed')} onContinue={next} onError={setError} continueLabel={nextText}/>:<>
   <div key={index} className="wf-exercise-main">
    <h3 ref={questionHeading} tabIndex={-1} className="wf-exercise-instruction">{instructions[mode]}</h3>
    <div className="wf-exercise-prompt" data-mode={mode}>
     {mode==='listen'?<><PronounceButton text={current.en} onError={setError} showLabel/><span>Listen carefully, then type the English.</span></>
     :<><p dir="auto" lang={mode==='typing'?'fa-AF':'en'}>{mode==='choice'?current.en:mode==='cloze'?(guidedMode?guidedCloze(current):cloze(current)):current.fa}</p>{mode==='choice'&&<PronounceButton text={current.en} onError={setError} label="Listen to the word"/>}{mode==='cloze'&&guidedMode&&<small lang="fa-AF" dir="rtl">{current.fa}</small>}</>}
    </div>
    {mode==='choice'?<div className="wf-exercise-options" role="group" aria-label="Possible answers">{options.map(option=>{
      const selected=answer===option,isCorrect=normalizeAnswer(option)===normalizeAnswer(expected);
      return <button type="button" key={option} dir="auto" disabled={feedback!==null} aria-pressed={selected} data-selected={selected} data-result={feedback===null?'':isCorrect?'correct':selected?'incorrect':''} onClick={()=>setAnswer(option)}><span>{option}</span>{feedback!==null&&isCorrect?<Check size={19}/>:feedback!==null&&selected?<X size={19}/>:<i aria-hidden="true"/>}</button>;
     })}</div>:<form id="wf-exercise-answer-form" onSubmit={e=>{e.preventDefault();check(answer);}} className="wf-exercise-typing"><label htmlFor="wf-exercise-answer">Your answer</label><input id="wf-exercise-answer" lang="en" dir="ltr" autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={feedback!==null} value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type in English…" /></form>}
   </div>
   <div className="wf-exercise-footer" data-state={feedback===null?'idle':feedback?'correct':'incorrect'}>
    {feedback!==null&&<div className="wf-exercise-result" role="status">{feedback?<Check size={22}/>:<X size={22}/>}<div><strong>{feedback?'Correct!':'Not quite'}</strong>{!feedback&&<p>Correct answer: <b dir="auto">{expected}</b></p>}</div></div>}
    {feedback===null?<button type={mode==='choice'?'button':'submit'} form={mode==='choice'?undefined:'wf-exercise-answer-form'} onClick={mode==='choice'?()=>check(answer):undefined} disabled={!answer.trim()} className="wf-memo-primary">Check<ArrowRight size={18}/></button>:<button ref={continueRef} type="button" onClick={continueAnswer} className="wf-memo-primary">{mode==='listen'?'Speaking':nextText}<ArrowRight size={18}/></button>}
   </div>
  </>}
  {!guidedMode&&<button type="button" onClick={exit} className="wf-memo-text-button"><X size={16}/>End session</button>}
 </>}
 </section>;
}
