import {memo,useId,useSyncExternalStore,useState,useEffect,useCallback} from 'react';
import {Volume2,LoaderCircle} from 'lucide-react';
import {getSpeechState,subscribeSpeech,speakEnglish,stopSpeech} from '../../services/speech';
export const PronounceButton=memo(function PronounceButton({text,label,showLabel=false}:{text:string;onError:(message:string)=>void;label?:string;showLabel?:boolean}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>{setFailed(false);},[text]);
 const id=useId();
 useEffect(()=>()=>{if(getSpeechState().owner===id)stopSpeech();},[id,text]);
 const getPhase=useCallback(()=>{const state=getSpeechState();return state.owner===id?state.phase:'idle';},[id]);
 const phase=useSyncExternalStore(subscribeSpeech,getPhase);
 const title=phase==='loading'?'Preparing audio':phase==='playing'?'Replay pronunciation':failed?'Retry pronunciation':label??'Pronounce';
 return <button type="button" className="wf-action wf-pronounce" data-phase={phase} data-failed={failed} aria-label={title} title={title} aria-busy={phase==='loading'} onClick={event=>{event.preventDefault();event.stopPropagation();setFailed(false);speakEnglish(text,()=>{setFailed(true);},id);}}>
 {phase==='loading'?<LoaderCircle size={18} className="wf-pronounce-spinner"/>:phase==='playing'?<Volume2 size={18} className="wf-pronounce-wave"/>:<Volume2 size={18}/>}
 {showLabel&&<span>{phase==='loading'?'Preparing…':phase==='playing'?'Replay pronunciation' :failed?'Retry pronunciation':'Play pronunciation'}</span>}
 </button>;
});
