import {memo,useId,useSyncExternalStore,useState,useEffect,useLayoutEffect,useCallback} from 'react';
import {Volume2,LoaderCircle,RefreshCw} from 'lucide-react';
import {getSpeechState,subscribeSpeech,speakEnglish,speakHistory,speakPersian,stopSpeechForOwner} from '../../services/speech';
export const PronounceButton=memo(function PronounceButton({text,label,showLabel=false,preferRecorded=true,history=false,language='en'}:{text:string;onError:(message:string)=>void;label?:string;showLabel?:boolean;preferRecorded?:boolean;history?:boolean;language?:'en'|'fa'}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>{setFailed(false);},[text,language]);
 const id=useId();
 // Release old card audio before the next card can receive an interaction.
 useLayoutEffect(()=>()=>stopSpeechForOwner(id),[id,text,language]);
 const getPhase=useCallback(()=>{const state=getSpeechState();return state.owner===id?state.phase:'idle';},[id]);
 const phase=useSyncExternalStore(subscribeSpeech,getPhase);
 const title=phase==='loading'?'Preparing audio':phase==='playing'?'Replay pronunciation':failed?(language==='fa'?'Retry Persian audio — a Persian voice may be required on this device':'Retry pronunciation'):label??'Pronounce';
 return <button type="button" className="wf-action wf-pronounce" data-label={showLabel} data-phase={phase} data-failed={failed} aria-label={title} title={title} aria-busy={phase==='loading'} disabled={!text.trim()} onClick={event=>{event.preventDefault();event.stopPropagation();setFailed(false);if(history)speakHistory(text,()=>setFailed(true),id,language);else if(language==='fa')speakPersian(text,()=>setFailed(true),id);else speakEnglish(text,()=>{setFailed(true);},id,preferRecorded);}}>
 {phase==='loading'?<LoaderCircle size={18} className="wf-pronounce-spinner"/>:phase==='playing'?<Volume2 size={18} className="wf-pronounce-wave"/>:failed?<RefreshCw size={18}/>:<Volume2 size={18}/>}
 {showLabel&&<span>{phase==='loading'?'Preparing…':phase==='playing'?'Replay pronunciation' :failed?'Retry pronunciation':'Play pronunciation'}</span>}
 </button>;
});
