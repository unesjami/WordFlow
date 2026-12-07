import {lazy,Suspense,useMemo,useRef,useState,useEffect,useSyncExternalStore} from 'react';
import {ArrowRight,ArrowLeft,Check,Eye,Trophy,RefreshCw,BookOpen,Brain,Layers,Sparkles,ListChecks,Keyboard,Headphones,TextCursorInput,Volume2,LoaderCircle,Square} from 'lucide-react';
import type {Word,Review} from '../../domain';
import {normalizeAnswer,rate,guidedModes} from './model';
import {readyItems,practicePool,recommendedSelection,selectedItems} from './session';
import {PronounceButton} from './PronounceButton';
import {stopSpeech,speakLesson,getSpeechState,subscribeSpeech,stopSpeechForOwner} from '../../services/speech';
import {localLessonExample,fetchLessonExample} from './lessonExample';
import './memorize-journey.css';
const lessonAudioOwner='wf-memo-lesson';
function LearnExample({word,onError}:{word:Word;onError:(message:string)=>void}){
 const local=localLessonExample(word);
 const [example,setExample]=useState<string|undefined>(local),[loading,setLoading]=useState(!local);
 useEffect(()=>{if(local)return;const controller=new AbortController();const timeout=setTimeout(()=>{controller.abort();setLoading(false);},5000);void fetchLessonExample(word,controller.signal).then(value=>{if(!controller.signal.aborted){setExample(value);setLoading(false);}}).finally(()=>clearTimeout(timeout));return()=>{clearTimeout(timeout);controller.abort();};},[word,local]);
 return <div className="wf-memo-learn-example"><div><small>Example</small>{example?<p lang="en">{example}</p>:<p className="wf-memo-example-empty">{loading?'Finding an example…':'No usage example available.'}</p>}</div>{example&&<PronounceButton text={example} label="Listen to example" onError={onError}/>}</div>;
}
const PracticePanel=lazy(()=>import('./PracticePanel').then(m=>({default:m.PracticePanel})));
type Phase='plan'|'study'|'recall'|'result'|'exercise';
type Props={words:Word[];readyCount:number;disabled:boolean;saveReview:(word:Word,review:Review)=>Promise<boolean>;onActivity:(correct:boolean)=>void;onAdd:()=>void;onError:(message:string)=>void};
export function MemorizePanel({words,readyCount,disabled,saveReview,onActivity,onAdd,onError}:Props){
 const ready=useMemo(()=>readyItems(words),[words,readyCount]);
 const [custom,setCustom]=useState<Set<Word>|null>(null);
 const [showAll,setShowAll]=useState(true);
 const [exerciseIndex,setExerciseIndex]=useState(0);
 const [exerciseScores,setExerciseScores]=useState<{right:number;total:number}[]>([]);
 const pool=useMemo(()=>practicePool(words,ready,showAll),[words,ready,showAll]);
 const recommended=useMemo(()=>recommendedSelection(pool,ready),[pool,ready]);
 const selection=custom??recommended;
 const chosen=useMemo(()=>selectedItems(pool,selection),[pool,selection]);
 const reviewed=words.filter(word=>(word.review?.count??0)>0).length;
 const [phase,setPhase]=useState<Phase>('plan');
 const [queue,setQueue]=useState<Word[]>([]);
 const [index,setIndex]=useState(0);
 const [answer,setAnswer]=useState('');
 const [revealed,setRevealed]=useState(false);
 const [reverse,setReverse]=useState(false);
 const [remembered,setRemembered]=useState(0);
 const [missed,setMissed]=useState(0);
 const [saving,setSaving]=useState(false);
 const [lastFeedback,setLastFeedback]=useState<'remembered'|'review'|null>(null);
 const [saveError,setSaveError]=useState('');
 const [lessonAudioError,setLessonAudioError]=useState('');
 const speech=useSyncExternalStore(subscribeSpeech,getSpeechState);
 const lessonAudio=speech.owner===lessonAudioOwner?speech.phase:'idle';
 function playStudy(word:Word){setLessonAudioError('');speakLesson(word.en,word.fa,message=>setLessonAudioError(previous=>previous?previous+' '+message:message),lessonAudioOwner);}
 useEffect(()=>()=>stopSpeechForOwner(lessonAudioOwner),[]);
 const lock=useRef(false),mounted=useRef(true),root=useRef<HTMLDivElement>(null);
 const rowKeys=useRef(new WeakMap<Word,string>()),rowSequence=useRef(0);
 function rowKey(word:Word){let key=rowKeys.current.get(word);if(!key){key='memo-'+(++rowSequence.current);rowKeys.current.set(word,key);}return key;}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{root.current?.closest('.wf-page')?.scrollTo({top:0});},[phase]);
 const item=queue[index];
 const expected=item?(reverse?item.en:item.fa):'';
 const prompt=item?(reverse?item.fa:item.en):'';
 const matches=answer.trim()!==''&&normalizeAnswer(answer)===normalizeAnswer(expected);
 function toggle(word:Word){setCustom(previous=>{const next=new Set(previous??recommended);if(next.has(word))next.delete(word);else next.add(word);return next;});}
 function start(next:'study'|'recall'){if(!chosen.length||disabled)return;stopSpeech();setQueue(chosen);setIndex(0);setAnswer('');setRevealed(false);setRemembered(0);setMissed(0);setExerciseIndex(0);setExerciseScores([]);setLastFeedback(null);setSaveError('');setPhase(next);if(next==='study')playStudy(chosen[0]);}
 function back(){if(lock.current)return;stopSpeech();setCustom(null);setLastFeedback(null);setPhase('plan');setSaveError('');}
 function beginRecall(){stopSpeech();setIndex(0);setAnswer('');setRevealed(false);setPhase('recall');}
 function nextStudy(){stopSpeech();if(index+1>=queue.length)beginRecall();else{setIndex(index+1);playStudy(queue[index+1]);}}
 function previousStudy(){if(index===0)return;stopSpeech();setIndex(index-1);playStudy(queue[index-1]);}
 async function submit(known:boolean){
  if(!item||!revealed||lock.current||disabled)return;
  lock.current=true;setSaving(true);setSaveError('');
  try{
   if(!await saveReview(item,rate(item,known?'Good':'Again'))){if(mounted.current)setSaveError('Could not save your review. Please try again.');return;}
   if(!mounted.current)return;
   stopSpeech();setLastFeedback(known?'remembered':'review');if(known)setRemembered(n=>n+1);else setMissed(n=>n+1);
   setAnswer('');setRevealed(false);
   if(index+1>=queue.length){setExerciseIndex(0);setPhase('exercise');}else setIndex(i=>i+1);
  }catch{if(mounted.current)setSaveError('Could not save your review. Please try again.');}
  finally{lock.current=false;if(mounted.current)setSaving(false);}
 }

 const stages=[{label:'Prepare',Icon:Layers},{label:'Learn',Icon:BookOpen},{label:'Recall',Icon:Brain},{label:'Choice',Icon:ListChecks},{label:'Typing',Icon:Keyboard},{label:'Listen',Icon:Headphones},{label:'Blank',Icon:TextCursorInput},{label:'Finish',Icon:Trophy}] as const;
 const stage=phase==='study'?1:phase==='recall'?2:phase==='exercise'?3+exerciseIndex:phase==='result'?7:0;
 const exerciseNames=['Multiple choice','English recall','Listening & dictation','Fill in the blank'];
 function completeExercise(right:number,total:number){stopSpeech();setExerciseScores(scores=>[...scores,{right,total}]);if(exerciseIndex+1>=guidedModes.length)setPhase('result');else setExerciseIndex(i=>i+1);}
 const exerciseRight=exerciseScores.reduce((n,s)=>n+s.right,0),exerciseTotal=exerciseScores.reduce((n,s)=>n+s.total,0);
 return <div ref={root} className="wf-memorize wf-memo-map" data-phase={phase}>
 {phase!=='plan'&&<ol className="wf-memo-route wf-memo-full-route" aria-label="Learning journey">
 {stages.map(({label,Icon},i)=><li key={label} data-active={i===stage} data-complete={i<stage} data-skipped={i>=3&&i<=6&&exerciseScores[i-3]?.total===0} aria-current={i===stage?'step':undefined}><span key={i<stage?'done':i===stage?'active':'pending'} className="wf-memo-node">{i<stage?<Check size={19}/>:<Icon size={19}/>}</span><span>{label}</span></li>)}
 </ol>}
 {phase==='plan'?<>
 <section className="wf-memo-landing" aria-label="Practice overview">
  <div className="wf-memo-landing-top">
   <div className="wf-memo-ready"><span className="wf-memo-ready-icon"><Layers size={22}/></span><div><strong>{readyCount} <span className="wf-memo-ready-unit">{readyCount===1?'word':'words'}</span></strong><span>Ready to practice</span></div></div>
   <div className="wf-memo-reviewed"><div><strong>{reviewed}<span> / {words.length}</span></strong><small>Reviewed</small></div><div className="wf-memo-overview-ring" role="progressbar" aria-label="Words reviewed" aria-valuenow={reviewed} aria-valuemin={0} aria-valuemax={Math.max(1,words.length)}><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" className="wf-memo-orbit-track"/><circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={(words.length?reviewed/words.length*100:0)+' 100'} className="wf-memo-orbit-value"/></svg><Check size={16}/></div></div>
  </div>
  {words.length>0?<div className="wf-memo-landing-bottom"><div className="wf-memo-mini-path" aria-label="Learn, practice, finish"><span><BookOpen size={15}/> Learn</span><ArrowRight size={13}/><span><Brain size={15}/> Practice</span><ArrowRight size={13}/><span><Trophy size={15}/> Finish</span></div><button type="button" className="wf-memo-primary wf-memo-start" disabled={!chosen.length||disabled} onClick={()=>start('study')}>Start Memorize {chosen.length} {chosen.length===1?'word':'words'}<ArrowRight size={18}/></button></div>:<button type="button" className="wf-memo-primary wf-memo-start" onClick={onAdd}>Go to Translate<ArrowRight size={18}/></button>}
 </section>
 {words.length>0&&<section className="wf-memo-plan wf-memo-map-plan wf-memo-collection">
  <header className="wf-memo-list-head"><div><h3>Memorize list</h3><p aria-live="polite">{chosen.length} selected · {pool.length} words</p></div><div className="wf-memo-list-tools"><div className="wf-memo-filter"><button type="button" aria-pressed={showAll} onClick={()=>{setShowAll(true);setCustom(null);}}>All saved</button><button type="button" aria-pressed={!showAll} onClick={()=>{setShowAll(false);setCustom(null);}}>Due now</button></div><button type="button" className="wf-memo-text-button wf-memo-select-all" disabled={!pool.length} onClick={()=>setCustom(chosen.length===pool.length?new Set():new Set(pool))}>{chosen.length===pool.length&&pool.length?'Clear selection':'Select all'}</button></div></header>
  {pool.length?<div className="wf-memo-collection-scroll" tabIndex={0} role="region" aria-label="Saved vocabulary"><ul className="wf-memo-list wf-memo-word-grid">{pool.map(word=><li key={rowKey(word)} data-selected={selection.has(word)}><label className="wf-memo-item"><input type="checkbox" checked={selection.has(word)} onChange={()=>toggle(word)}/><span className="wf-memo-item-copy"><strong dir="auto" title={word.en}>{word.en}</strong><span lang="fa-AF" dir="auto" title={word.fa}>{word.fa}</span></span></label><PronounceButton text={word.en} onError={onError} label={'Pronounce '+word.en}/></li>)}</ul></div>:<p className="wf-memo-empty">No items due. Select All saved to practice again.</p>}
 </section>}
 </>:phase==='study'&&item?<section className="wf-memo-session wf-memo-learn-session">
  <div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back</button><span>Word {index+1} of {queue.length}</span></div>
  <div className="wf-memo-progress" role="progressbar" aria-label="Study progress" aria-valuenow={index+1} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:(index+1)/queue.length*100+'%'}}/></div>
  <div className="wf-memo-learn-content">
   <div className="wf-memo-instruction"><h2>Listen and repeat</h2><p>Say the word aloud, then read the example.</p></div>
   <div key={'learn-'+index} className="wf-memo-card wf-memo-animated-card wf-memo-learn-card">
    <div className="wf-memo-learn-word"><strong lang="en" dir="auto">{item.en}</strong><p lang="fa-AF" dir="rtl">{item.fa}</p></div>
    <button type="button" className="wf-action wf-memo-learn-audio" data-phase={lessonAudio} aria-label={lessonAudio==='idle'?'Replay English and Dari':'Stop lesson audio'} title={lessonAudio==='idle'?'Replay pronunciation':'Stop audio'} onClick={()=>{if(lessonAudio!=='idle')stopSpeechForOwner(lessonAudioOwner);else playStudy(item);}}>{lessonAudio==='loading'?<LoaderCircle size={20} className="wf-pronounce-spinner"/>:lessonAudio==='playing'?<Square size={16}/>:<Volume2 size={20}/>}</button>
    <LearnExample word={item} onError={onError}/>
   </div>
   {lessonAudioError&&<p className="wf-memo-lesson-audio-note" role="status">{lessonAudioError} Use the speaker to retry.</p>}
  </div>
  <div className="wf-memo-session-actions wf-memo-learn-actions"><button type="button" className="wf-memo-text-button" disabled={index===0} onClick={previousStudy}><ArrowLeft size={16}/>Previous</button><button type="button" className="wf-memo-text-button" onClick={beginRecall}>Skip to recall</button><button type="button" className="wf-memo-primary" onClick={nextStudy}>{index+1===queue.length?'Start recall':'Next item'}<ArrowRight size={18}/></button></div>
 </section>
 :phase==='recall'&&item?<section className="wf-memo-session"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" disabled={saving} onClick={back}><ArrowLeft size={17}/>Back</button><span className="wf-memo-recall-status">{lastFeedback&&<span key={index} className="wf-memo-feedback-chip" data-known={lastFeedback==='remembered'} role="status">{lastFeedback==='remembered'?<Sparkles size={14}/>:<RefreshCw size={14}/>} {lastFeedback==='remembered'?'Nice work!':'Keep going!'}</span>}<span>{index} / {queue.length}</span></span></div><div className="wf-memo-progress" role="progressbar" aria-label="Recall progress" aria-valuenow={index} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:index/queue.length*100+'%'}}/></div><div className="wf-memo-instruction"><h2>{reverse?'Recall the English':'Recall the meaning'}</h2></div><div key={'recall-'+index+'-'+reverse} className="wf-memo-card wf-memo-animated-card" data-revealed={revealed}><strong dir="auto">{prompt}</strong>{revealed&&<div className="wf-memo-reveal"><div className="wf-memo-card-rule"/><p dir="auto">{expected}</p></div>}{(!reverse||revealed)&&<PronounceButton text={item.en} onError={onError} label={'Pronounce '+item.en} showLabel/>}</div>
 {!revealed?<form className="wf-memo-answer" onSubmit={e=>{e.preventDefault();setRevealed(true);}}><label htmlFor="wf-memo-answer">Your answer</label><input id="wf-memo-answer" dir="auto" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type what you remember…" autoComplete="off"/><div className="wf-memo-map-actions"><button type="submit" className="wf-memo-primary"><Eye size={18}/>Reveal answer</button><button type="button" className="wf-memo-retry wf-memo-options-toggle" title="Switch language" aria-label="Switch language" onClick={()=>{stopSpeech();setReverse(v=>!v);setAnswer('');}}><RefreshCw size={18}/></button></div></form>:<div className="wf-memo-feedback wf-memo-reveal-feedback" aria-live="polite" data-match={matches}><p>{answer.trim()?matches?'Exact match!':'Compare your answer with the saved meaning.':'How well did you remember it?'}</p>{saveError&&<p role="alert" className="wf-memo-error">{saveError}</p>}<div className="wf-memo-rating"><button type="button" className="wf-memo-retry" disabled={disabled||saving} onClick={()=>void submit(false)}><RefreshCw size={18}/>Still learning</button><button type="button" className="wf-memo-primary" disabled={disabled||saving} onClick={()=>void submit(true)}><Check size={18}/>Got it</button></div></div>}
 </section>:phase==='result'?<section className="wf-memo-session wf-memo-result"><div className="wf-memo-result-icon wf-memo-celebration"><Trophy size={44} strokeWidth={1.6}/><span aria-hidden="true" className="wf-memo-sparkles">{Array.from({length:8},(_,i)=><i key={i}/>)}</span></div><h2>Session complete!</h2><p>You reviewed {remembered+missed} items · {exerciseRight}/{exerciseTotal} exercise answers correct.</p><div className="wf-memo-result-stats"><div><strong>{remembered}</strong><span>Remembered</span></div><div><strong>{missed}</strong><span>To revisit</span></div></div><div className="wf-memo-progress wf-memo-result-progress" role="progressbar" aria-label="Items remembered in this session" aria-valuenow={remembered} aria-valuemin={0} aria-valuemax={remembered+missed}><span style={{width:remembered/Math.max(1,remembered+missed)*100+'%'}}/></div><button type="button" className="wf-memo-primary" onClick={back}>Done<ArrowRight size={18}/></button></section>:phase==='exercise'?<section className="wf-memo-extra wf-guided-stage"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back</button><span>Exercise {exerciseIndex+1} of 4</span></div><h2>{exerciseNames[exerciseIndex]}</h2><Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading exercise"><div className="wf-placeholder-row"><span/><span/></div></div>}><PracticePanel key={guidedModes[exerciseIndex]} words={queue} choicePool={words} guidedMode={guidedModes[exerciseIndex]} onComplete={completeExercise} onActivity={onActivity}/></Suspense></section>:null}
 </div>;
}
