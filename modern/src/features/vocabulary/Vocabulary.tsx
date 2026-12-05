import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {motion,AnimatePresence,useReducedMotion} from 'motion/react';
import {captureDust,captureUndoDust,playDust,createHistoryDustRenderer} from './dust';
import {BookOpen,RefreshCw,Brain,UserRound,Download,Cloud,LoaderCircle,Trash2,Settings,Check,Plus,ChevronLeft,ChevronRight,Copy,Sun,Moon,Monitor,LogOut,ShieldCheck,X,PanelLeft,Palette} from 'lucide-react';
import type {CSSProperties} from 'react';
import type {Word} from '../../domain';
import {entryKind,isMemorizeItem,memorizeItems} from '../../domain';
import {useReviewCount} from '../learning/useReviewCount';
import {readWorkspaceView,writeWorkspaceView,type WorkspaceView} from '../../services/navigation';
import type {User} from '@supabase/supabase-js';
import {recordActivity} from '../profile/analytics';
import type {Review} from '../../domain';
import {loadLocal,openWorkspace,fetchCleanUpdate,storeLocal,makeSnapshot,uploadSnapshot,acknowledgeSnapshot} from '../../services/offline';
import type {Snapshot} from '../../services/offline';
import {upsertLiveTranslation,removeHistoryReference,restoreHistoryEntry,clearHistoryWithUndo,restoreClearedHistory,historySweep,historyItems,setMemorizeItem,type ClearedHistoryEntry} from './model';
import {LiveTranslator} from './LiveTranslator';
import {stopSpeech} from '../../services/speech';
import {PronounceButton} from '../learning/PronounceButton';
const MemorizePanel=lazy(()=>import('../learning/MemorizePanel').then(module=>({default:module.MemorizePanel})));
const Profile=lazy(()=>import('../profile/Profile').then(module=>({default:module.Profile})));
const PasswordSettings=lazy(()=>import('../profile/PasswordSettings').then(module=>({default:module.PasswordSettings})));

export function Vocabulary({userId,user,theme,setTheme,signOut}:{userId:string;user:User;theme:'system'|'light'|'dark';setTheme:(theme:'system'|'light'|'dark')=>void;signOut:()=>Promise<void>}){
 const reduceMotion=useReducedMotion();
 const [copied,setCopied]=useState<Record<string,number>>({});
 const copyTimers=useRef(new Map<string,ReturnType<typeof setTimeout>>());
 useEffect(()=>()=>{copyTimers.current.forEach(clearTimeout);copyTimers.current.clear();},[userId]);
 const [view,setView]=useState<WorkspaceView>(()=>readWorkspaceView(userId));
 useLayoutEffect(()=>{writeWorkspaceView(userId,view);},[userId,view]);
 const [railHover,setRailHover]=useState(false);
 const palettes=[{id:'teal',name:'Teal',color:'#146464'},{id:'blue',name:'Blue',color:'#2563eb'},{id:'violet',name:'Violet',color:'#7c3aed'},{id:'slate',name:'Slate',color:'#475569'},{id:'amber',name:'Amber',color:'#925b10'}] as const;
 const [accent,setAccent]=useState(()=>{try{const saved=localStorage.getItem('wf-color-theme');return saved==='green'?'slate':saved==='rose'?'amber':palettes.some(p=>p.id===saved)?saved!:'teal';}catch{return 'teal';}});
 useEffect(()=>{const value=palettes.some(p=>p.id===accent)?accent:'teal';document.documentElement.dataset.accent=value;try{localStorage.setItem('wf-color-theme',value);}catch{}},[accent]);
 const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem('wf-sidebar-collapsed')==='1';}catch{return false;}});
 useEffect(()=>{try{localStorage.setItem('wf-sidebar-collapsed',collapsed?'1':'0');}catch{}},[collapsed]);
 const [words,setWords]=useState<Word[]|null>(null);
 const [loadFailed,setLoadFailed]=useState(false);
 const snapshot=useRef<Snapshot|null>(null);
 const [syncStatus,setSyncStatus]=useState('Loading');
 const deletionEffects=useRef(new Set<()=>void>());
 const pendingDeleteRef=useRef(new Set<Word>());
 const [pendingDeletes,setPendingDeletes]=useState<ReadonlySet<Word>>(()=>new Set());
 const deletionFailed=useRef(false);
 const deletionScope=useRef(0);
 const rowKeys=useRef(new WeakMap<Word,string>());
 useLayoutEffect(()=>{
  deletionScope.current++;
  return()=>{deletionScope.current++;deletionEffects.current.forEach(stop=>stop());deletionEffects.current.clear();};
 },[view,userId,reduceMotion]);

 const [undos,setUndos]=useState<({id:string;expires:number}&({kind:'single';word:Word;index:number;retained:Word|null}|{kind:'history';entries:ClearedHistoryEntry[]}))[]>([]);
 const [historyReset,setHistoryReset]=useState(0);
 const [historyClearing,setHistoryClearing]=useState(false);
 const historyScrollRef=useRef<HTMLDivElement>(null);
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
 const [remoteEpoch,setRemoteEpoch]=useState(0);
 useEffect(()=>()=>stopSpeech(),[]);

 useEffect(()=>{
   const current=++generation.current;
   setWords(null);setLoadFailed(false);snapshot.current=null;setError('');setBlocked(false);setBusy(false);locked.current=false;pendingDeleteRef.current.clear();setPendingDeletes(new Set());deletionFailed.current=false;setUndos([]);setHistoryClearing(false);setCloudBusy(false);syncing.current=false;
   const publish=(result:Snapshot)=>{if(generation.current!==current)return;snapshot.current=result;setWords(result.words);setSyncStatus(result.dirty?'Pending sync':'Saved locally');};
   async function start(){
    const cached=await loadLocal(userId);
    if(generation.current!==current)return;
    if(!cached){publish(await openWorkspace(userId));return;}
    // Cached vocabulary is usable immediately, even on a slow connection.
    publish(cached);
    if(cached.dirty||!navigator.onLine)return;
    try{
     const remote=await fetchCleanUpdate(cached);
     if(!remote||generation.current!==current)return;
     await serializeLocal(async()=>{
      // Never replace edits made while the network request was pending.
      if(generation.current!==current||snapshot.current?.version!==cached.version||locked.current)return;
      locked.current=true;setBusy(true);
      try{
       await storeLocal(remote,cached.version);
       if(generation.current!==current)return;
       publish(remote);setRemoteEpoch(n=>n+1);
      }finally{if(generation.current===current){locked.current=false;setBusy(false);}}
     });
    }catch{/* The cached collection remains available on network or cross-tab conflicts. */}
   }
   void start().catch(()=>{if(generation.current===current&&!snapshot.current){setLoadFailed(true);setError('Could not load vocabulary. Your data was not changed.');}});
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
  if(!snapshot.current||blocked||deletionFailed.current||pending.has(word)||(locked.current&&!pending.size))return;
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
   const removalResult=await serializeLocal(async()=>{
    if(generation.current!==current||deletionFailed.current)return null;
    const previous=snapshot.current;if(!previous)throw Error('Workspace unavailable');
    const removal=removeHistoryReference(previous.words,word);if(!removal)return null;
    const local=makeSnapshot(userId,removal.words,previous.revision,true);
    try{await storeLocal(local,previous.version);}catch(e){deletionFailed.current=true;throw e;}
    if(generation.current!==current)return null;
    snapshot.current=local;setSyncStatus('Pending sync');
    return removal;
   });
   await animation;
   if(generation.current!==current){clean();return;}
   if(!removalResult){clean();return;}
   const {index,retained}=removalResult;
   setWords(items=>items?.flatMap(item=>item!==word?[item]:retained?[retained]:[])??null);
   const now=Date.now();setUndoNow(now);
   setUndos(items=>[...items,{id:crypto.randomUUID(),kind:'single',word,index,retained,expires:now+5000}]);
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
 async function saveLiveTranslation(en:string,fa:string,previous:Word|null,memorize:boolean){
  const local=snapshot.current;
  if(!local||locked.current||blocked)return null;
  const update=upsertLiveTranslation(local.words,en,fa,previous,memorize);
  if(update.words===local.words)return {word:update.word,owned:update.owned};
  if(previous&&update.owned){const key=rowKeys.current.get(previous);if(key)rowKeys.current.set(update.word,key);}
  return await persist(update.words,'Translation saved.')?{word:update.word,owned:update.owned}:null;
 }
 async function toggleMemorize(word:Word){const local=snapshot.current;if(!local||locked.current||blocked||!local.words.includes(word))return;await persist(setMemorizeItem(local.words,word,!isMemorizeItem(word)),'Memorize updated.');}
 async function saveMemorizeReview(word:Word,review:Review){
  const local=snapshot.current;
  if(!local||locked.current||blocked||!local.words.includes(word))return false;
  const ok=await persist(local.words.map(item=>item===word?{...item,review}:item),'Review saved.');
  if(ok)recordActivity(userId,'review',review.interval>0);
  return ok;
 }
 async function restoreEntry(id:string){const local=snapshot.current;const item=undos.find(entry=>entry.id===id);if(!item||!local||locked.current||blocked||Date.now()>=item.expires)return;const next=item.kind==='history'?restoreClearedHistory(local.words,item.entries):restoreHistoryEntry(local.words,item.word,item.index,item.retained);if(await persist(next,'Restored.'))setUndos(items=>items.filter(entry=>entry.id!==id));}

 async function clearTranslationHistory(){
  const local=snapshot.current;if(!local||locked.current||blocked||!historyItems(local.words).length)return;
  stopSpeech();
  const current=generation.current,scroll=historyScrollRef.current;
  locked.current=true;setBusy(true);setError('');setHistoryClearing(true);
  let cancelMotion:()=>void=()=>{};
  // Reuse the single-row pixel dissolution in an overlapping, top-to-bottom
  // wave. Keep row geometry stable while the wave travels; delete in one write.
  const animation=new Promise<void>(resolve=>{
   if(reduceMotion||document.hidden||!scroll||!scroll.isConnected){resolve();return;}
   const bounds=scroll.getBoundingClientRect();
   const rows=Array.from(scroll.querySelectorAll<HTMLElement>('.wf-entry')).filter(row=>{
    const rect=row.getBoundingClientRect();return rect.bottom>bounds.top&&rect.top<bounds.bottom;
   }).slice(0,24);
   if(!rows.length){resolve();return;}
   const timing=historySweep(rows.length);
   const timers:ReturnType<typeof setTimeout>[]=[];
   const renderer=createHistoryDustRenderer(scroll);
   const fallback:Animation[]=[];
   const budget=Math.min(9000,Math.floor(32000/rows.length));
   let finished=false,cancelled=false,remaining=rows.length;
   const finish=()=>{if(finished)return;finished=true;resolve();};
   const completeRow=()=>{if(--remaining===0)finish();};
   const stopIfHidden=()=>{if(document.hidden)cancelMotion();};
   cancelMotion=()=>{
    if(cancelled)return;cancelled=true;
    timers.forEach(clearTimeout);renderer?.dispose();fallback.forEach(a=>a.cancel());
    rows.forEach(row=>{delete row.dataset.historyDissolved;row.removeAttribute('aria-hidden');});
    document.removeEventListener('visibilitychange',stopIfHidden);
    scroll.removeEventListener('scroll',cancelMotion);window.removeEventListener('resize',cancelMotion);
    deletionEffects.current.delete(cancelMotion);finish();
   };
   deletionEffects.current.add(cancelMotion);
   document.addEventListener('visibilitychange',stopIfHidden);
   scroll.addEventListener('scroll',cancelMotion,{passive:true});
   window.addEventListener('resize',cancelMotion,{passive:true});
   function dissolve(row:HTMLElement,duration:number){
    if(cancelled)return;
    if(!row.isConnected||!scroll?.isConnected){completeRow();return;}
    try{
     const dust=renderer?captureDust(row,scroll,budget,true):null;
     if(dust?.particles.length&&renderer){
      row.dataset.historyDissolved='true';row.setAttribute('aria-hidden','true');
      renderer.add(dust,duration,completeRow);
      return;
     }
    }catch{/* Fall back to a soft fade if a row cannot be captured. */}
    try{
     const fade=row.animate([{opacity:1},{opacity:0,transform:'translate3d(-8px,0,0)'}],{duration,easing:'ease-out',fill:'forwards'});
     fallback.push(fade);
     void fade.finished.then(completeRow,completeRow);
    }catch{row.dataset.historyDissolved='true';completeRow();}
   }
   rows.forEach((row,i)=>{
    const {delay,duration}=timing[i];
    if(delay===0)dissolve(row,duration);
    else timers.push(setTimeout(()=>dissolve(row,duration),delay));
   });
   timers.push(setTimeout(finish,Math.max(...timing.map(t=>t.delay+t.duration))+25));
  });
  try{
   const saved=await serializeLocal(async()=>{
    if(generation.current!==current)return null;
    const previous=snapshot.current;if(!previous)return null;
    const cleared=clearHistoryWithUndo(previous.words);
    const updated=makeSnapshot(userId,cleared.words,previous.revision,true);
    await storeLocal(updated,previous.version);
    if(generation.current!==current)return null;
    snapshot.current=updated;
    return {snapshot:updated,entries:cleared.entries};
   });
   await animation;
   if(generation.current!==current||!saved)return;
   setWords(saved.snapshot.words);setSyncStatus('Pending sync');setHistoryReset(n=>n+1);
   const now=Date.now();setUndoNow(now);
   setUndos(items=>[...items.filter(item=>item.expires>now),{id:crypto.randomUUID(),kind:'history',entries:saved.entries,expires:now+5000}]);
   if(scroll)scroll.scrollTop=0;
  }catch(e){
   if(generation.current===current){setBlocked(true);setError(e instanceof Error?e.message:'Could not clear history. Reload and try again.');}
  }finally{
   // Always release the visual effect, including if a write fails.
   cancelMotion();
   if(generation.current===current){locked.current=false;setBusy(false);setHistoryClearing(false);}
  }
 }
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
 const nav=[{id:'vocabulary',label:'Translate',Icon:BookOpen},{id:'learn',label:'Memorize',Icon:Brain},{id:'profile',label:'Profile',Icon:UserRound},{id:'settings',label:'Settings',Icon:Settings}] as const;
 const studyWords=useMemo(()=>memorizeItems(words??[]),[words]);
 const reviewCount=useReviewCount(studyWords);
 const memorizeLabel=view!=='learn'&&reviewCount>0?'Memorize, '+reviewCount+' items ready for review':'Memorize';
 const entries=useMemo(()=>view==='vocabulary'?historyItems(words??[]).map(word=>{let rowKey=rowKeys.current.get(word);if(!rowKey){rowKey=crypto.randomUUID();rowKeys.current.set(word,rowKey);}return {word,rowKey,kind:word.example?entryKind(word):undefined};}).sort((a,b)=>b.word.timestamp-a.word.timestamp):[],[words,view]);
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
 useEffect(()=>{pageRef.current?.scrollTo({top:0});},[view]);
 // Keep the collection subtree stable while typing or updating the undo countdown.
 const collectionList=useMemo(()=>view==='vocabulary'?(<div ref={historyScrollRef} className="wf-library-scroll" data-clearing={historyClearing} tabIndex={0} role="region" aria-label="Translation history">{words===null?(loadFailed?<div className="wf-empty"><button type="button" className="wf-action" onClick={()=>setReload(n=>n+1)}><RefreshCw size={16}/>Retry</button></div>:<div className="wf-list-placeholder" role="status" aria-label="Loading vocabulary">{[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>): <><ul className="wf-entry-list">{entries.map(({word,rowKey,kind})=><li key={rowKey} className="wf-entry">
 <div className="wf-entry-text"><div className="wf-entry-line wf-entry-english" dir="ltr"><PronounceButton text={word.en} onError={setError} label={"Pronounce "+word.en}/><button type="button" className="wf-entry-icon wf-entry-copy" data-copied={!!copied[rowKey+':en']} aria-label={(copied[rowKey+':en']?"Copied English: ":"Copy English: ")+word.en} onClick={()=>void copy(word.en,rowKey+':en')}>{copied[rowKey+':en']?<motion.span key="copied" initial={{opacity:0,scale:reduceMotion?1:.8}} animate={{opacity:1,scale:1}} transition={{duration:reduceMotion?0:.14}}><Check size={15}/></motion.span>:<Copy size={15}/>}</button><span className="wf-history-text" dir="ltr">{word.en}</span></div><div className="wf-entry-line wf-entry-persian" lang="fa" dir="ltr"><span className="wf-history-text" dir="rtl">{word.fa}</span><button type="button" className="wf-entry-icon wf-entry-copy" data-copied={!!copied[rowKey+':fa']} aria-label={(copied[rowKey+':fa']?"Copied Persian: ":"Copy Persian: ")+word.fa} onClick={()=>void copy(word.fa,rowKey+':fa')}>{copied[rowKey+':fa']?<motion.span key="copied" initial={{opacity:0,scale:reduceMotion?1:.8}} animate={{opacity:1,scale:1}} transition={{duration:reduceMotion?0:.14}}><Check size={15}/></motion.span>:<Copy size={15}/>}</button></div>{word.example&&kind==='word'&&<p className="wf-entry-example" dir="auto">{word.example}</p>}</div>
 <div className="wf-entry-actions" role="group" aria-label={"Actions for "+word.en}><button type="button" className="wf-entry-icon wf-entry-memorize" style={isMemorizeItem(word)?{color:"var(--accent)"}:undefined} aria-pressed={isMemorizeItem(word)} title={isMemorizeItem(word)?"Remove from Memorize":"Add to Memorize"} aria-label={(isMemorizeItem(word)?"Remove from Memorize: ":"Add to Memorize: ")+word.en} disabled={blocked||busy||pendingDeletes.has(word)} onClick={()=>void toggleMemorize(word)}>{isMemorizeItem(word)?<Check size={17}/>:<Plus size={17}/>}</button><button type="button" className="wf-entry-icon wf-entry-delete" title="Delete" aria-label={"Delete: "+word.en} disabled={blocked||pendingDeletes.has(word)||(busy&&!pendingDeletes.size)} onClick={e=>void deleteEntry(word,e.currentTarget.closest("li"))}><Trash2 size={17}/></button></div>
 </li>)}</ul>{entries.length===0&&<p className="wf-empty wf-collection-empty">Your translations appear here.</p>}</>}</div>):null,[view,words,entries,loadFailed,copied,busy,blocked,reduceMotion,userId,pendingDeletes,historyClearing]);
 return <div className="wf-workspace" data-sidebar-collapsed={collapsed&&!railHover} data-sidebar-pinned={ !collapsed }>
 <nav ref={railRef} aria-label="Learning views" className="wf-sidebar" id="wf-navigation" onPointerEnter={e=>{if(e.pointerType==='mouse'&&window.matchMedia('(hover:hover) and (min-width:761px)').matches)setRailHover(true);}} onPointerLeave={()=>setRailHover(false)} data-pointer-inside={railHover}><div className="wf-sidebar-top"><div className="wf-sidebar-brand"><img src="./icon.svg" alt="" width="34" height="34"/><span>WordFlow</span></div><button type="button" className="wf-sidebar-toggle" aria-label={collapsed?"Pin navigation":"Unpin navigation"} aria-pressed={!collapsed} aria-controls="wf-navigation" title={collapsed?"Pin navigation":"Unpin navigation"} onClick={e=>{setCollapsed(v=>!v);if(e.detail>0)e.currentTarget.blur();}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>{!collapsed&&<path d="M6 5h2v14H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" fill="currentColor" stroke="none"/>}</svg></button></div>{nav.map(({id,label,Icon})=><button key={id} type="button" aria-label={id==='learn'?memorizeLabel:label} title={id==='learn'?memorizeLabel:label} aria-current={view===id?'page':undefined} onClick={()=>{if(view!==id){stopSpeech();setView(id);}}} className={"wf-nav-button"+(id==='settings'?' wf-nav-settings':'')}><Icon size={20}/><span className="wf-nav-label">{label}</span>{id==='learn'&&view!=='learn'&&reviewCount>0&&<span className="wf-memorize-count" aria-hidden="true">{reviewCount}</span>}</button>)}<span ref={indicatorRef} className="wf-nav-active wf-nav-slider" aria-hidden="true"/></nav>
 <nav className="wf-mobile-nav" aria-label="Main navigation">{nav.map(({id,label,Icon})=><button key={id} type="button" aria-label={id==='learn'?memorizeLabel:label} aria-current={view===id?'page':undefined} onClick={()=>{if(view!==id){stopSpeech();setView(id);}}}><span className="wf-mobile-nav-icon"><Icon size={23} strokeWidth={view===id?2.15:1.75}/>{id==='learn'&&view!=='learn'&&reviewCount>0&&<span className="wf-memorize-count" aria-hidden="true">{reviewCount}</span>}</span><span className="wf-mobile-nav-label">{label}</span></button>)}</nav>
 <section className="wf-main" aria-labelledby="workspace-title">
 <div className="wf-toolbar"><div><h2 id="workspace-title">{view==='vocabulary'?<><span className="wf-desktop-workspace-title">Translate</span><span className="wf-mobile-workspace-title">Translate</span></>:nav.find(n=>n.id===view)?.label}</h2></div><img className="wf-mobile-brand" src="./icon.svg" alt="" width="32" height="32"/></div>
 <div className="wf-inline-feedback" aria-live="polite">{error&&<div role="alert" className="wf-inline-error"><span>{error}</span><button type="button" aria-label="Dismiss error" title="Dismiss" onClick={()=>setError('')}><X size={16}/></button></div>}</div>
 <motion.div ref={pageRef} key={view} className={"wf-page"+(view==="vocabulary"?" wf-vocabulary-page":view==="learn"?" wf-memorize-page":"")} initial={{opacity:.92}} animate={{opacity:1}} transition={{duration:.15,ease:"easeOut"}}>
 {words===null&&(view==='learn'||view==='profile')?<div className="wf-list-placeholder" role="status" aria-label="Loading vocabulary">{loadFailed?<button type="button" className="wf-action" onClick={()=>setReload(n=>n+1)}>Retry</button>:[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>:view==='learn'?<Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading Memorize">{[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>}><MemorizePanel key={reload+':'+remoteEpoch} words={studyWords} readyCount={reviewCount} disabled={busy||blocked} saveReview={saveMemorizeReview} onActivity={correct=>recordActivity(userId,'practice',correct)} onAdd={()=>{stopSpeech();setView('vocabulary');}} onError={setError}/></Suspense>: view==='profile'?<Suspense fallback={<div className="wf-list-placeholder" role="status" aria-label="Loading profile">{[0,1,2].map(i=><div className="wf-placeholder-row" key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>}><Profile user={user} words={studyWords}/></Suspense>:view==='settings'?<div className="wf-settings-grid">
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
 <Suspense fallback={<div className="wf-setting-row" aria-busy="true"><span className="wf-setting-symbol"><ShieldCheck size={21}/></span><div className="wf-setting-copy"><strong>Password & security</strong></div></div>}><PasswordSettings key={user.id} user={user}/></Suspense>
 <div className="wf-setting-row"><span className="wf-setting-symbol wf-setting-danger"><LogOut size={21}/></span><div className="wf-setting-copy"><strong>Sign out</strong></div><button type="button" className="wf-setting-action wf-setting-danger" disabled={busy||cloudBusy} onClick={()=>void signOut()}>Sign out<LogOut size={16}/></button></div>
 </motion.section>
 </div>:<>
 <LiveTranslator key={userId} historyReset={historyReset} words={words??[]} canSave={words!==null&&!blocked&&!busy} onSave={saveLiveTranslation} onCopy={copy} copied={copied} onError={setError}/>
 <section className="wf-panel wf-library-panel" aria-labelledby="wf-library-title" aria-busy={words===null&&!loadFailed}><div className="wf-library-heading wf-history-heading"><h3 id="wf-library-title">History</h3><button type="button" className="wf-history-clear" data-clearing={historyClearing} disabled={!entries.length||busy||blocked} title="Clear translation history; Memorize items stay saved" onClick={()=>void clearTranslationHistory()}><Trash2 size={15}/> Clear history</button></div>
 {collectionList}
 </section></>}
 </motion.div></section>{undos.length>0&&<div key="undo-stack" ref={undoStackRef} className="wf-undo-stack" data-expanded={undoOpen} data-stacked={undos.length>1} onPointerEnter={e=>{if(e.pointerType==='mouse')setUndoHover(true);}} onPointerLeave={()=>setUndoHover(false)} onPointerDown={e=>{if(e.pointerType!=='mouse'&&undos.length>1&&!(e.target as HTMLElement).closest('button'))setUndoExpanded(value=>!value);}} onFocusCapture={e=>{if(e.target.matches(':focus-visible'))setUndoKeyboard(true);}} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setUndoKeyboard(false);}} aria-label="Recently deleted items">
 <div className="wf-undo-stack-list" style={{'--undo-count':undos.length} as CSSProperties}>{undos.map((item,i)=>{const remaining=Math.max(0,Math.min(5000,item.expires-undoNow)),depth=undos.length-1-i,hidden=!undoOpen&&depth>0;return <motion.div key={item.id} className="wf-undo-toast wf-undo-stack-card" data-expires={item.expires} data-covered={hidden} style={{'--undo-depth':depth,zIndex:i+1} as CSSProperties} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:reduceMotion?0:.14}}>
 <div className="wf-undo-description"><span role="status">{item.kind==='history'?'History cleared':entryKind(item.word)==='sentence'?'Sentence deleted':'Word deleted'}</span></div>
 <button type="button" tabIndex={hidden?-1:0} disabled={hidden||busy||blocked} aria-label={item.kind==='history'?'Undo clearing history':"Undo deletion of "+item.word.en} onClick={()=>void restoreEntry(item.id)}>Undo</button>
 <span className="wf-undo-count" aria-hidden="true"><svg viewBox="0 0 28 28" className="wf-undo-ring"><circle cx="14" cy="14" r="11" className="wf-undo-ring-bg"/><circle cx="14" cy="14" r="11" pathLength="1" strokeDasharray="1" strokeDashoffset={1-remaining/5000} className="wf-undo-ring-fg"/></svg><span>{Math.ceil(remaining/1000)}</span></span>

 </motion.div>;})}</div>
 
 </div>}</div>;
}
