import {useEffect,useMemo,useState} from 'react';
import {reviewAvailability,type Word} from '../../domain';

// Schedule only the next actual review deadline, rather than polling the app.
export function useReviewCount(words:readonly Word[]):number{
 const [clock,setClock]=useState(()=>Date.now());
 const count=useMemo(()=>reviewAvailability(words,Math.max(clock,Date.now())).count,[words,clock]);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{
   if(timer!==undefined)clearTimeout(timer);
   const now=Date.now();
   setClock(now);
   const {nextDue}=reviewAvailability(words,now);
   if(nextDue!==null)timer=setTimeout(refresh,Math.min(2147483647,Math.max(1,nextDue-now)));
  };
  refresh();
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return()=>{if(timer!==undefined)clearTimeout(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[words]);
 return count;
}
