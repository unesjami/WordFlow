import {lazy,Suspense,useMemo,useRef,useState,useEffect} from 'react';
import {ArrowRight,ArrowLeft,Check,ChevronLeft,ChevronRight,Eye,Trophy,RefreshCw,BookOpen,Brain,Layers,Sparkles,ListChecks,Keyboard,Headphones,TextCursorInput} from 'lucide-react';
import type {Word,Review} from '../../domain';
import {normalizeAnswer,rate,guidedModes} from './model';
import {readyItems,defaultSelection,selectedItems,pageSlice} from './session';
import {PronounceButton} from './PronounceButton';
import {stopSpeech} from '../../services/speech';
import './memorize-journey.css';
const PracticePanel=lazy(()=>import('./PracticePanel').then(m=>({default:m.PracticePanel})));
type Phase='plan'|'study'|'recall'|'result'|'exercise';
type Props={words:Word[];readyCount:number;disabled:boolean;saveReview:(word:Word,review:Review)=>Promise<boolean>;onActivity:(correct:boolean)=>void;onAdd:()=>void;onError:(message:string)=>void};
export function MemorizePanel({words,readyCount,disabled,saveReview,onActivity,onAdd,onError}:Props){
 const ready=useMemo(()=>readyItems(words),[words,readyCount]);
 const [custom,setCustom]=useState<Set<Word>|null>(null);
 const [showAll,setShowAll]=useState(false);
 const [page,setPage]=useState(0);
 const [pageSize,setPageSize]=useState(3);
 const [exerciseIndex,setExerciseIndex]=useState(0);
 const [exerciseScores,setExerciseScores]=useState<{right:number;total:number}[]>([]);
 const pool=showAll?words:ready;
 const selection=useMemo(()=>custom??defaultSelection(pool),[custom,pool]);
 const chosen=useMemo(()=>selectedItems(pool,selection),[pool,selection]);
 const visible=pageSlice(pool,page,pageSize);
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
 const lock=useRef(false),mounted=useRef(true),root=useRef<HTMLDivElement>(null);
 const rowKeys=useRef(new WeakMap<Word,string>()),rowSequence=useRef(0);
 function rowKey(word:Word){let key=rowKeys.current.get(word);if(!key){key='memo-'+(++rowSequence.current);rowKeys.current.set(word,key);}return key;}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{root.current?.closest('.wf-page')?.scrollTo({top:0});},[phase]);
 useEffect(()=>{const parent=root.current?.closest<HTMLElement>('.wf-page');if(!parent)return;const measure=()=>{const height=parent.clientHeight;setPageSize(height>=780?6:height>=680?5:height>=595?4:height>=510?3:height>=430?2:1);};measure();const observer=new ResizeObserver(measure);observer.observe(parent);return()=>observer.disconnect();},[]);
 const item=queue[index];
 const expected=item?(reverse?item.en:item.fa):'';
 const prompt=item?(reverse?item.fa:item.en):'';
 const matches=answer.trim()!==''&&normalizeAnswer(answer)===normalizeAnswer(expected);
 function toggle(word:Word){setCustom(previous=>{const next=new Set(previous??defaultSelection(pool));if(next.has(word))next.delete(word);else next.add(word);return next;});}
 function start(next:'study'|'recall'){if(!chosen.length||disabled)return;stopSpeech();setQueue(chosen);setIndex(0);setAnswer('');setRevealed(false);setRemembered(0);setMissed(0);setExerciseIndex(0);setExerciseScores([]);setLastFeedback(null);setSaveError('');setPhase(next);}
 function back(){if(lock.current)return;stopSpeech();setCustom(null);setPage(0);setLastFeedback(null);setPhase('plan');setSaveError('');}
 function beginRecall(){stopSpeech();setIndex(0);setAnswer('');setRevealed(false);setPhase('recall');}
 function nextStudy(){stopSpeech();if(index+1>=queue.length)beginRecall();else setIndex(i=>i+1);}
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
 <ol className="wf-memo-route wf-memo-full-route" aria-label="Learning journey">
 {stages.map(({label,Icon},i)=><li key={label} data-active={i===stage} data-complete={i<stage} data-skipped={i>=3&&i<=6&&exerciseScores[i-3]?.total===0} aria-current={i===stage?'step':undefined}><span key={i<stage?'done':i===stage?'active':'pending'} className="wf-memo-node">{i<stage?<Check size={19}/>:<Icon size={19}/>}</span><span>{label}</span></li>)}
 </ol>
 {phase==='plan'?<>
 <section className="wf-memo-hero wf-memo-journey-hero"><div className="wf-memo-hero-content"><h2>{readyCount?readyCount+' ready to practice':words.length?'All caught up!':'Ready to learn?'}</h2><p>{words.length?'Your personal practice collection.':'Tap + beside a translation to add it.'}</p></div>{words.length>0&&<div className="wf-memo-orbit" role="img" aria-label={reviewed+' of '+words.length+' items reviewed'}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" className="wf-memo-orbit-track"/><circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={reviewed/words.length*100+' 100'} className="wf-memo-orbit-value"/></svg><div><strong>{reviewed}/{words.length}</strong><small>Reviewed</small></div></div>}</section>
 {words.length?<section className="wf-memo-plan wf-memo-map-plan">
 <header className="wf-memo-list-head"><div><h3>Practice list</h3><p>{chosen.length} selected</p></div><div className="wf-memo-filter"><button type="button" aria-pressed={!showAll} onClick={()=>{setShowAll(false);setCustom(null);setPage(0);}}>Due now</button><button type="button" aria-pressed={showAll} onClick={()=>{setShowAll(true);setCustom(null);setPage(0);}}>All saved</button></div></header>
 {pool.length?<><ul className="wf-memo-list wf-memo-paged-list">{visible.items.map(word=><li key={rowKey(word)}><label className="wf-memo-item"><input type="checkbox" checked={selection.has(word)} onChange={()=>toggle(word)}/><span className="wf-memo-item-copy"><strong dir="auto" title={word.en}>{word.en}</strong><span lang="fa" dir="auto" title={word.fa}>{word.fa}</span></span></label><PronounceButton text={word.en} onError={onError} label={'Pronounce '+word.en}/></li>)}</ul>
 <div className="wf-memo-pagination"><button type="button" className="wf-memo-text-button" onClick={()=>setCustom(chosen.length===pool.length?new Set():new Set(pool))}>{chosen.length===pool.length?'Clear selection':'Select all'}</button><div className="wf-memo-pager"><button type="button" className="wf-memo-text-button" aria-label="Previous words" disabled={visible.page===0} onClick={()=>{stopSpeech();setPage(visible.page-1);}}><ChevronLeft size={19}/></button><span aria-live="polite">{visible.page+1} / {visible.pages}</span><button type="button" className="wf-memo-text-button" aria-label="Next words" disabled={visible.page+1===visible.pages} onClick={()=>{stopSpeech();setPage(visible.page+1);}}><ChevronRight size={19}/></button></div></div></>:<p className="wf-memo-empty">No items due. Select All saved to practice again.</p>}
 <div className="wf-memo-map-actions"><button type="button" className="wf-memo-primary" disabled={!chosen.length||disabled} onClick={()=>start('study')}>Start practice<ArrowRight size={18}/></button></div></section>:<button type="button" className="wf-memo-primary wf-memo-add" onClick={onAdd}>Go to Translate<ArrowRight size={18}/></button>}
 </>:phase==='study'&&item?<section className="wf-memo-session"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back</button><span>Study {index+1} of {queue.length}</span></div><div className="wf-memo-progress" role="progressbar" aria-label="Study progress" aria-valuenow={index+1} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:(index+1)/queue.length*100+'%'}}/></div><div className="wf-memo-instruction"><h2>Learn this word</h2></div><div key={'learn-'+index} className="wf-memo-card wf-memo-animated-card"><strong dir="auto">{item.en}</strong><PronounceButton key={'learn-audio-'+index} text={item.en} onError={onError} label={'Pronounce '+item.en} showLabel/><div className="wf-memo-card-rule"/><p lang="fa" dir="auto">{item.fa}</p>{item.example&&<small dir="auto">{item.example}</small>}</div><div className="wf-memo-session-actions"><button type="button" className="wf-memo-text-button" disabled={index===0} onClick={()=>{stopSpeech();setIndex(i=>i-1);}}><ArrowLeft size={16}/>Previous</button><button type="button" className="wf-memo-primary" onClick={nextStudy}>{index+1===queue.length?"Let's practice":'Next item'}<ArrowRight size={18}/></button></div><button type="button" className="wf-memo-text-button wf-memo-center" onClick={beginRecall}>Skip to recall</button></section>
 :phase==='recall'&&item?<section className="wf-memo-session"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" disabled={saving} onClick={back}><ArrowLeft size={17}/>Back</button><span className="wf-memo-recall-status">{lastFeedback&&<span key={index} className="wf-memo-feedback-chip" data-known={lastFeedback==='remembered'} role="status">{lastFeedback==='remembered'?<Sparkles size={14}/>:<RefreshCw size={14}/>} {lastFeedback==='remembered'?'Nice work!':'Keep going!'}</span>}<span>{index} / {queue.length}</span></span></div><div className="wf-memo-progress" role="progressbar" aria-label="Recall progress" aria-valuenow={index} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:index/queue.length*100+'%'}}/></div><div className="wf-memo-instruction"><h2>{reverse?'Recall the English':'Recall the meaning'}</h2></div><div key={'recall-'+index+'-'+reverse} className="wf-memo-card wf-memo-animated-card" data-revealed={revealed}><strong dir="auto">{prompt}</strong>{revealed&&<div className="wf-memo-reveal"><div className="wf-memo-card-rule"/><p dir="auto">{expected}</p></div>}{(!reverse||revealed)&&<PronounceButton text={item.en} onError={onError} label={'Pronounce '+item.en} showLabel/>}</div>
 {!revealed?<form className="wf-memo-answer" onSubmit={e=>{e.preventDefault();setRevealed(true);}}><label htmlFor="wf-memo-answer">Your answer</label><input id="wf-memo-answer" dir="auto" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type what you remember…" autoComplete="off"/><div className="wf-memo-map-actions"><button type="submit" className="wf-memo-primary"><Eye size={18}/>Reveal answer</button><button type="button" className="wf-memo-retry wf-memo-options-toggle" title="Switch language" aria-label="Switch language" onClick={()=>{stopSpeech();setReverse(v=>!v);setAnswer('');}}><RefreshCw size={18}/></button></div></form>:<div className="wf-memo-feedback wf-memo-reveal-feedback" aria-live="polite" data-match={matches}><p>{answer.trim()?matches?'Exact match!':'Compare your answer with the saved meaning.':'How well did you remember it?'}</p>{saveError&&<p role="alert" className="wf-memo-error">{saveError}</p>}<div className="wf-memo-rating"><button type="button" className="wf-memo-retry" disabled={disabled||saving} onClick={()=>void submit(false)}><RefreshCw size={18}/>Still learning</button><button type="button" className="wf-memo-primary" disabled={disabled||saving} onClick={()=>void submit(true)}><Check size={18}/>Got it</button></div></div>}
 </section>:phase==='result'?<section className="wf-memo-session wf-memo-result"><div className="wf-memo-result-icon wf-memo-celebration"><Trophy size={44} strokeWidth={1.6}/><span aria-hidden="true" className="wf-memo-sparkles">{Array.from({length:8},(_,i)=><i key={i}/>)}</span></div><h2>Session complete!</h2><p>You reviewed {remembered+missed} items · {exerciseRight}/{exerciseTotal} exercise answers correct.</p><div className="wf-memo-result-stats"><div><strong>{remembered}</strong><span>Remembered</span></div><div><strong>{missed}</strong><span>To revisit</span></div></div><div className="wf-memo-progress wf-memo-result-progress" role="progressbar" aria-label="Items remembered in this session" aria-valuenow={remembered} aria-valuemin={0} aria-valuemax={remembered+missed}><span style={{width:remembered/Math.max(1,remembered+missed)*100+'%'}}/></div><button type="button" className="wf-memo-primary" onClick={back}>Done<ArrowRight size={18}/></button></section>:phase==='exercise'?<section className="wf-memo-extra wf-guided-stage"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back</button><span>Exercise {exerciseIndex+1} of 4</span></div><h2>{exerciseNames[exerciseIndex]}</h2><Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading exercise"><div className="wf-placeholder-row"><span/><span/></div></div>}><PracticePanel key={guidedModes[exerciseIndex]} words={queue} choicePool={words} guidedMode={guidedModes[exerciseIndex]} onComplete={completeExercise} onActivity={onActivity}/></Suspense></section>:null}
 </div>;
}
