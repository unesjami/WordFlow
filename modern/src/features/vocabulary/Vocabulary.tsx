import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {motion,AnimatePresence,useReducedMotion} from 'motion/react';
import {captureDust,captureUndoDust,playDust} from './dust';
import {BookOpen,RefreshCw,Brain,UserRound,Download,Cloud,LoaderCircle,ArrowRightLeft,Trash2,Settings,Check,ChevronLeft,ChevronRight,Copy,Sun,Moon,Monitor,LogOut,ShieldCheck,X,PanelLeft,Palette,SlidersHorizontal,ChevronDown} from 'lucide-react';
import {metrics} from '../profile/analytics';
import type {FormEvent,CSSProperties} from 'react';
import type {Word} from '../../domain';
import {classifyText,entryKind,learningWords} from '../../domain';
import {readWorkspaceView,writeWorkspaceView,type WorkspaceView} from '../../services/navigation';
import type {User} from '@supabase/supabase-js';
import {recordActivity} from '../profile/analytics';
import {openWorkspace,storeLocal,makeSnapshot,uploadSnapshot,acknowledgeSnapshot} from '../../services/offline';
import type {Snapshot} from '../../services/offline';
import {saveWord,removeWordReference,matchesCollection,type CollectionTab,type LearningStatus} from './model';
import {translate,detectLanguage} from '../../services/translation';
import {stopSpeech} from '../../services/speech';
import {ReviewPanel} from '../learning/ReviewPanel';
import {PronounceButton} from '../learning/PronounceButton';
import {PracticePanel} from '../learning/PracticePanel';
const Profile=lazy(()=>import('../profile/Profile').then(module=>({default:module.Profile})));

export function Vocabulary({userId,user,theme,setTheme,signOut}:{userId:string;user:User;theme:'system'|'light'|'dark';setTheme:(theme:'system'|'light'|'dark')=>void;signOut:()=>Promise<void>}){
 const reduceMotion=useReducedMotion();
 const [copied,setCopied]=useState<Record<string,number>>({});
 const copyTimers=useRef(new Map<string,ReturnType<typeof setTimeout>>());
 useEffect(()=>()=>{copyTimers.current.forEach(clearTimeout);copyTimers.current.clear();},[userId]);
 const [view,setView]=useState<WorkspaceView>(()=>readWorkspaceView(userId));
 useLayoutEffect(()=>{writeWorkspaceView(userId,view);},[userId,view]);
 const [railHover,setRailHover]=useState(false);
 const palettes=[{id:'teal',name:'Teal',color:'#146464'},{id:'blue',name:'Blue',color:'#2563eb'},{id:'violet',name:'Violet',color:'#7c3aed'},{id:'slate',name:'Slate',color:'#475569'},{id:'amber',name:'Amber',color:'#b77920'}] as const;
 const [accent,setAccent]=useState(()=>{try{const saved=localStorage.getItem('wf-color-theme');return saved==='green'?'slate':saved==='rose'?'amber':palettes.some(p=>p.id===saved)?saved!:'teal';}catch{return 'teal';}});
 useEffect(()=>{const value=palettes.some(p=>p.id===accent)?accent:'teal';document.documentElement.dataset.accent=value;try{localStorage.setItem('wf-color-theme',value);}catch{}},[accent]);
 const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem('wf-sidebar-collapsed')==='1';}catch{return false;}});
 useEffect(()=>{try{localStorage.setItem('wf-sidebar-collapsed',collapsed?'1':'0');}catch{}},[collapsed]);
 const [learnMode,setLearnMode]=useState<'review'|'practice'|'cards'>('review');
 const [words,setWords]=useState<Word[]|null>(null);
 const [loadFailed,setLoadFailed]=useState(false);
 const snapshot=useRef<Snapshot|null>(null);
 const [syncStatus,setSyncStatus]=useState('Loading');
 const [collectionTab,setCollectionTab]=useState<CollectionTab>('words');
 const [learningStatus,setLearningStatus]=useState<LearningStatus>('all');
 const [statusOpen,setStatusOpen]=useState(false);
 const statusButtonRef=useRef<HTMLButtonElement>(null);
 const statusLabels={all:'All',active:'To learn',learned:'Learned'} as const;
 const filter=collectionTab==='words'?learningStatus:'sentences';
 const deletionEffects=useRef(new Set<()=>void>());
 const pendingDeleteRef=useRef(new Set<Word>());
 const [pendingDeletes,setPendingDeletes]=useState<ReadonlySet<Word>>(()=>new Set());
 const deletionFailed=useRef(false);
 const deletionScope=useRef(0);
 const rowKeys=useRef(new WeakMap<Word,string>());
 useLayoutEffect(()=>{
  deletionScope.current++;
  return()=>{deletionScope.current++;deletionEffects.current.forEach(stop=>stop());deletionEffects.current.clear();};
 },[view,filter,userId,reduceMotion]);
 const [cardIndex,setCardIndex]=useState(0);
 const [cardReveal,setCardReveal]=useState(false);

 const [undos,setUndos]=useState<{id:string;word:Word;index:number;expires:number}[]>([]);
 const [undoNow,setUndoNow]=useState(()=>Date.now());
 const undoStackRef=useRef<HTMLDivElement>(null);
 const undoDustCleanup=useRef(new Set<()=>void>());
 useEffect(()=>()=>{undoDustCleanup.current.forEach(stop=>stop());undoDustCleanup.current.clear();},[userId]);
 const [undoHover,setUndoHover]=useState(false);
 const [undoKeyboard,setUndoKeyboard]=useState(false);
 const [undoExpanded,setUndoExpanded]=useState(false);
 const undoOpen=undos.length>1&&(undoHover||undoKeyboard||undoExpanded);
 useEffect(()=>{if(undos.length<2)setUndoExpanded(false);if(!undos.length){setUndoHover(false);setUndoKeyboard(false);}},[undos.length]);
 const [busy,setBusy]=useState(false);
 const [exporting,setExporting]=useState(false);
 const exportLock=useRef(false);
 const [blocked,setBlocked]=useState(false);
 const [error,setError]=useState('');

 const generation=useRef(0);
 const locked=useRef(false);
 const localTail=useRef<Promise<unknown>>(Promise.resolve());
 const syncing=useRef(false);
 const [cloudBusy,setCloudBusy]=useState(false);
 function serializeLocal<T>(task:()=>Promise<T>):Promise<T>{const next=localTail.current.then(task,task);localTail.current=next.catch(()=>{});return next;}

 const [reload,setReload]=useState(0);
 const [source,setSource]=useState('');
 const [translating,setTranslating]=useState(false);
 const translationRequest=useRef<AbortController|null>(null);
 useEffect(()=>()=>{translationRequest.current?.abort();stopSpeech();},[]);
 async function translateInput(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(translationRequest.current||locked.current||blocked||!snapshot.current||!source.trim())return;
  const controller=new AbortController();translationRequest.current=controller;setTranslating(true);setError('');
  const text=source.trim(),language=detectLanguage(text),current=generation.current;
  try{
   const result=await translate(text,language,language==='en'?'fa':'en',controller.signal);
   if(controller.signal.aborted||generation.current!==current)return;
   const latest=snapshot.current;if(!latest)throw Error('Vocabulary unavailable. Reload and retry.');
   const english=language==='en'?text:result;
   const kind=classifyText(english);
   const next=saveWord(latest.words,english,language==='fa'?text:result,null,kind);
   if(await persist(next,kind==='sentence'?'Sentence added.':'Word added.')){
    refocusSource.current=true;setSource('');setCollectionTab(kind==='sentence'?'sentences':'words');setLearningStatus('all');setStatusOpen(false);
   }
  }
  catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Translation failed.');}
  finally{if(translationRequest.current===controller){translationRequest.current=null;setTranslating(false);}}
 }

 useEffect(()=>{
   const current=++generation.current;
   setWords(null);setLoadFailed(false);snapshot.current=null;setError('');setBlocked(false);setBusy(false);locked.current=false;pendingDeleteRef.current.clear();setPendingDeletes(new Set());deletionFailed.current=false;setUndos([]);setCloudBusy(false);syncing.current=false;
   openWorkspace(userId).then(result=>{if(generation.current===current){snapshot.current=result;setWords(result.words);setSyncStatus(result.dirty?'Pending sync':'Saved locally');}}).catch(()=>{if(generation.current===current){setLoadFailed(true);setError('Could not load vocabulary. Your data was not changed.');}});
   return ()=>{generation.current++;};
 },[userId,reload]);
 async function copy(text:string,key:string){try{await navigator.clipboard.writeText(text);const previous=copyTimers.current.get(key);if(previous)clearTimeout(previous);const stamp=Date.now();setCopied(items=>({...items,[key]:stamp}));copyTimers.current.set(key,setTimeout(()=>{copyTimers.current.delete(key);setCopied(items=>{if(items[key]!==stamp)return items;const next={...items};delete next[key];return next;});},2000));}catch{setError('Could not copy.');}}

 async function persist(next:Word[],_success:string):Promise<boolean>{
   if(locked.current||blocked||!snapshot.current)return false;
   locked.current=true;setBusy(true);setError('');
   const current=generation.current;
   try{return await serializeLocal(async()=>{if(generation.current!==current)return false;const previous=snapshot.current;if(!previous)throw Error('Workspace unavailable');const local=makeSnapshot(userId,next,previous.revision,true);await storeLocal(local,previous.version);if(generation.current!==current)return false;snapshot.current=local;setWords(next);setSyncStatus('Pending sync');return true;});}
   catch(e){if(generation.current===current){setBlocked(true);setError(e instanceof Error?e.message:'Save failed. Reload before retrying.');}return false;}
   finally{if(generation.current===current){locked.current=false;setBusy(false);}}
 }
 useEffect(()=>{
 let active=true;
 async function flush(){
  const local=snapshot.current;
  if(!active||!local?.dirty||locked.current||syncing.current||!navigator.onLine)return;
  syncing.current=true;setCloudBusy(true);setSyncStatus('Syncing');
  try{
   const revision=await uploadSnapshot(local);
   await serializeLocal(async()=>{
    if(!active)return;
    const latest=snapshot.current;if(!latest)return;
    const updated=acknowledgeSnapshot(local,latest,revision);
    await storeLocal(updated,latest.version);
    if(!active)return;
    snapshot.current=updated;setSyncStatus(updated.dirty?'Pending sync':'Synced');
   });
  }catch(e){if(active){const message=e instanceof Error?e.message:'Cloud sync unavailable';setSyncStatus(message.includes('changed')?'Sync conflict · local data saved':'Pending sync');}}
  finally{if(active){syncing.current=false;setCloudBusy(false);}}
 }
 const timer=window.setInterval(()=>void flush(),15000);
 window.addEventListener('online',flush);void flush();
 return()=>{active=false;window.clearInterval(timer);window.removeEventListener('online',flush);};
 },[userId,reload]);

 useEffect(()=>{
  if(!undos.length)return;
  const tick=()=>{
   const now=Date.now();
   if(!reduceMotion&&!document.hidden){
    const cards=undoStackRef.current?.querySelectorAll<HTMLElement>('.wf-undo-stack-card[data-expires]');
    cards?.forEach(card=>{
     if(Number(card.dataset.expires)>now||card.dataset.dissolving)return;
     try{
      const dust=captureUndoDust(card);
      if(!dust?.particles.length)return;
      const stop=playDust(dust,null,95);
      card.dataset.dissolving='true';card.style.visibility='hidden';
      const cleanups=undoDustCleanup.current;
      let timeout:number;
      const cleanup=()=>{window.clearTimeout(timeout);stop();cleanups.delete(cleanup);};
      cleanups.add(cleanup);timeout=window.setTimeout(cleanup,800);
     }catch{/* Expiration always works even when visual effects are unavailable. */}
    });
   }
   setUndoNow(now);setUndos(items=>{const remaining=items.filter(item=>item.expires>now);return remaining.length===items.length?items:remaining;});
  };
  const timer=window.setInterval(tick,250);
  return()=>window.clearInterval(timer);
 },[undos.length>0,reduceMotion]);
 async function deleteEntry(word:Word,row:HTMLElement|null){
  // Accept rapid clicks on distinct rows even while another deletion is saving
  // or animating. Other full-array edits remain locked until the batch ends.
  const pending=pendingDeleteRef.current;
  if(!snapshot.current||blocked||deletionFailed.current||translationRequest.current||pending.has(word)||(locked.current&&!pending.size))return;
  if(!snapshot.current.words.includes(word))return;
  pending.add(word);setPendingDeletes(new Set(pending));
  locked.current=true;setBusy(true);setError('');
  const current=generation.current,scope=deletionScope.current,scroll=row?.closest<HTMLElement>('.wf-library-scroll');
  stopSpeech();
  let collapse:Animation|undefined;
  const clean=()=>{collapse?.cancel();if(row){delete row.dataset.dissolving;row.removeAttribute('aria-hidden');}};
  const dissolve=async()=>{
   if(!row?.isConnected||!scroll?.isConnected||reduceMotion||document.hidden||deletionScope.current!==scope)return;
   const dust=captureDust(row,scroll);if(!dust?.particles.length)return;
   await new Promise<void>(resolve=>{
    let done=false,stop:()=>void=()=>{};
    const finish=()=>{if(done)return;done=true;deletionEffects.current.delete(cancel);try{collapse?.finish();}catch{}resolve();};
    const cancel=()=>{stop();finish();};
    try{
     const computed=getComputedStyle(row),height=row.getBoundingClientRect().height;
     row.dataset.dissolving='true';row.setAttribute('aria-hidden','true');
     collapse=row.animate([
      {height:height+'px',paddingTop:computed.paddingTop,paddingBottom:computed.paddingBottom,borderBottomWidth:computed.borderBottomWidth,marginTop:computed.marginTop,marginBottom:computed.marginBottom},
      {height:'0px',paddingTop:'0px',paddingBottom:'0px',borderBottomWidth:'0px',marginTop:'0px',marginBottom:'0px'}
     ],{duration:560,delay:75,easing:'cubic-bezier(.25,.1,.25,1)',fill:'forwards'});
     deletionEffects.current.add(cancel);
     stop=playDust(dust,scroll,60,finish);
    }catch{clean();finish();}
   });
  };
  // Start feedback immediately; only the durable mutations are serialized.
  const animation=dissolve().catch(()=>{clean();});
  try{
   const index=await serializeLocal(async()=>{
    if(generation.current!==current||deletionFailed.current)return -1;
    const previous=snapshot.current;if(!previous)throw Error('Workspace unavailable');
    const removal=removeWordReference(previous.words,word);if(!removal)return -1;
    const local=makeSnapshot(userId,removal.words,previous.revision,true);
    try{await storeLocal(local,previous.version);}catch(e){deletionFailed.current=true;throw e;}
    if(generation.current!==current)return -1;
    snapshot.current=local;setSyncStatus('Pending sync');
    return removal.index;
   });
   await animation;
   if(generation.current!==current){clean();return;}
   if(index<0){clean();return;}
   setWords(items=>items?.filter(item=>item!==word)??null);
   const now=Date.now();setUndoNow(now);
   setUndos(items=>[...items,{id:crypto.randomUUID(),word,index,expires:now+5000}]);
  }catch(e){
   await animation;clean();
   if(generation.current===current){setBlocked(true);setError(e instanceof Error?e.message:'Save failed. Reload before retrying.');}
  }finally{
   if(generation.current===current){
    pending.delete(word);setPendingDeletes(new Set(pending));
    if(!pending.size){locked.current=false;setBusy(false);}
   }
  }
 }
 async function restoreEntry(id:string){const local=snapshot.current;const item=undos.find(entry=>entry.id===id);if(!item||!local||locked.current||blocked||translationRequest.current||Date.now()>=item.expires)return;const next=[...local.words];next.splice(Math.min(item.index,next.length),0,item.word);if(await persist(next,'Restored.'))setUndos(items=>items.filter(entry=>entry.id!==id));}

 async function exportLocal(){
  const local=snapshot.current;if(!local||exportLock.current)return;
  exportLock.current=true;setExporting(true);setError('');
  try{
   const {buildVocabularyExcel}=await import('../../services/exportExcel');
   const bytes=buildVocabularyExcel(local.words);
   const blob=new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='WordFlow-Vocabulary-'+new Date().toISOString().slice(0,10)+'.xlsx';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setError('Could not export Excel. Please try again.');}
  finally{exportLock.current=false;setExporting(false);}
 }
 const nav=[{id:'vocabulary',label:'Word Studio',Icon:BookOpen},{id:'learn',label:'Learn',Icon:Brain},{id:'profile',label:'Profile',Icon:UserRound},{id:'settings',label:'Settings',Icon:Settings}] as const;
 const studyWords=useMemo(()=>learningWords(words??[]),[words]);
 const stats=useMemo(()=>metrics(studyWords),[studyWords,view]);
 const cards=useMemo(()=>studyWords.filter(w=>!w.kept),[studyWords]);const currentCard=cards[Math.min(cardIndex,Math.max(0,cards.length-1))];
 const entries=useMemo(()=> (words??[]).map((word,index)=>{let rowKey=rowKeys.current.get(word);if(!rowKey){rowKey=crypto.randomUUID();rowKeys.current.set(word,rowKey);}return {word,index,rowKey,kind:entryKind(word)};}).sort((a,b)=>b.word.timestamp-a.word.timestamp),[words]);
 const filtered=useMemo(()=>entries.filter(({word,kind})=>matchesCollection(kind,word.kept,collectionTab,learningStatus)),[entries,collectionTab,learningStatus]);
 const railRef=useRef<HTMLElement>(null);
 const indicatorRef=useRef<HTMLSpanElement>(null);
 const indicatorGeometry=useRef<{x:number;y:number;width:number;height:number;view:WorkspaceView}|null>(null);
 useLayoutEffect(()=>{
  const rail=railRef.current,indicator=indicatorRef.current;
  if(!rail||!indicator)return;
  const update=(allowMotion:boolean)=>{
   const active=rail.querySelector<HTMLElement>('.wf-nav-button[aria-current="page"]');
   if(!active)return;
   const x=active.offsetLeft,y=active.offsetTop,width=active.offsetWidth,height=active.offsetHeight;
   if(!width||!height)return;
   const previous=indicatorGeometry.current;
   if(previous&&previous.x===x&&previous.y===y&&previous.width===width&&previous.height===height&&previous.view===view)return;
   const animate=!!previous&&previous.view!==view&&allowMotion&&!reduceMotion;
   indicator.dataset.slide=animate?'true':'false';
   indicator.style.width=width+'px';
   indicator.style.height=height+'px';
   indicator.style.transform='translate3d('+x+'px,'+y+'px,0)';
   indicator.style.visibility='visible';
   indicatorGeometry.current={x,y,width,height,view};
  };
  // On first paint and resize, snap to the measured tab; animate actual navigation only.
  update(true);
  const observer=new ResizeObserver(()=>update(false));
  observer.observe(rail);
  rail.querySelectorAll('.wf-nav-button').forEach(button=>observer.observe(button));
  return()=>observer.disconnect();
 },[view,collapsed,railHover,reduceMotion]);
 const pageRef=useRef<HTMLDivElement>(null);
 const sourceRef=useRef<HTMLTextAreaElement>(null);
 const refocusSource=useRef(false);
 useEffect(()=>{if(!translating&&refocusSource.current){refocusSource.current=false;if(view==='vocabulary')sourceRef.current?.focus({preventScroll:true});}},[translating,view]);
 useEffect(()=>{pageRef.current?.scrollTo({top:0});},[view]);
 // Keep the collection subtree stable while typing or updating the undo countdown.
 const collectionList=useMemo(()=>(<div key={filter} className="wf-library-scroll" tabIndex={0} role="region" aria-label="Vocabulary list">{words===null?(loadFailed?<div className="wf-empty"><button type="button" className="wf-action" onClick={()=>setReload(n=>n+1)}><RefreshCw size={16}/>Retry</button></div>:<div className="wf-list-placeholder" role="status" aria-label="Loading vocabulary">{[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>): <><ul className="wf-entry-list">{filtered.map(({word,index,rowKey,kind})=><li key={rowKey} className="wf-entry">
 <div className="wf-entry-text"><div className="wf-entry-line wf-entry-english" dir="ltr"><PronounceButton text={word.en} onError={setError} label={"Pronounce "+word.en}/><button type="button" className="wf-entry-icon wf-entry-copy" data-copied={!!copied[rowKey+':en']} aria-label={(copied[rowKey+':en']?"Copied English: ":"Copy English: ")+word.en} onClick={()=>void copy(word.en,rowKey+':en')}>{copied[rowKey+':en']?<motion.span key="copied" initial={{opacity:0,scale:reduceMotion?1:.8}} animate={{opacity:1,scale:1}} transition={{duration:reduceMotion?0:.14}}><Check size={15}/></motion.span>:<Copy size={15}/>}</button><span dir="auto">{word.en}{kind==='word'&&word.kept&&<small className="wf-learned-label">Learned</small>}</span></div><div className="wf-entry-line wf-entry-persian" lang="fa" dir="ltr"><span dir="rtl">{word.fa}</span><button type="button" className="wf-entry-icon wf-entry-copy" data-copied={!!copied[rowKey+':fa']} aria-label={(copied[rowKey+':fa']?"Copied Persian: ":"Copy Persian: ")+word.fa} onClick={()=>void copy(word.fa,rowKey+':fa')}>{copied[rowKey+':fa']?<motion.span key="copied" initial={{opacity:0,scale:reduceMotion?1:.8}} animate={{opacity:1,scale:1}} transition={{duration:reduceMotion?0:.14}}><Check size={15}/></motion.span>:<Copy size={15}/>}</button></div>{word.example&&kind==='word'&&<p className="wf-entry-example" dir="auto">{word.example}</p>}</div>
 <div className="wf-entry-actions" role="group" aria-label={"Actions for "+word.en}>{kind==='word'&&<button type="button" className="wf-entry-icon wf-entry-check" data-learned={word.kept} title={word.kept?'Return to practice':'Mark as learned'} aria-label={word.kept?'Return to practice':'Mark as learned'} disabled={busy||blocked||translating} onClick={()=>void persist((words??[]).map((w,i)=>i===index?{...w,kept:!w.kept}:w),word.kept?'Word returned.':'Word kept.')}>{word.kept?<ArrowRightLeft size={17}/>:<Check size={17}/>}</button>}<button type="button" className="wf-entry-icon wf-entry-delete" title="Delete" aria-label={"Delete: "+word.en} disabled={blocked||translating||pendingDeletes.has(word)||(busy&&!pendingDeletes.size)} onClick={e=>void deleteEntry(word,e.currentTarget.closest("li"))}><Trash2 size={17}/></button></div>
 </li>)}</ul>{filtered.length===0&&<p className="wf-empty wf-collection-empty">{filter==='sentences'?'No sentences yet.':filter==='learned'?'No learned words yet.':filter==='active'?'No words to learn.':'Translate a word to start.'}</p>}</>}</div>),[filter,words,filtered,loadFailed,copied,busy,blocked,translating,reduceMotion,userId,pendingDeletes]);
 return <div className="wf-workspace" data-sidebar-collapsed={collapsed&&!railHover} data-sidebar-pinned={ !collapsed }>
 <nav ref={railRef} aria-label="Learning views" className="wf-sidebar" id="wf-navigation" onPointerEnter={e=>{if(e.pointerType==='mouse'&&window.matchMedia('(hover:hover) and (min-width:761px)').matches)setRailHover(true);}} onPointerLeave={()=>setRailHover(false)} data-pointer-inside={railHover}><div className="wf-sidebar-top"><div className="wf-sidebar-brand"><img src="./icon.svg" alt="" width="34" height="34"/><span>WordFlow</span></div><button type="button" className="wf-sidebar-toggle" aria-label={collapsed?"Pin navigation":"Unpin navigation"} aria-pressed={!collapsed} aria-controls="wf-navigation" title={collapsed?"Pin navigation":"Unpin navigation"} onClick={e=>{setCollapsed(v=>!v);if(e.detail>0)e.currentTarget.blur();}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>{!collapsed&&<path d="M6 5h2v14H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" fill="currentColor" stroke="none"/>}</svg></button></div>{nav.map(({id,label,Icon})=><button key={id} type="button" aria-label={label} title={label} aria-current={view===id?'page':undefined} onClick={()=>{stopSpeech();setView(id);}} className={"wf-nav-button"+(id==='settings'?' wf-nav-settings':'')}><Icon size={20}/><span className="wf-nav-label">{label}</span></button>)}<span ref={indicatorRef} className="wf-nav-active wf-nav-slider" aria-hidden="true"/></nav>
 <nav className="wf-mobile-nav" aria-label="Main navigation">{nav.map(({id,label,Icon})=><button key={id} type="button" aria-label={label} aria-current={view===id?'page':undefined} onClick={()=>{if(view!==id){stopSpeech();setView(id);}}}><span className="wf-mobile-nav-icon"><Icon size={23} strokeWidth={view===id?2.15:1.75}/></span><span className="wf-mobile-nav-label">{id==='vocabulary'?'Words':label}</span></button>)}</nav>
 <section className="wf-main" aria-labelledby="workspace-title">
 <div className="wf-toolbar"><div><h2 id="workspace-title">{view==='vocabulary'?<><span className="wf-desktop-workspace-title">Word Studio</span><span className="wf-mobile-workspace-title">WordFlow</span></>:nav.find(n=>n.id===view)?.label}</h2></div><img className="wf-mobile-brand" src="./icon.svg" alt="" width="32" height="32"/></div>
 <div className="wf-inline-feedback" aria-live="polite">{error&&<div role="alert" className="wf-inline-error"><span>{error}</span><button type="button" aria-label="Dismiss error" title="Dismiss" onClick={()=>setError('')}><X size={16}/></button></div>}</div>
 <motion.div ref={pageRef} key={view} className={"wf-page"+(view==="vocabulary"?" wf-vocabulary-page":"")} initial={{opacity:.92}} animate={{opacity:1}} transition={{duration:.15,ease:"easeOut"}}>
 {words===null&&(view==='learn'||view==='profile')?<p role="status">{error?'Vocabulary unavailable':'Loading vocabulary…'}</p>:view==='learn'?<><div className="wf-learn-overview"><div><strong>{stats.due}</strong><span>Due for review</span></div><div><strong>{stats.words}</strong><span>Saved words</span></div><div><strong>{stats.reviewed}</strong><span>Reviewed</span></div></div><div className="wf-segments" aria-label="Learning mode">{(['review','practice','cards'] as const).map(mode=><button key={mode} aria-pressed={learnMode===mode} onClick={()=>{stopSpeech();setLearnMode(mode);setCardIndex(0);setCardReveal(false);}}>{mode==='review'?'Review':mode==='practice'?'Practice':'Flashcards'}</button>)}</div><motion.div key={learnMode} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.15}}>{learnMode==='review'?<ReviewPanel key={reload} words={words??[]} disabled={busy||blocked||translating} save={async next=>{if(translationRequest.current)return false;const changed=next.find((w,i)=>w.review!==words?.[i]?.review);const ok=await persist(next,'Review saved.');if(ok&&changed?.review)recordActivity(userId,'review',changed.review.interval>0);return ok;}}/>:learnMode==='practice'?<PracticePanel key={reload} words={studyWords} onActivity={correct=>recordActivity(userId,'practice',correct)}/>:<div className="wf-panel"><div className="grid gap-3">{currentCard?<><p className="text-center text-sm">{Math.min(cardIndex+1,cards.length)} / {cards.length}</p><motion.button key={currentCard.timestamp+String(cardReveal)} type="button" className="wf-study-card" initial={{opacity:0,scale:.98}} animate={{opacity:1,scale:1}} onClick={()=>setCardReveal(v=>!v)}><strong className="text-3xl" dir="auto">{cardReveal?currentCard.fa:currentCard.en}</strong><span className="text-xs opacity-70">{cardReveal?"Tap to hide":"Tap to reveal"}</span></motion.button><div className="flex justify-center gap-2"><button className="wf-action" aria-label="Previous card" disabled={cardIndex===0} onClick={()=>{setCardIndex(i=>Math.max(0,i-1));setCardReveal(false);}}><ChevronLeft size={18}/></button><PronounceButton text={currentCard.en} onError={setError} label="Pronounce card"/><button className="wf-action" aria-label="Next card" disabled={cardIndex>=cards.length-1} onClick={()=>{setCardIndex(i=>i+1);setCardReveal(false);}}><ChevronRight size={18}/></button></div></>:<p className="wf-empty">No active cards.</p>}</div></div>}</motion.div></>: view==='profile'?<Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading profile">{[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>}><Profile user={user} words={studyWords}/></Suspense>:view==='settings'?<div className="wf-settings-grid">
 <motion.section className="wf-setting-card" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
 <header className="wf-setting-head"><span className="wf-setting-mark"><Sun size={25}/></span><div><h3>App preferences</h3></div></header>
 <div className="wf-setting-row"><span className="wf-setting-symbol"><Monitor size={21}/></span><div className="wf-setting-copy"><strong>Appearance</strong></div><div className="wf-theme-compact" role="group" aria-label="Appearance">{([{value:"light",Icon:Sun,label:"Light"},{value:"dark",Icon:Moon,label:"Dark"},{value:"system",Icon:Monitor,label:"Device"}] as const).map(({value,Icon,label})=><button key={value} type="button" title={label} aria-label={label} aria-pressed={theme===value} onClick={()=>setTheme(value)}>{theme===value&&<motion.span layoutId="wf-settings-theme-thumb" className="wf-theme-thumb" transition={{type:'spring',stiffness:450,damping:38}}/>}<Icon size={17}/></button>)}</div></div>
 <div className="wf-setting-row wf-color-row"><span className="wf-setting-symbol"><Palette size={21}/></span><div className="wf-setting-copy"><strong>Color theme</strong></div><div className="wf-color-options" role="group" aria-label="Color theme">{palettes.map(p=><button key={p.id} type="button" className="wf-color-option" style={{'--swatch':p.color} as CSSProperties} aria-label={p.name} aria-pressed={accent===p.id} onClick={()=>setAccent(p.id)}><span className="wf-color-swatch">{accent===p.id&&<Check size={13}/>}</span></button>)}</div></div>
 <div className="wf-setting-row wf-desktop-only"><span className="wf-setting-symbol"><Settings size={21}/></span><div className="wf-setting-copy"><strong>Compact navigation</strong></div><button type="button" role="switch" aria-checked={collapsed} aria-label="Compact navigation" className="wf-setting-switch" onClick={()=>{setRailHover(false);setCollapsed(v=>!v);}}><span/></button></div>
 </motion.section>
 <motion.section className="wf-setting-card" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.18,delay:.03}}>
 <header className="wf-setting-head"><span className="wf-setting-mark"><BookOpen size={25}/></span><div><h3>Data & sync</h3></div></header>
 <div className="wf-setting-row"><span className="wf-setting-symbol"><Cloud size={21}/></span><div className="wf-setting-copy"><strong>Sync status</strong></div><span className="wf-setting-status" role="status">{syncStatus}</span></div>
 <div className="wf-setting-row"><span className="wf-setting-symbol"><Download size={21}/></span><div className="wf-setting-copy"><strong>Export vocabulary</strong></div><button type="button" className="wf-setting-action" disabled={words===null||exporting} aria-busy={exporting} onClick={()=>void exportLocal()}>{exporting?<LoaderCircle size={16} className="wf-pronounce-spinner"/>:<Download size={16}/>} {exporting?'Exporting…':'Export Excel'}</button></div>
 </motion.section>
 <motion.section className="wf-setting-card wf-setting-account" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.18,delay:.06}}>
 <header className="wf-setting-head"><span className="wf-setting-mark"><UserRound size={25}/></span><div><h3>Account</h3></div></header>
 <div className="wf-setting-row"><span className="wf-setting-symbol"><ShieldCheck size={21}/></span><div className="wf-setting-copy"><strong>Profile & security</strong></div><button type="button" className="wf-setting-action" onClick={()=>setView('profile')}>Manage<ChevronRight size={16}/></button></div>
 <div className="wf-setting-row"><span className="wf-setting-symbol wf-setting-danger"><LogOut size={21}/></span><div className="wf-setting-copy"><strong>Sign out</strong></div><button type="button" className="wf-setting-action wf-setting-danger" disabled={busy||translating||cloudBusy} onClick={()=>void signOut()}>Sign out<LogOut size={16}/></button></div>
 </motion.section>
 </div>:<>
 <section className="wf-panel wf-translator" aria-label="Translate and save"><p id="wf-studio-intro" style={{margin:"0 0 8px",fontSize:13,lineHeight:1.45,color:"var(--muted)"}}><strong style={{color:"var(--ink)",fontWeight:700}}>Translate. Save. Learn.</strong>{" "}Your translations are saved in My Collection. Practice words in Learn and track progress in Profile.</p><form noValidate autoComplete="off" onSubmit={translateInput} className="wf-translate-form"><textarea ref={sourceRef} id="wf-source" rows={1} autoComplete="off" dir="auto" aria-label="Translate and save a word or sentence" aria-describedby="wf-studio-intro" value={source} onChange={e=>setSource(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}} maxLength={500} required placeholder="Type a word or sentence…" disabled={translating}/><button className="wf-primary wf-translate-button" aria-busy={translating} disabled={translating||busy||blocked||words===null||!source.trim()}>{translating?<><LoaderCircle size={18} className="wf-pronounce-spinner"/>Translating</>:'Translate'}</button></form></section>
 <section className="wf-panel wf-library-panel" aria-labelledby="wf-library-title" aria-busy={words===null&&!loadFailed}><div className="wf-library-heading wf-collection-heading" onKeyDown={e=>{if(e.key==='Escape'&&statusOpen){setStatusOpen(false);statusButtonRef.current?.focus();}}}><div className="wf-collection-heading-row"><h3 id="wf-library-title">My Collection</h3><div className="wf-collection-controls"><div className="wf-segments" role="group" aria-label="Collection type">{(['words','sentences'] as const).map(id=><button type="button" key={id} aria-pressed={collectionTab===id} onClick={()=>{if(collectionTab!==id){stopSpeech();setCollectionTab(id);setStatusOpen(false);}}}>{id==='words'?'Words':'Sentences'}</button>)}</div>{collectionTab==='words'&&<button ref={statusButtonRef} type="button" className="wf-collection-filter" data-filtered={learningStatus!=='all'} aria-label={'Learning status: '+statusLabels[learningStatus]} aria-expanded={statusOpen} aria-controls={statusOpen?'wf-status-options':undefined} onClick={()=>setStatusOpen(open=>!open)}><SlidersHorizontal size={15}/><span>{statusLabels[learningStatus]}</span><ChevronDown size={13}/></button>}</div></div>{collectionTab==='words'&&statusOpen&&<div id="wf-status-options" className="wf-collection-status-options" role="group" aria-label="Filter by learning status">{(['all','active','learned'] as const).map(status=><button key={status} type="button" aria-pressed={learningStatus===status} onClick={()=>{if(learningStatus!==status){stopSpeech();setLearningStatus(status);}setStatusOpen(false);statusButtonRef.current?.focus();}}>{statusLabels[status]}{learningStatus===status&&<Check size={14}/>}</button>)}</div>}</div>
 {collectionList}
 </section></>}
 </motion.div></section>{undos.length>0&&<div key="undo-stack" ref={undoStackRef} className="wf-undo-stack" data-expanded={undoOpen} data-stacked={undos.length>1} onPointerEnter={e=>{if(e.pointerType==='mouse')setUndoHover(true);}} onPointerLeave={()=>setUndoHover(false)} onPointerDown={e=>{if(e.pointerType!=='mouse'&&undos.length>1&&!(e.target as HTMLElement).closest('button'))setUndoExpanded(value=>!value);}} onFocusCapture={e=>{if(e.target.matches(':focus-visible'))setUndoKeyboard(true);}} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setUndoKeyboard(false);}} aria-label="Recently deleted items">
 <div className="wf-undo-stack-list" style={{'--undo-count':undos.length} as CSSProperties}>{undos.map((item,i)=>{const remaining=Math.max(0,Math.min(5000,item.expires-undoNow)),depth=undos.length-1-i,hidden=!undoOpen&&depth>0;return <motion.div key={item.id} className="wf-undo-toast wf-undo-stack-card" data-expires={item.expires} data-covered={hidden} style={{'--undo-depth':depth,zIndex:i+1} as CSSProperties} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:reduceMotion?0:.14}}>
 <div className="wf-undo-description"><span role="status">{entryKind(item.word)==='sentence'?'Sentence deleted':'Word deleted'}</span></div>
 <button type="button" tabIndex={hidden?-1:0} disabled={hidden||busy||blocked||translating} aria-label={"Undo deletion of "+item.word.en} onClick={()=>void restoreEntry(item.id)}>Undo</button>
 <span className="wf-undo-count" aria-hidden="true"><svg viewBox="0 0 28 28" className="wf-undo-ring"><circle cx="14" cy="14" r="11" className="wf-undo-ring-bg"/><circle cx="14" cy="14" r="11" pathLength="1" strokeDasharray="1" strokeDashoffset={1-remaining/5000} className="wf-undo-ring-fg"/></svg><span>{Math.ceil(remaining/1000)}</span></span>

 </motion.div>;})}</div>
 
 </div>}</div>;
}
