import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeftRight,Check,Copy,Plus,RefreshCw,Mic} from 'lucide-react';
import type {Word} from '../../domain';
import {isMemorizeItem,canMemorize} from '../../domain';
import {TRANSLATION_LIMIT,savedTranslation,translate,translationDisplay,hasUntranslatedLine,inputLanguage,switchTranslationDirection,updateTranslationDrafts,acceptsDictationResult,oppositeLanguage as opposite,type Language,type TranslationResult} from '../../services/translation';
import {singleWordKey,localWordMeanings,preferredWordMeaning,alternativeMeanings,fetchWordMeanings} from '../../services/wordMeanings';
import {PronounceButton} from '../learning/PronounceButton';
import {stopSpeech} from '../../services/speech';
import {useVoiceInput} from './useVoiceInput';
type Pair={en:string;fa:string};
type Saved={word:Word;owned:boolean};
type Props={historyReset:number;words:Word[];canSave:boolean;onSave:(en:string,fa:string,previous:Word|null,memorize:boolean)=>Promise<Saved|null>;onCopy:(text:string,key:string)=>Promise<void>;copied:Record<string,number>;onError:(message:string)=>void};
export function LiveTranslator({historyReset,words,canSave,onSave,onCopy,copied,onError}:Props){
 const [source,setSource]=useState<Language>('en');
 const [text,setText]=useState('');
 const [result,setResult]=useState<TranslationResult|null>(null);
 const [status,setStatus]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [retry,setRetry]=useState(0);
 const [dictionary,setDictionary]=useState<{key:string;values:readonly string[]}|null>(null);
 const [composing,setComposing]=useState(false);
 const [saving,setSaving]=useState(false);
 const [focusedPane,setFocusedPane]=useState<Language|null>(null);
 const selectedPane=source;
 const languageDrafts=useRef<Record<Language,string>>({en:'',fa:''});
 const pendingFocus=useRef<{language:Language;caret:number}|null>(null);
 const lastSaved=useRef(''),session=useRef(0),revision=useRef(0),editorGeneration=useRef(0),lock=useRef(false);
 const wordsRef=useRef(words),saveRef=useRef(onSave);
 wordsRef.current=words;saveRef.current=onSave;
 const englishRef=useRef<HTMLTextAreaElement>(null),persianRef=useRef<HTMLTextAreaElement>(null);
 const panelsRef=useRef<HTMLDivElement>(null);
 const clean=text.trim();
 const displayed=translationDisplay(result,source,text);
 const visible=status==='error'&&!displayed.current?'':displayed.visible;
 const valid=displayed.current;
 const wordKey=singleWordKey(text,source);
 const dictionaryKey=wordKey?source+':'+wordKey:'';
 const localMeanings=localWordMeanings(text,source);
 const alternatives=alternativeMeanings(text,source,valid,localMeanings.length?localMeanings:dictionary?.key===dictionaryKey?dictionary.values:[]);
 const unverified=status==='ready'&&result?.source===source&&result.text===clean&&hasUntranslatedLine(source,clean,result.value);
 const pair:Pair=source==='en'?{en:text,fa:valid}:{en:valid,fa:text};
 const key=valid?JSON.stringify([pair.en.trim(),pair.fa.trim()]):'';
 const existing=valid?words.find(w=>w.en===pair.en.trim()&&w.fa===pair.fa.trim()):undefined;
 const eligible=!!key&&canMemorize(pair.en,pair.fa);
 const memorized=eligible&&!!existing&&isMemorizeItem(existing);
 const voice=useVoiceInput((language,transcript)=>{edit(language,transcript,false);});
 const latest=useRef({source,clean,result,composing});latest.current={source,clean,result,composing};
 const saveState=useRef({key,canSave,historyReset,dictating:false});saveState.current={key,canSave,historyReset,dictating:voice.listening!==null};
 const dictating=voice.listening!==null;
 useEffect(()=>{
  if(!dictionaryKey||!valid||dictating||composing||localMeanings.length)return;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),4000);
  void fetchWordMeanings(text,source,controller.signal).then(values=>{if(!controller.signal.aborted)setDictionary({key:dictionaryKey,values});}).finally(()=>clearTimeout(timer));
  return()=>{clearTimeout(timer);controller.abort();};
 },[dictionaryKey,valid,dictating,composing,retry]);
 const focusState=useRef({selectedPane,dictating,composing});focusState.current={selectedPane,dictating,composing};
 // Restore the active language input when entering Translate or returning
 // from another browser tab/window. Do not steal focus during dictation,
 // IME composition, or ordinary interactions within the page.
 useEffect(()=>{
  const desktop=()=>window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  let frame=0;
  function restore(){
   cancelAnimationFrame(frame);
   if(!desktop()||document.visibilityState!=='visible'||!document.hasFocus())return;
   frame=requestAnimationFrame(()=>{
    const state=focusState.current;
    if(document.visibilityState!=='visible'||!document.hasFocus()||state.dictating||state.composing)return;
    const active=document.activeElement;
    if(active===englishRef.current||active===persianRef.current)return;
    const input=state.selectedPane==='en'?englishRef.current:persianRef.current;
    if(input?.isConnected)input.focus({preventScroll:true});
   });
  }
  function cancel(){cancelAnimationFrame(frame);}
  restore();
  window.addEventListener('focus',restore);
  window.addEventListener('pageshow',restore);
  document.addEventListener('visibilitychange',restore);
  document.addEventListener('pointerdown',cancel,true);
  return()=>{cancel();window.removeEventListener('focus',restore);window.removeEventListener('pageshow',restore);document.removeEventListener('visibilitychange',restore);document.removeEventListener('pointerdown',cancel,true);};
 },[]);
 // Animate only an explicit change of the selected mobile input, not typing or sync.
 const previousPane=useRef(selectedPane);
 useLayoutEffect(()=>{
  const changed=previousPane.current!==selectedPane;previousPane.current=selectedPane;
  if(!changed||!window.matchMedia('(max-width:760px)').matches||window.matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const panels=panelsRef.current;
  if(!panels)return;
  const animations=Array.from(panels.querySelectorAll<HTMLElement>('.wf-live-pane')).map(pane=>{
   const offset=pane.dataset.language===selectedPane?5:-5;
   return pane.animate([{transform:'translateY('+offset+'px)',opacity:.92},{transform:'translateY(0)',opacity:1}],{duration:150,easing:'ease-out'});
  });
  return()=>animations.forEach(animation=>animation.cancel());
 },[selectedPane]);
 const wasDictating=useRef(false);
 // During dictation allow an in-flight translation to finish; otherwise
 // continuous interim recognition can starve the output indefinitely.
 useEffect(()=>{
  const language=voice.listening;if(!language)return;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined,lastRequested='',lastGeneration=-1;
  async function tick(){
   if(controller.signal.aborted)return;
   const input=latest.current;
   if(input.source===language&&input.clean&&!input.composing&&(input.clean!==lastRequested||lastGeneration!==editorGeneration.current)){
    const requested=input.clean,requestedGeneration=editorGeneration.current;lastRequested=requested;lastGeneration=requestedGeneration;
    try{
     const value=preferredWordMeaning(requested,language!)??savedTranslation(wordsRef.current,requested,language!)??await translate(requested,language!,opposite(language!),controller.signal);
     if(controller.signal.aborted)return;
     if(acceptsDictationResult(requestedGeneration,editorGeneration.current,language!,latest.current.source,latest.current.clean)){
      setResult({source:language!,text:requested,value});
      setStatus(latest.current.clean===requested?'ready':'loading');
     }
    }catch{if(!controller.signal.aborted&&acceptsDictationResult(requestedGeneration,editorGeneration.current,language!,latest.current.source,latest.current.clean)&&latest.current.clean===requested){lastRequested='';setStatus('error');}}
   }
   if(!controller.signal.aborted)timer=setTimeout(()=>void tick(),180);
  }
  void tick();
  return()=>{clearTimeout(timer);controller.abort();};
 },[voice.listening,retry]);
 useLayoutEffect(()=>{session.current++;lastSaved.current=key;},[historyReset]);
 useEffect(()=>{
  const current=++revision.current;
  if(dictating){wasDictating.current=true;return;}
  const finalDictation=wasDictating.current;wasDictating.current=false;
  if(!clean||composing){setStatus('idle');return;}
  const controller=new AbortController();
  const previous=latest.current.result;
  if(previous?.source===source&&previous.text===clean&&translationDisplay(previous,source,clean).current){setStatus('ready');return;}
  const cached=preferredWordMeaning(text,source)??savedTranslation(wordsRef.current,clean,source);
  if(cached){setResult({source,text:clean,value:cached});setStatus('ready');return;}
  setStatus('loading');
  const timer=setTimeout(()=>{
   void translate(clean,source,opposite(source),controller.signal).then(value=>{
    if(!controller.signal.aborted&&revision.current===current){setResult({source,text:clean,value});setStatus('ready');}
   }).catch(()=>{if(!controller.signal.aborted&&revision.current===current)setStatus('error');});
  },finalDictation?0:350);
  return()=>{clearTimeout(timer);controller.abort();};
 },[clean,source,retry,composing,dictating]);
 // Grow to the full text, including line breaks and wrapping. Desktop panes
 // share the larger height; stacked mobile panes size independently.
 useLayoutEffect(()=>{
  const panels=panelsRef.current,en=englishRef.current,fa=persianRef.current;if(!panels||!en||!fa)return;
  let mounted=true;
  function measure(){
   if(!mounted||!en||!fa||!panels)return;
   for(const box of [en,fa])box.style.height='0px';
   const heights=[en,fa].map(box=>Math.max(box.scrollHeight,box.parentElement?.querySelector<HTMLElement>('.wf-live-text-mirror')?.scrollHeight??0,parseFloat(getComputedStyle(box).minHeight)||0));
   const stacked=getComputedStyle(panels).gridTemplateColumns.split(' ').length===1;
   [en,fa].forEach((box,i)=>{box.style.height=Math.ceil(stacked?heights[i]:Math.max(...heights))+'px';box.scrollTop=0;});
  }
  measure();
  let previousWidth=panels.clientWidth;
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{if(panels.clientWidth!==previousWidth){previousWidth=panels.clientWidth;measure();}});
  observer?.observe(panels);
  void document.fonts?.ready.then(measure);
  return()=>{mounted=false;observer?.disconnect();};
 },[text,visible,status,focusedPane,source]);
 useLayoutEffect(()=>{
  const pending=pendingFocus.current;if(!pending||pending.language!==source)return;
  pendingFocus.current=null;
  const field=source==='en'?englishRef.current:persianRef.current;
  if(field){field.focus({preventScroll:true});field.setSelectionRange(pending.caret,pending.caret);}
 },[source,text]);
 function edit(language:Language,value:string,detect=true){
  const next=value.slice(0,TRANSLATION_LIMIT);
  const actual=detect?inputLanguage(next,language):language;
  if(actual!==language){
   const field=language==='en'?englishRef.current:persianRef.current;
   if(document.activeElement===field)pendingFocus.current={language:actual,caret:Math.min(field?.selectionStart??next.length,next.length)};
  }
  language=actual;
  const nextClean=next.trim();
  languageDrafts.current=updateTranslationDrafts(languageDrafts.current,language,next);
  // Whitespace-only input is an explicit clear, even if already empty.
  if(!nextClean){
   revision.current++;editorGeneration.current++;session.current++;
   lastSaved.current='';pendingFocus.current=null;
   latest.current={source:language,clean:'',result:null,composing:false};
   saveState.current={...saveState.current,key:''};
   setResult(null);setSource(language);setText(next);setStatus('idle');return;
  }
  // Whitespace edits do not invalidate an otherwise identical request.
  if(language===source&&nextClean===clean){setText(next);return;}
  revision.current++;
  if(language!==source){editorGeneration.current++;setResult(null);}
  latest.current={source:language,clean:nextClean,result:language===source?result:null,composing};
  saveState.current={...saveState.current,key:''};
  setSource(language);setText(next);setStatus('loading');
 }
 function focus(language:Language){(language==='en'?englishRef:persianRef).current?.focus({preventScroll:true});}
 function selectLanguage(next:Language){
  voice.cancel();
  if(next===source){focus(next);return;}
  if(valid&&valid.length>TRANSLATION_LIMIT){onError('The translated text exceeds the '+TRANSLATION_LIMIT+' character input limit. Shorten it before switching languages.');return;}
  const changed=switchTranslationDirection(source,text,result,next,languageDrafts.current[next]);
  revision.current++;editorGeneration.current++;
  // Empty input cannot revive either draft, even across repeated swaps.
  languageDrafts.current=updateTranslationDrafts(languageDrafts.current,source,text);
  if(changed.text.trim())languageDrafts.current=updateTranslationDrafts(languageDrafts.current,next,changed.text);
  latest.current={source:changed.source,clean:changed.text.trim(),result:changed.result,composing:false};
  if(!changed.result)saveState.current={...saveState.current,key:''};
  if(!changed.result){session.current++;lastSaved.current='';}
  pendingFocus.current={language:next,caret:changed.text.length};
  setSource(changed.source);setText(changed.text);setResult(changed.result);
  setStatus(changed.result?'ready':changed.text.trim()?'loading':'idle');
 }
 function swap(){selectLanguage(opposite(source));}
 async function save(memorize=false){
  if(!key||saveState.current.key!==key||!saveState.current.canSave||saveState.current.dictating||lock.current||(memorize&&!eligible)||(!memorize&&lastSaved.current===key))return;
  const current=session.current;lock.current=true;setSaving(true);
  try{
   const saved=await saveRef.current(pair.en,pair.fa,null,memorize);
   if(saved&&session.current===current){lastSaved.current=key;}
  }catch{onError('Could not save translation. Try again.');}
  finally{lock.current=false;setSaving(false);}
 }
 // Save a settled translation as an independent history record. Subsequent
 // edits may add a new pair but cannot mutate the previous saved pair.
 useEffect(()=>{
  if(!key||!canSave||saving||voice.listening||lastSaved.current===key)return;
  const scheduledRevision=revision.current,scheduledHistory=historyReset;
  const timer=setTimeout(()=>{if(revision.current===scheduledRevision&&saveState.current.historyReset===scheduledHistory&&saveState.current.key===key)void save();},1200);
  return()=>clearTimeout(timer);
 },[key,canSave,saving,historyReset,voice.listening]);
 return <section className="wf-panel wf-translator wf-live-translator" data-input-focused={focusedPane!==null} aria-label="Live translation">
  <div className="wf-live-language-bar">
   {(['en','fa'] as const).map(language=>{
    const active=selectedPane===language;
    const name=language==='en'?'English':'دری';
    return <button key={language} type="button" className="wf-language-select" data-language={language} aria-pressed={active} lang={language==='fa'?'fa-AF':'en'} aria-label={language==='en'?(active?'English, input language':'English, translation language. Select to type in English.'):(active?'دری، زبان ورودی':'دری، زبان ترجمه. برای وارد کردن متن دری انتخاب کنید.')} onClick={()=>selectLanguage(language)}>
     <span className="wf-live-language-name">{name}</span>
    </button>;
   })}
   <button type="button" className="wf-live-icon wf-live-swap" aria-label="Switch translation direction" title="Switch language" onClick={swap}><ArrowLeftRight size={20}/></button>
  </div>
  <div ref={panelsRef} className="wf-live-panels">
   {(['en','fa'] as const).map(language=>{
    const active=source===language,content=active?text:visible,name=language==='en'?'English':'Dari',copyKey='live:'+language;
    // The ellipsis is presentation only: copy, speech and history use content.
    // Remove it when the output is focused so editing never includes the dots.
    const pending=!active&&status==='loading';
    const animateDots=pending&&focusedPane!==language;
    return <div className="wf-live-pane" key={language} data-language={language} data-selected={selectedPane===language} data-source={active} data-voice={voice.listening===language} onClick={event=>{
     // Selecting a pane uses the exact same direction-switch logic as the
     // language header and swap button; action buttons keep their own behavior.
     if(event.button!==0||!(event.target instanceof Element)||event.target.closest('button,a,[role="button"],.wf-live-meanings'))return;
     if(!active){selectLanguage(language);return;}
     // Do not reset the caret or cancel dictation on an already active field.
     if(!event.target.closest('textarea'))focus(language);
    }}>
     <div className="wf-live-pane-label" aria-hidden="true" lang={language==='fa'?'fa-AF':'en'} dir={language==='fa'?'rtl':'ltr'}><span>{language==='en'?'English':'دری'}</span></div>
     <div className="wf-live-text-wrap" data-pending={animateDots}>
     {animateDots&&<div className="wf-live-text-mirror" lang={language==='fa'?'fa-AF':'en'} dir={language==='fa'?'rtl':'ltr'} aria-hidden="true">{content}<span className="wf-translation-dots"><i>.</i><i>.</i><i>.</i></span></div>}
     <textarea ref={language==='en'?englishRef:persianRef} lang={language==='fa'?'fa-AF':'en'} dir={language==='fa'?'rtl':'ltr'} aria-label={language==='en'?(active?'English input':'English translation'):(active?'متن ورودی دری':'ترجمه دری')} aria-busy={!active&&status==='loading'} placeholder={selectedPane===language?(language==='en'?'Enter English text':'متن دری را وارد کنید'):(status==='loading'?'':language==='en'?'English translation':'ترجمه دری')} value={content} onFocus={()=>setFocusedPane(language)} onBlur={()=>setFocusedPane(current=>current===language?null:current)} onChange={e=>{voice.cancel();edit(language,e.target.value,!composing);}} onCompositionStart={()=>setComposing(true)} onCompositionEnd={e=>{setComposing(false);edit(language,e.currentTarget.value);}} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&key){e.preventDefault();void save();}}} maxLength={TRANSLATION_LIMIT} spellCheck={active} autoCorrect="off"/></div>
     {!active&&status==='ready'&&!dictating&&!composing&&alternatives.length>0&&<div className="wf-live-meanings" lang={language==='fa'?'fa-AF':'en'} dir={language==='fa'?'rtl':'ltr'} aria-label={language==='fa'?'معنی‌های دیگر':'Other meanings'}><span className="wf-live-meanings-label">{language==='fa'?'معنی‌های دیگر':'Other meanings'}</span><span className="wf-live-meanings-values">{alternatives.join(language==='fa'?'، ':' · ')}</span></div>}
     <div className="wf-live-actions">
      <div className="wf-live-action-group"><button type="button" className="wf-live-icon wf-voice-input" data-listening={voice.listening===language} aria-pressed={voice.listening===language} disabled={voice.listening===language&&voice.phase==='stopping'} aria-label={voice.listening===language?'Stop voice input':'Voice input in '+name} title={voice.supported?'Voice input in '+name:'Voice input not supported in this browser'} onClick={()=>{stopSpeech();voice.toggle(language);}}>{voice.listening===language&&voice.phase!=='stopping'?<span ref={voice.meterRef} className="wf-voice-meter" data-phase={voice.phase} aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i}/>)}</span>:<Mic size={18}/>}</button>{language==='en'&&!voice.listening&&content.trim()&&<PronounceButton text={content} label="Pronounce English" onError={onError}/>}
       {content.trim()&&<button type="button" className="wf-live-icon" aria-label={'Copy '+name} title={'Copy '+name} onClick={()=>void onCopy(content,copyKey)}>{copied[copyKey]?<Check size={18}/>:<Copy size={18}/>}</button>}
      </div>
      {selectedPane===language?<span className="wf-live-counter">{content.length}/{TRANSLATION_LIMIT}</span>:<div className="wf-live-result-meta">
       {status==='loading'&&<span className="sr-only" role="status">Translation updating</span>}
       {(status==='error'||unverified)&&<div className="wf-live-status" role="status"><button type="button" className="wf-live-text-action" aria-label="Retry translation" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={14}/> Retry</button></div>}
       {eligible&&<button type="button" className="wf-live-add" disabled={!canSave||saving||memorized||!!voice.listening} onClick={()=>void save(true)} aria-pressed={memorized} aria-label={memorized?'Added to Memorize':'Add to Memorize'}>{memorized?<Check size={17}/>:<Plus size={17}/>}<span>{memorized?'Added':'Memorize'}</span></button>}
      </div>}
     </div>
    </div>;
   })}
  </div>
  <span className="sr-only" role="status">{voice.listening?(voice.phase==='starting'?'Starting microphone':voice.phase==='stopping'?'Finishing voice input':'Listening'):''}</span>
  {voice.error&&<div className="wf-voice-status" role="status">{voice.error}</div>}
 </section>;
}
