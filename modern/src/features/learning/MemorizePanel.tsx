import {lazy,Suspense,useMemo,useRef,useState,useEffect} from 'react';
import {ArrowRight,ArrowLeft,Check,ChevronDown,ChevronRight,Eye,Trophy,RefreshCw} from 'lucide-react';
import type {Word,Review} from '../../domain';
import {normalizeAnswer,rate} from './model';
import {readyItems,defaultSelection,selectedItems} from './session';
import {PronounceButton} from './PronounceButton';
import {stopSpeech} from '../../services/speech';
import './memorize-journey.css';
const PracticePanel=lazy(()=>import('./PracticePanel').then(m=>({default:m.PracticePanel})));
type Phase='plan'|'study'|'recall'|'result'|'extra';
type Props={words:Word[];readyCount:number;disabled:boolean;saveReview:(word:Word,review:Review)=>Promise<boolean>;onActivity:(correct:boolean)=>void;onAdd:()=>void;onError:(message:string)=>void};
export function MemorizePanel({words,readyCount,disabled,saveReview,onActivity,onAdd,onError}:Props){
 const ready=useMemo(()=>readyItems(words),[words,readyCount]);
 const [custom,setCustom]=useState<Set<Word>|null>(null);
 const [showAll,setShowAll]=useState(false);
 const [limit,setLimit]=useState(20);
 const pool=showAll?words:ready;
 const selection=useMemo(()=>custom??defaultSelection(pool),[custom,pool]);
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
 const [saveError,setSaveError]=useState('');
 const lock=useRef(false),mounted=useRef(true),root=useRef<HTMLDivElement>(null);
 const rowKeys=useRef(new WeakMap<Word,string>()),rowSequence=useRef(0);
 function rowKey(word:Word){let key=rowKeys.current.get(word);if(!key){key='memo-'+(++rowSequence.current);rowKeys.current.set(word,key);}return key;}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{root.current?.closest('.wf-page')?.scrollTo({top:0});},[phase]);
 const item=queue[index];
 const expected=item?(reverse?item.en:item.fa):'';
 const prompt=item?(reverse?item.fa:item.en):'';
 const matches=answer.trim()!==''&&normalizeAnswer(answer)===normalizeAnswer(expected);
 function toggle(word:Word){setCustom(previous=>{const next=new Set(previous??defaultSelection(pool));if(next.has(word))next.delete(word);else next.add(word);return next;});}
 function start(next:'study'|'recall'){if(!chosen.length||disabled)return;stopSpeech();setQueue(chosen);setIndex(0);setAnswer('');setRevealed(false);setRemembered(0);setMissed(0);setSaveError('');setPhase(next);}
 function back(){if(lock.current)return;stopSpeech();setCustom(null);setLimit(20);setPhase('plan');setSaveError('');}
 function beginRecall(){stopSpeech();setIndex(0);setAnswer('');setRevealed(false);setPhase('recall');}
 function nextStudy(){stopSpeech();if(index+1>=queue.length)beginRecall();else setIndex(i=>i+1);}
 async function submit(known:boolean){
  if(!item||!revealed||lock.current||disabled)return;
  lock.current=true;setSaving(true);setSaveError('');
  try{
   if(!await saveReview(item,rate(item,known?'Good':'Again'))){if(mounted.current)setSaveError('Could not save your review. Please try again.');return;}
   if(!mounted.current)return;
   stopSpeech();if(known)setRemembered(n=>n+1);else setMissed(n=>n+1);
   setAnswer('');setRevealed(false);
   if(index+1>=queue.length)setPhase('result');else setIndex(i=>i+1);
  }catch{if(mounted.current)setSaveError('Could not save your review. Please try again.');}
  finally{lock.current=false;if(mounted.current)setSaving(false);}
 }

 return <div ref={root} className="wf-memorize">

 {phase==='plan'?<>
 <section className="wf-memo-hero wf-memo-journey-hero"><div className="wf-memo-hero-content"><div className="wf-memo-kicker">YOUR NEXT SESSION</div><h2>{readyCount?readyCount+' ready to practice':words.length?'All caught up!':'Build your vocabulary'}</h2><p>{readyCount?'One word at a time.':words.length?'Come back when your next review is due.':'Tap + beside a translation to start learning.'}</p></div>{words.length>0&&<div className="wf-memo-orbit" role="img" aria-label={reviewed+' of '+words.length+' items reviewed at least once'}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" className="wf-memo-orbit-track"/><circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={reviewed/words.length*100+' 100'} className="wf-memo-orbit-value"/></svg><div><strong>{reviewed}/{words.length}</strong><small>Reviewed</small></div></div>}</section>
 {words.length?<section className="wf-memo-plan"><header className="wf-memo-list-head"><div><h3>Practice list</h3><p>{chosen.length} selected</p></div><button type="button" className="wf-memo-text-button" onClick={()=>{setShowAll(s=>!s);setCustom(null);setLimit(20);}}>{showAll?'Due now':'All saved'}</button></header>
 <div className="wf-memo-plan-footer"><strong>{chosen.length} selected</strong><button type="button" className="wf-memo-primary" disabled={!chosen.length||disabled} onClick={()=>start('study')}>Start practice<ArrowRight size={18}/></button></div>
 {pool.length?<><div className="wf-memo-list-controls"><button type="button" className="wf-memo-text-button" onClick={()=>setCustom(chosen.length===pool.length?new Set():new Set(pool))}>{chosen.length===pool.length?'Clear selection':'Select all'}</button></div><ul className="wf-memo-list">{pool.slice(0,limit).map(word=><li key={rowKey(word)}><label className="wf-memo-item"><input type="checkbox" checked={selection.has(word)} onChange={()=>toggle(word)}/><span className="wf-memo-item-copy"><strong dir="auto">{word.en}</strong><span lang="fa" dir="auto">{word.fa}</span></span></label><PronounceButton text={word.en} onError={onError} label={'Pronounce '+word.en}/></li>)}</ul>{pool.length>limit&&<button type="button" className="wf-memo-more" onClick={()=>setLimit(n=>n+20)}>Show more ({pool.length-limit})<ChevronDown size={16}/></button>}</>:<p className="wf-memo-empty">No items due. Choose All saved to practice again.</p>}
 <details className="wf-memo-options"><summary>Practice options</summary><div className="wf-memo-secondary-actions"><button type="button" className="wf-memo-text-button" disabled={!chosen.length||disabled} onClick={()=>start('recall')}>Skip to recall<ChevronRight size={15}/></button><button type="button" className="wf-memo-text-button" disabled={!chosen.length} onClick={()=>{setQueue(chosen);setPhase('extra');}}>More exercises<ChevronRight size={15}/></button></div></details></section>:<button type="button" className="wf-memo-primary wf-memo-add" onClick={onAdd}>Go to Translate<ArrowRight size={18}/></button>}
 </>:phase==='study'&&item?<section className="wf-memo-session"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back to list</button><span>Study {index+1} of {queue.length}</span></div><div className="wf-memo-progress" role="progressbar" aria-label="Study progress" aria-valuenow={index+1} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:(index+1)/queue.length*100+'%'}}/></div><div className="wf-memo-instruction"><h2>Learn this word</h2><p>Listen and read the meaning.</p></div><div className="wf-memo-card"><PronounceButton text={item.en} onError={onError} label={'Pronounce '+item.en}/><strong dir="auto">{item.en}</strong><div className="wf-memo-card-rule"/><p lang="fa" dir="auto">{item.fa}</p>{item.example&&<small dir="auto">{item.example}</small>}</div><div className="wf-memo-session-actions"><button type="button" className="wf-memo-text-button" disabled={index===0} onClick={()=>{stopSpeech();setIndex(i=>i-1);}}><ArrowLeft size={16}/>Previous</button><button type="button" className="wf-memo-primary" onClick={nextStudy}>{index+1===queue.length?"Let's practice":'Next item'}<ArrowRight size={18}/></button></div><button type="button" className="wf-memo-text-button wf-memo-center" onClick={beginRecall}>Skip to recall</button></section>
 :phase==='recall'&&item?<section className="wf-memo-session"><div className="wf-memo-session-top"><button type="button" className="wf-memo-text-button" disabled={saving} onClick={back}><ArrowLeft size={17}/>Back to list</button><span>{index} / {queue.length} reviewed</span></div><div className="wf-memo-progress" role="progressbar" aria-label="Recall progress" aria-valuenow={index} aria-valuemin={0} aria-valuemax={queue.length}><span style={{width:index/queue.length*100+'%'}}/></div><div className="wf-memo-instruction"><h2>{reverse?'Recall the English':'Recall the meaning'}</h2><p>Remember, then reveal.</p></div><div className="wf-memo-card"><strong dir="auto">{prompt}</strong>{revealed&&<><div className="wf-memo-card-rule"/><p dir="auto">{expected}</p></>}{(!reverse||revealed)&&<PronounceButton text={item.en} onError={onError} label={'Pronounce '+item.en}/>}</div>
 {!revealed?<form className="wf-memo-answer" onSubmit={e=>{e.preventDefault();setRevealed(true);}}><label htmlFor="wf-memo-answer">Your answer</label><input id="wf-memo-answer" dir="auto" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Type what you remember…" autoComplete="off"/><button type="submit" className="wf-memo-primary"><Eye size={18}/>Reveal answer</button><button type="button" className="wf-memo-text-button wf-memo-center" onClick={()=>{setReverse(v=>!v);setAnswer('');}}>Switch language<RefreshCw size={14}/></button></form>:<div className="wf-memo-feedback" aria-live="polite"><p>{answer.trim()?matches?'Exact match!':'Compare your answer with the saved meaning.':'How well did you remember it?'}</p>{saveError&&<p role="alert" className="wf-memo-error">{saveError}</p>}<div className="wf-memo-rating"><button type="button" className="wf-memo-retry" disabled={disabled||saving} onClick={()=>void submit(false)}><RefreshCw size={18}/>Still learning</button><button type="button" className="wf-memo-primary" disabled={disabled||saving} onClick={()=>void submit(true)}><Check size={18}/>Got it</button></div></div>}
 </section>:phase==='result'?<section className="wf-memo-session wf-memo-result"><div className="wf-memo-result-icon"><Trophy size={44} strokeWidth={1.6}/></div><h2>Session complete!</h2><p>You reviewed {remembered+missed} items.</p><div className="wf-memo-result-stats"><div><strong>{remembered}</strong><span>Remembered</span></div><div><strong>{missed}</strong><span>To revisit</span></div></div><div className="wf-memo-progress wf-memo-result-progress" role="progressbar" aria-label="Items remembered in this session" aria-valuenow={remembered} aria-valuemin={0} aria-valuemax={remembered+missed}><span style={{width:remembered/Math.max(1,remembered+missed)*100+'%'}}/></div><button type="button" className="wf-memo-primary" onClick={back}>Done<ArrowRight size={18}/></button></section>:phase==='extra'?<section className="wf-memo-extra"><button type="button" className="wf-memo-text-button" onClick={back}><ArrowLeft size={17}/>Back to list</button><h2>More exercises</h2><Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading exercises"><div className="wf-placeholder-row"><span/><span/><span/></div></div>}><PracticePanel words={queue} onActivity={onActivity}/></Suspense></section>:null}
 </div>;
}
