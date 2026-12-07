import {lazy,Suspense,useMemo,useRef,useState,useEffect,useLayoutEffect,useSyncExternalStore} from 'react';
import {ArrowRight,ArrowLeft,Check,Eye,Trophy,RefreshCw,BookOpen,Brain,Layers,Sparkles,ListChecks,Keyboard,Headphones,TextCursorInput,Volume2,Mic,Lock} from 'lucide-react';
import type {Word,Review} from '../../domain';
import {normalizeAnswer,rate,guidedModes} from './model';
import {readyItems,practicePool,prepareSelection,togglePreparedWord,selectedItems,SESSION_WORD_LIMIT} from './session';
import {PronounceButton} from './PronounceButton';
import {stopSpeech,speakLearningText,getSpeechState,subscribeSpeech,stopSpeechForOwner} from '../../services/speech';
import {localBilingualExample,fetchBilingualExample,exampleParts,type LessonExample} from './lessonExample';
import {readLesson,saveLesson,type LessonCheckpoint,type LessonPhase} from './checkpoint';
import {useLearnRecognition,matchedWordIndices,canAdvanceStudy,type StudyStep} from './learnRecognition';
import {journeyStage,journeyStatus,canOpenJourneyStage,shouldAutoOpenJourney,canReplayJourneyStage,replayCheckpoint} from './journey';
import './memorize-journey.css';
const lessonAudioOwner='wf-memo-lesson';
function LearnExample({word,example,loading,heard='',verified=false,active=false}:{word:Word;example?:LessonExample;loading:boolean;heard?:string;verified?:boolean;active?:boolean}){
 const render=(sentence:string,term:string)=>exampleParts(sentence,term).map((part,i)=>part.highlight?<mark key={i}>{part.text}</mark>:<span key={i}>{part.text}</span>);
 const renderEnglish=(sentence:string)=>{if(!active&&!verified)return render(sentence,word.en);const matched=new Set(matchedWordIndices(sentence,heard));let n=0;return sentence.split(/([\p{L}\p{N}]+(?:['’‘][\p{L}\p{N}]+)*)/gu).map((part,i)=>i%2?<span key={i} data-spoken={matched.has(n++)}>{part}</span>:part);};
 return <div className="wf-memo-learn-example"><div><small>Example</small>{example?<><p lang="en" dir="ltr">{renderEnglish(example.en)}</p>{example.fa?<p className="wf-memo-example-dari" lang="fa-AF" dir="rtl">{render(example.fa,word.fa)}</p>:<p className="wf-memo-example-empty" lang="fa-AF" dir="rtl">{loading?'ترجمه در حال آماده شدن…':'ترجمهٔ جمله در دسترس نیست.'}</p>}</>:<p className="wf-memo-example-empty">{loading?'Finding an example…':'No usage example available.'}</p>}</div></div>;
}
const PracticePanel=lazy(()=>import('./PracticePanel').then(m=>({default:m.PracticePanel})));
type Phase=LessonPhase;
type Replay={stage:number;origin:LessonCheckpoint;exit:()=>void};
type Props={replay?:Replay;userId:string;words:Word[];readyCount:number;disabled:boolean;saveReview:(word:Word,review:Review)=>Promise<boolean>;onActivity:(correct:boolean)=>void;onAdd:()=>void;onError:(message:string)=>void};
export function MemorizePanel({userId,words,readyCount,disabled,saveReview,onActivity,onAdd,onError,replay}:Props){
 const [restored]=useState(()=>replay?replayCheckpoint(replay.origin,replay.stage):readLesson(userId,words));
 const [replayStage,setReplayStage]=useState<number|null>(null);
 const [sessionId,setSessionId]=useState(()=>restored?.id??'');
 const ready=useMemo(()=>readyItems(words),[words,readyCount]);
 const [custom,setCustom]=useState<Set<Word>|null>(null);
 const [exerciseIndex,setExerciseIndex]=useState(restored?.exerciseIndex??0);
 const [exerciseScores,setExerciseScores]=useState<{right:number;total:number}[]>(restored?.exerciseScores??[]);
 const pool=useMemo(()=>practicePool(words,ready,true),[words,ready]);
 const selection=useMemo(()=>prepareSelection(pool,custom),[pool,custom]);
 const chosen=useMemo(()=>selectedItems(pool,selection),[pool,selection]);
 const selectionLimit=Math.min(pool.length,SESSION_WORD_LIMIT);
 const [phase,setPhase]=useState<Phase>(restored?.phase??'plan');
 const [mapVisible,setMapVisible]=useState(replay?false:restored?.mapVisible??!restored);
 const [autoStage,setAutoStage]=useState<number|null>(null);
 const transitionTimer=useRef<number|undefined>(undefined);
 const [finished,setFinished]=useState(restored?.finished??false);
 const [learnSkipped,setLearnSkipped]=useState(restored?.learnSkipped??false);
 const [queue,setQueue]=useState<Word[]>(restored?.queue??[]);
 const [index,setIndex]=useState(restored?.index??0);
 const [answer,setAnswer]=useState(restored?.answer??'');
 const [revealed,setRevealed]=useState(restored?.revealed??false);
 const [reverse,setReverse]=useState(restored?.reverse??false);
 const [remembered,setRemembered]=useState(restored?.remembered??0);
 const [missed,setMissed]=useState(restored?.missed??0);
 const [saving,setSaving]=useState(false);
 const [lastFeedback,setLastFeedback]=useState<'remembered'|'review'|null>(restored?.lastFeedback??null);
 const [saveError,setSaveError]=useState('');
 const [studyStep,setStudyStep]=useState<StudyStep>(restored?.studyStep??'word');
 const checkpoint:LessonCheckpoint|null=phase==='plan'||!sessionId||!queue.length?null:{id:sessionId,phase,queue,index,answer,revealed,reverse,remembered,missed,exerciseIndex,exerciseScores,lastFeedback,studyStep,mapVisible,finished,learnSkipped};
 const pendingReview=useRef<LessonCheckpoint['pending']>(undefined);
 // Replay never reads or writes the live session or its exercise checkpoint.
 function persistLesson(state:LessonCheckpoint|null){if(!replay)saveLesson(userId,state);}
 useLayoutEffect(()=>{persistLesson(checkpoint?{...checkpoint,pending:pendingReview.current}:null);},[userId,sessionId,phase,queue,index,answer,revealed,reverse,remembered,missed,exerciseIndex,exerciseScores,lastFeedback,studyStep,mapVisible,finished,learnSkipped]);
 const [audioReady,setAudioReady]=useState<'waiting'|'ready'|'retry'>('waiting');
 const speechAttempt=useRef(0),played=useRef('');
 const restoredAudio=useRef(restored?.phase==='study'&&restored.studyStep!=='complete');
 const mic=useLearnRecognition();
 const speech=useSyncExternalStore(subscribeSpeech,getSpeechState);
 const lessonAudio=speech.owner===lessonAudioOwner?speech.phase:'idle';
 const lessonExampleRef=useRef<{word:Word;example?:LessonExample}|null>(null);
 const [lessonExample,setLessonExample]=useState<LessonExample|undefined>();
 const [exampleLoading,setExampleLoading]=useState(false);
 function stopStudy(){speechAttempt.current++;played.current='';mic.cancel();stopSpeechForOwner(lessonAudioOwner);}
 function playStudy(word:Word,step:'word'|'sentence'='word',example?:LessonExample){
  const target=step==='word'?word.en:example?.en;
  if(!target)return;
  restoredAudio.current=false;
  mic.cancel();const attempt=++speechAttempt.current;played.current=JSON.stringify([word.timestamp,word.en,word.fa,step,target]);setAudioReady('waiting');
  stopSpeechForOwner(lessonAudioOwner);
  speakLearningText(target,()=>{if(speechAttempt.current===attempt)setAudioReady('ready');},()=>{if(speechAttempt.current===attempt)setAudioReady('retry');},lessonAudioOwner);
 }
 useEffect(()=>()=>{speechAttempt.current++;played.current='';stopSpeechForOwner(lessonAudioOwner);},[]);
 const lock=useRef(false),mounted=useRef(true),root=useRef<HTMLDivElement>(null);
 const rowKeys=useRef(new WeakMap<Word,string>()),rowSequence=useRef(0);
 function rowKey(word:Word){let key=rowKeys.current.get(word);if(!key){key='memo-'+(++rowSequence.current);rowKeys.current.set(word,key);}return key;}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{root.current?.closest('.wf-page')?.scrollTo({top:0});},[phase,mapVisible,replayStage]);
 const item=queue[index];
 useEffect(()=>{
  if(mapVisible||phase!=='study'||!item){lessonExampleRef.current=null;return;}
  const word=item,local=localBilingualExample(word);lessonExampleRef.current={word,example:local};setLessonExample(local);setExampleLoading(!local?.fa);
  if(local?.fa)return;
  const controller=new AbortController();const timeout=setTimeout(()=>{controller.abort();setExampleLoading(false);},13000);
  void fetchBilingualExample(word,controller.signal).then(value=>{if(!controller.signal.aborted){lessonExampleRef.current={word,example:value??local};setLessonExample(value??local);setExampleLoading(false);}}).finally(()=>clearTimeout(timeout));
  return()=>{clearTimeout(timeout);controller.abort();};
 },[phase,item,mapVisible]);
 const currentExample=item?(lessonExampleRef.current?.word===item?lessonExample:localBilingualExample(item)):undefined;
 const currentExampleLoading=!!item&&(lessonExampleRef.current?.word===item?exampleLoading:!currentExample?.fa);
 const spokenTarget=studyStep==='word'?item?.en:currentExample?.en;
 // Initial navigation starts speech in the user's click. This effect covers
 // restored sessions and newly resolved example sentences only.
 useEffect(()=>{
  if(mapVisible||phase!=='study'||!item||studyStep==='complete'||!spokenTarget)return;
  const key=JSON.stringify([item.timestamp,item.en,item.fa,studyStep,spokenTarget]);
  if(restoredAudio.current){played.current=key;setAudioReady('retry');return;}
  if(played.current===key)return;
  if(studyStep==='sentence'){const timer=setTimeout(()=>playStudy(item,studyStep,currentExample),500);return()=>clearTimeout(timer);}
  playStudy(item,studyStep,currentExample);
 },[phase,item,studyStep,spokenTarget,mapVisible]);
 function confirmSpoken(){
  if(studyStep==='word'){stopStudy();setAudioReady('waiting');setStudyStep('sentence');}
  else if(studyStep==='sentence'){setStudyStep('complete');}
 }
 function listenForRepeat(){
  if(studyStep==='complete'||!spokenTarget||lessonAudio!=='idle'||audioReady==='waiting')return;
  if(mic.phase==='starting'||mic.phase==='listening'){mic.stop();return;}
  mic.start(studyStep,spokenTarget,confirmSpoken);
 }
 const nextAllowed=canAdvanceStudy(studyStep,!!currentExample?.en,currentExampleLoading);
 const expected=item?(reverse?item.en:item.fa):'';
 const prompt=item?(reverse?item.fa:item.en):'';
 const matches=answer.trim()!==''&&normalizeAnswer(answer)===normalizeAnswer(expected);
 function toggle(word:Word){setCustom(previous=>togglePreparedWord(pool,prepareSelection(pool,previous),word));}
 function start(next:'study'|'recall'){if(replay){back();return;}if(!chosen.length||chosen.length>SESSION_WORD_LIMIT||disabled)return;stopStudy();stopSpeech();setStudyStep('word');setAudioReady('waiting');pendingReview.current=undefined;setSessionId(typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));setQueue(chosen);setIndex(0);setAnswer('');setRevealed(false);setRemembered(0);setMissed(0);setExerciseIndex(0);setExerciseScores([]);setLastFeedback(null);setSaveError('');setFinished(false);setLearnSkipped(false);setPhase(next);revealNextStage(journeyStage(next,0));}
 function cancelAutoOpen(){if(transitionTimer.current!==undefined){window.clearTimeout(transitionTimer.current);transitionTimer.current=undefined;}setAutoStage(null);}
 function revealNextStage(next:number){setAutoStage(next);setMapVisible(true);}
 function back(){if(lock.current)return;cancelAutoOpen();stopStudy();stopSpeech();if(replay){replay.exit();return;}setMapVisible(true);}
 function newJourney(){cancelAutoOpen();stopStudy();stopSpeech();pendingReview.current=undefined;persistLesson(null);setSessionId('');setQueue([]);setCustom(null);setFinished(false);setLearnSkipped(false);setLastFeedback(null);setPhase('plan');setMapVisible(true);setSaveError('');}
 function finishJourney(){if(replay){back();return;}cancelAutoOpen();stopSpeech();setFinished(true);setMapVisible(true);}
 function beginRecall(skipped=false){if(replay){back();return;}stopStudy();stopSpeech();setLearnSkipped(skipped);setIndex(0);setAnswer('');setRevealed(false);setPhase('recall');revealNextStage(2);}
 function nextStudy(){if(!nextAllowed)return;stopStudy();stopSpeech();setStudyStep('word');setAudioReady('waiting');if(index+1>=queue.length)beginRecall();else{setIndex(index+1);playStudy(queue[index+1]);}}
 function previousStudy(){if(index===0)return;stopStudy();stopSpeech();setStudyStep('word');setAudioReady('waiting');setIndex(index-1);playStudy(queue[index-1]);}
 async function submit(known:boolean){
  if(!item||!revealed||lock.current||disabled)return;
  lock.current=true;setSaving(true);setSaveError('');
  const review=rate(item,known?'Good':'Again');
  pendingReview.current={known,review};
  if(checkpoint)persistLesson({...checkpoint,pending:pendingReview.current});
  try{
   if(!replay&&!await saveReview(item,review)){pendingReview.current=undefined;if(mounted.current){persistLesson(checkpoint);setSaveError('Could not save your review. Please try again.');}return;}
   if(!mounted.current)return;
   pendingReview.current=undefined;
   stopSpeech();setLastFeedback(known?'remembered':'review');if(known)setRemembered(n=>n+1);else setMissed(n=>n+1);
   setAnswer('');setRevealed(false);
   if(index+1>=queue.length){if(replay){stopStudy();stopSpeech();replay.exit();return;}setExerciseIndex(0);setPhase('exercise');revealNextStage(3);}else setIndex(i=>i+1);
  }catch{pendingReview.current=undefined;if(mounted.current){persistLesson(checkpoint);setSaveError('Could not save your review. Please try again.');}}
  finally{lock.current=false;if(mounted.current)setSaving(false);}
 }

 const stages=[{label:'Prepare',Icon:Layers},{label:'Learn',Icon:BookOpen},{label:'Recall',Icon:Brain},{label:'Choice',Icon:ListChecks},{label:'Typing',Icon:Keyboard},{label:'Listen',Icon:Headphones},{label:'Blank',Icon:TextCursorInput},{label:'Finish',Icon:Trophy}] as const;
 const stage=journeyStage(phase,exerciseIndex);
 function openStage(i:number){if(lock.current)return;
  if(checkpoint&&canReplayJourneyStage(i,stage,finished)){cancelAutoOpen();stopStudy();stopSpeech();setReplayStage(i);return;}
  if(!canOpenJourneyStage(i,stage,finished))return;cancelAutoOpen();setMapVisible(false);if(phase==='study'&&item&&studyStep!=='complete'){if(studyStep==='word')playStudy(item);else if(currentExample?.en)playStudy(item,'sentence',currentExample);}}
 useEffect(()=>{
  if(!shouldAutoOpenJourney(autoStage,stage,mapVisible,finished))return;
  const target=stage;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.current?.querySelector('[aria-current="step"]')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:reduced?'instant':'smooth'});
  const timer=window.setTimeout(()=>{transitionTimer.current=undefined;openStage(target);},2000);
  transitionTimer.current=timer;
  return()=>{window.clearTimeout(timer);if(transitionTimer.current===timer)transitionTimer.current=undefined;};
 },[autoStage,stage,mapVisible,finished,sessionId]);
 const exerciseNames=['Multiple choice','English recall','Listening & dictation','Fill in the blank'];
 function completeExercise(right:number,total:number){if(replay){back();return;}stopSpeech();setExerciseScores(scores=>[...scores,{right,total}]);if(exerciseIndex+1>=guidedModes.length)setPhase('result');else setExerciseIndex(i=>i+1);revealNextStage(stage+1);}
 const exerciseRight=exerciseScores.reduce((n,s)=>n+s.right,0),exerciseTotal=exerciseScores.reduce((n,s)=>n+s.total,0);
 // Keep the original component mounted on its map while the separate
 // practice instance uses fresh local state and no persistent activity.
 if(replayStage!==null&&checkpoint&&!replay)return <MemorizePanel key={'replay-'+replayStage} replay={{stage:replayStage,origin:checkpoint,exit:()=>setReplayStage(null)}} userId={userId} words={queue} readyCount={queue.length} disabled={false} saveReview={async()=>true} onActivity={()=>{}} onAdd={onAdd} onError={onError}/>;
 return <div ref={root} className="wf-memorize wf-memo-map" data-replay={!!replay} data-phase={mapVisible?"roadmap":phase}>
 {mapVisible?<section key="roadmap" className="wf-memo-roadmap" data-finished={finished} data-transitioning={autoStage===stage} aria-label="Learning path">
  <header className="wf-memo-roadmap-head"><div><h2>Learning path</h2><p>{finished?'Session complete':stage===0?'Choose your words to begin':autoStage===stage?'Next stage: '+stages[stage].label:queue.length+' '+(queue.length===1?'word':'words')+' · '+stages[stage].label}</p></div><div className="wf-memo-roadmap-progress"><strong>{readyCount} <span>{readyCount===1?'word':'words'}</span></strong><small>Ready to memorize</small></div></header>
  <div className="wf-memo-roadmap-canvas">
   <svg className="wf-memo-roadmap-line wf-memo-roadmap-desktop" viewBox="0 0 1000 360" preserveAspectRatio="none" aria-hidden="true"><path d="M70 288 C130 288 130 230.4 190 230.4 S250 259.2 310 259.2 S370 169.2 430 169.2 S490 198 550 198 S610 108 670 108 S730 140.4 790 140.4 S850 50.4 910 50.4" pathLength="100"/><path className="wf-memo-roadmap-line-progress" d="M70 288 C130 288 130 230.4 190 230.4 S250 259.2 310 259.2 S370 169.2 430 169.2 S490 198 550 198 S610 108 670 108 S730 140.4 790 140.4 S850 50.4 910 50.4" pathLength="100" strokeDasharray={(finished?100:stage/7*100)+' 100'}/>{!finished&&<g className="wf-memo-roadmap-light" aria-hidden="true">{[0,1,2,3,4].map(layer=><path key={layer} className={'wf-memo-roadmap-line-flow wf-flow-'+layer} d="M70 288 C130 288 130 230.4 190 230.4 S250 259.2 310 259.2 S370 169.2 430 169.2 S490 198 550 198 S610 108 670 108 S730 140.4 790 140.4 S850 50.4 910 50.4" pathLength="100"/>)}</g>}</svg>
   <svg className="wf-memo-roadmap-line wf-memo-roadmap-mobile" viewBox="0 0 320 600" preserveAspectRatio="none" aria-hidden="true"><path d="M83.2 528 C83.2 495 217.6 495 217.6 462 S102.4 429 102.4 396 S230.4 363 230.4 330 S89.6 297 89.6 264 S211.2 231 211.2 198 S112 165 112 132 S230.4 99 230.4 66" pathLength="100"/><path className="wf-memo-roadmap-line-progress" d="M83.2 528 C83.2 495 217.6 495 217.6 462 S102.4 429 102.4 396 S230.4 363 230.4 330 S89.6 297 89.6 264 S211.2 231 211.2 198 S112 165 112 132 S230.4 99 230.4 66" pathLength="100" strokeDasharray={(finished?100:stage/7*100)+' 100'}/>{!finished&&<g className="wf-memo-roadmap-light" aria-hidden="true">{[0,1,2,3,4].map(layer=><path key={layer} className={'wf-memo-roadmap-line-flow wf-flow-'+layer} d="M83.2 528 C83.2 495 217.6 495 217.6 462 S102.4 429 102.4 396 S230.4 363 230.4 330 S89.6 297 89.6 264 S211.2 231 211.2 198 S112 165 112 132 S230.4 99 230.4 66" pathLength="100"/>)}</g>}</svg>
   <ol className="wf-memo-roadmap-nodes" aria-label="Lesson stages">{stages.map(({label,Icon},i)=>{const status=journeyStatus(i,stage,finished,learnSkipped,exerciseScores);return <li key={label} data-status={status} data-just-finished={autoStage===stage&&i===stage-1}><button type="button" disabled={!canOpenJourneyStage(i,stage,finished)&&!canReplayJourneyStage(i,stage,finished)} aria-current={status==='current'?'step':undefined} aria-label={label+', '+status+(canReplayJourneyStage(i,stage,finished)?', practice again':'')} title={canReplayJourneyStage(i,stage,finished)?'Practice again':undefined} onClick={()=>openStage(i)}><span className="wf-memo-roadmap-disc"><Icon size={25} strokeWidth={1.8}/>{status==='complete'?<span className="wf-memo-roadmap-state"><Check size={12}/></span>:status==='locked'?<span className="wf-memo-roadmap-state"><Lock size={11}/></span>:null}</span><span className="wf-memo-roadmap-name">{label}</span>{status==='current'&&<small>{stage===0?'Start':autoStage===stage?'Opening…':'Continue'}</small>}{status==='skipped'&&<small>Skipped</small>}</button></li>;})}</ol>
  </div>
  <footer className="wf-memo-roadmap-footer">{finished?<button type="button" className="wf-memo-primary" onClick={newJourney}>New session<ArrowRight size={18}/></button>:<><span><span className="wf-memo-roadmap-legend current"/> Current</span><span><span className="wf-memo-roadmap-legend complete"/> Complete</span><span><span className="wf-memo-roadmap-legend locked"/> Locked</span><span className="wf-memo-roadmap-stage-count" role="status">{stage} / 8 stages</span></>}</footer>
 </section>:phase==='plan'?<section key="prepare" className="wf-memo-session wf-memo-stage-frame wf-memo-prepare" aria-label="Prepare vocabulary">
  <div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Learning path{replay&&<small className="wf-memo-replay-label">Practice only</small>}</button><span>Prepare</span></div>
  <header className="wf-memo-list-head"><div><h3>Memorize list</h3><p aria-live="polite">{chosen.length} / {SESSION_WORD_LIMIT} selected · {pool.length} words</p></div><button type="button" className="wf-memo-text-button wf-memo-select-all" disabled={!pool.length} onClick={()=>setCustom(chosen.length===selectionLimit?new Set():prepareSelection(pool))}>{chosen.length===selectionLimit&&pool.length?'Clear selection':'Select all'}</button></header>
  {pool.length?<div className="wf-memo-stage-body wf-memo-prepare-scroll" tabIndex={0} role="region" aria-label="Saved vocabulary"><ul className="wf-memo-list wf-memo-prepare-grid">{pool.map(word=><li key={rowKey(word)} data-selected={selection.has(word)}><label className="wf-memo-item"><input type="checkbox" checked={selection.has(word)} disabled={!selection.has(word)&&chosen.length>=SESSION_WORD_LIMIT} onChange={()=>toggle(word)}/><span className="wf-memo-item-copy"><strong lang="en" dir="auto">{word.en}</strong><span lang="fa-AF" dir="rtl">{word.fa}</span></span></label></li>)}</ul></div>:<div className="wf-memo-stage-body wf-memo-prepare-empty"><p className="wf-memo-empty">Your saved words will appear here.</p><button type="button" className="wf-memo-text-button" onClick={onAdd}>Go to Translate<ArrowRight size={16}/></button></div>}
  <footer className="wf-memo-prepare-footer"><span>{pool.length>SESSION_WORD_LIMIT&&chosen.length===SESSION_WORD_LIMIT?'15-word limit reached':''}</span><button type="button" className="wf-memo-primary" disabled={!chosen.length||disabled} onClick={()=>start('study')}>{replay?'Done':'Next'}<ArrowRight size={18}/></button></footer>
 </section>:phase==='study'&&item?<section key="learn" className="wf-memo-session wf-memo-learn-session wf-memo-stage-frame">
  <div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Learning path{replay&&<small className="wf-memo-replay-label">Practice only</small>}</button><span>Word {index+1} of {queue.length}</span></div>
  <div className="wf-memo-progress" role="progressbar" aria-label="Study progress" aria-valuenow={index+1} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:(index+1)/queue.length*100+'%'}}/></div>
  <div className="wf-memo-learn-content">
   <div className="wf-memo-instruction"><h2>{studyStep==='complete'?'Nice work!':studyStep==='sentence'?'Listen and repeat the sentence':'Listen and repeat the word'}</h2><p>{studyStep==='complete'?'Ready for the next word.':lessonAudio!=='idle'?'Listen carefully.':mic.phase==='listening'?'Speak clearly now.':mic.phase==='retry'?(mic.transcript?'Try again — check the words below.':'No words heard. Tap Speak and wait for Listening.'):mic.phase==='unavailable'||!mic.supported?'Voice recognition is unavailable. Retry or skip this stage.':audioReady==='retry'?'Tap the speaker to listen again.':'Tap the microphone to repeat.'}</p></div>
   <div key={'learn-'+index} className="wf-memo-card wf-memo-animated-card wf-memo-learn-card">
    <div className="wf-memo-learn-word" data-verified={studyStep!=='word'}><strong lang="en" dir="auto" data-spoken={studyStep!=='word'||matchedWordIndices(item.en,mic.transcript).length>0}>{item.en}{studyStep!=='word'&&<Check className="wf-memo-verified" size={18} aria-label="Word verified"/>}</strong><button type="button" className="wf-action wf-memo-learn-audio" data-phase={lessonAudio} data-retry={audioReady==='retry'} disabled={studyStep==='complete'||!spokenTarget} aria-busy={lessonAudio==='loading'} aria-label={lessonAudio==='idle'?(audioReady==='retry'?'Retry audio':'Replay audio'):'Stop audio'} title={lessonAudio==='idle'?(audioReady==='retry'?'Retry audio':'Replay audio'):'Stop audio'} onClick={()=>{if(studyStep==='complete')return;if(lessonAudio!=='idle'){stopStudy();setAudioReady('retry');}else playStudy(item,studyStep,currentExample);}}><Volume2 size={25}/>{lessonAudio==='loading'&&<span className="wf-memo-audio-dots" aria-hidden="true"><i/><i/><i/></span>}</button><p lang="fa-AF" dir="rtl">{item.fa}</p></div>
    <div className="wf-memo-learn-sentence" data-active={studyStep==='sentence'}><LearnExample word={item} example={currentExample} loading={currentExampleLoading} active={studyStep==='sentence'} verified={studyStep==='complete'} heard={studyStep==='word'?'':mic.transcript}/></div>
   </div>
   <div className="wf-memo-repeat-controls" aria-live="polite">
    {studyStep==='complete'?<span className="wf-memo-speech-success"><Check size={23}/> Well done!</span>:spokenTarget&&mic.supported?<button type="button" className="wf-memo-repeat" data-phase={mic.phase} disabled={lessonAudio!=='idle'||audioReady==='waiting'} onClick={listenForRepeat}><Mic size={23}/><span>{mic.phase==='starting'?'Starting…':mic.phase==='listening'?'Listening…':mic.phase==='retry'||mic.phase==='unavailable'?'Try again':'Speak'}</span></button>:null}
    {mic.transcript&&studyStep!=='complete'&&<span className="wf-memo-heard">Heard: {mic.transcript}</span>}
   </div>
  </div>
  <div className="wf-memo-session-actions wf-memo-learn-actions">{index>0&&<button type="button" className="wf-memo-text-button wf-memo-previous" onClick={previousStudy}><ArrowLeft size={16}/>Previous</button>}<div className="wf-memo-learn-next"><button type="button" className="wf-memo-text-button" onClick={()=>beginRecall(true)}>Skip</button><button type="button" className="wf-memo-primary" disabled={!nextAllowed} onClick={nextStudy}>Next<ArrowRight size={18}/></button></div></div>
 </section>
 :phase==='recall'&&item?<section key="recall" className="wf-memo-session wf-memo-recall-session wf-memo-stage-frame"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" disabled={saving} onClick={back}><ArrowLeft size={17}/>Learning path{replay&&<small className="wf-memo-replay-label">Practice only</small>}</button><span className="wf-memo-recall-status">{lastFeedback&&<span key={index} className="wf-memo-feedback-chip" data-known={lastFeedback==='remembered'} role="status">{lastFeedback==='remembered'?<Sparkles size={14}/>:<RefreshCw size={14}/>} {lastFeedback==='remembered'?'Nice work!':'Keep going!'}</span>}<span>{index} / {queue.length}</span></span></div><div className="wf-memo-progress" role="progressbar" aria-label="Recall progress" aria-valuenow={index} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:index/queue.length*100+'%'}}/></div><div className="wf-memo-stage-body wf-memo-recall-body"><div className="wf-memo-instruction"><h2>{reverse?'Recall the English':'Recall the meaning'}</h2></div><div key={'recall-'+index+'-'+reverse} className="wf-memo-card wf-memo-animated-card" data-revealed={revealed}><strong dir="auto">{prompt}</strong>{revealed&&<div className="wf-memo-reveal"><div className="wf-memo-card-rule"/><p dir="auto">{expected}</p></div>}{(!reverse||revealed)&&<PronounceButton text={item.en} onError={onError} label={'Pronounce '+item.en} showLabel/>}</div>
 {!revealed?<form className="wf-memo-answer" onSubmit={e=>{e.preventDefault();setRevealed(true);}}><label htmlFor="wf-memo-answer">Your answer</label><input id="wf-memo-answer" dir="auto" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type what you remember…" autoComplete="off"/><div className="wf-memo-map-actions"><button type="submit" className="wf-memo-primary"><Eye size={18}/>Reveal answer</button><button type="button" className="wf-memo-retry wf-memo-options-toggle" title="Switch language" aria-label="Switch language" onClick={()=>{stopSpeech();setReverse(v=>!v);setAnswer('');}}><RefreshCw size={18}/></button></div></form>:<div className="wf-memo-feedback wf-memo-reveal-feedback" aria-live="polite" data-match={matches}><p>{answer.trim()?matches?'Exact match!':'Compare your answer with the saved meaning.':'How well did you remember it?'}</p>{saveError&&<p role="alert" className="wf-memo-error">{saveError}</p>}<div className="wf-memo-rating"><button type="button" className="wf-memo-retry" disabled={disabled||saving} onClick={()=>void submit(false)}><RefreshCw size={18}/>Still learning</button><button type="button" className="wf-memo-primary" disabled={disabled||saving} onClick={()=>void submit(true)}><Check size={18}/>Got it</button></div></div>}</div>
 </section>:phase==='result'?<section key="finish" className="wf-memo-session wf-memo-result wf-memo-stage-frame"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Learning path{replay&&<small className="wf-memo-replay-label">Practice only</small>}</button><span>Finish</span></div><div className="wf-memo-stage-body wf-memo-result-body"><div className="wf-memo-result-icon wf-memo-celebration"><Trophy size={44} strokeWidth={1.6}/><span aria-hidden="true" className="wf-memo-sparkles">{Array.from({length:8},(_,i)=><i key={i}/>)}</span></div><h2>Session complete!</h2><p>You reviewed {remembered+missed} items · {exerciseRight}/{exerciseTotal} exercise answers correct.</p><div className="wf-memo-result-stats"><div><strong>{remembered}</strong><span>Remembered</span></div><div><strong>{missed}</strong><span>To revisit</span></div></div><div className="wf-memo-progress wf-memo-result-progress" role="progressbar" aria-label="Items remembered in this session" aria-valuenow={remembered} aria-valuemin={0} aria-valuemax={remembered+missed}><span style={{width:remembered/Math.max(1,remembered+missed)*100+'%'}}/></div></div><button type="button" className="wf-memo-primary" onClick={finishJourney}>Done<ArrowRight size={18}/></button></section>:phase==='exercise'?<section key={'stage-'+exerciseIndex} className="wf-memo-extra wf-guided-stage wf-memo-stage-frame"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Learning path{replay&&<small className="wf-memo-replay-label">Practice only</small>}</button><span>Exercise {exerciseIndex+1} of 4</span></div><h2>{exerciseNames[exerciseIndex]}</h2><div className="wf-memo-stage-body wf-memo-guided-body"><Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading exercise"><div className="wf-placeholder-row"><span/><span/></div></div>}><PracticePanel key={sessionId+'-'+exerciseIndex} checkpoint={replay?undefined:{userId,id:sessionId,stage:exerciseIndex}} words={queue} choicePool={words} guidedMode={guidedModes[exerciseIndex]} onComplete={completeExercise} onActivity={onActivity}/></Suspense></div></section>:null}
 </div>;
}
