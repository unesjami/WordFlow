import type { Word } from '../../domain';
import {classifyText,isMemorizeItem,canMemorize} from '../../domain';
const norm=(s:string)=>s.trim().normalize('NFKC').toLocaleLowerCase();
export function searchWords(words:Word[],query:string){const q=norm(query);return words.map((word,index)=>({word,index})).filter(({word})=>[word.en,word.fa,...(word.tags??[])].some(value=>norm(value).includes(q)));}
export function saveWord(words:Word[],en:string,fa:string,index:number|null=null,kind?:Word['kind']):Word[]{en=en.trim();fa=fa.trim();if(!en||!fa)throw new Error('Both languages are required.');if(index!==null&&(!Number.isInteger(index)||index<0||index>=words.length))throw new Error('Word no longer exists.');if(index===null)return [...words,{en,fa,kept:false,memorize:false,timestamp:Date.now(),kind:kind??classifyText(en)}];return words.map((w,i)=>i===index?{...w,en,fa}:w);}
export function removeWord(words:Word[],index:number):Word[]{if(!Number.isInteger(index)||index<0||index>=words.length)throw new Error('Word no longer exists.');return words.filter((_,i)=>i!==index);}

// The displayed word reference stays stable across earlier queued removals,
// even for two entries with identical text and timestamps.
export function removeWordReference(words:Word[],word:Word):{words:Word[];index:number}|null{const index=words.indexOf(word);return index<0?null:{words:removeWord(words,index),index};}

export function setMemorizeItem(words:Word[],word:Word,memorize:boolean):Word[]{if(memorize&&!canMemorize(word.en,word.fa))return words;return words.map(item=>item===word?{...item,memorize}:item);}

// Coalesce intermediate results from one live draft. Never overwrite an
// existing history item or any item that has been selected for learning.
export function upsertLiveTranslation(words:Word[],en:string,fa:string,previous:Word|null,memorize=false):{words:Word[];word:Word;owned:boolean}{
 en=en.trim();fa=fa.trim();if(!en||!fa)throw Error('Both languages are required.');
 memorize=memorize&&canMemorize(en,fa);
 const existing=words.find(w=>w.en===en&&w.fa===fa);
 if(existing){
  if(existing.historyHidden||(memorize&&!isMemorizeItem(existing))){const word={...existing,historyHidden:false,memorize:memorize||isMemorizeItem(existing)};return {words:words.map(w=>w===existing?word:w),word,owned:false};}
  return {words,word:existing,owned:existing===previous&&!isMemorizeItem(existing)};
 }
 if(previous&&words.includes(previous)&&!previous.historyHidden&&!isMemorizeItem(previous)&&!previous.review){
  const word={...previous,en,fa,kind:classifyText(en),memorize};
  return {words:words.map(w=>w===previous?word:w),word,owned:!memorize};
 }
 const word:Word={en,fa,kept:false,memorize,timestamp:Date.now(),kind:classifyText(en)};
 return {words:[...words,word],word,owned:!memorize};
}

export function historyItems(words:readonly Word[]):Word[]{return words.filter(w=>!w.historyHidden);}
export function clearHistory(words:Word[]):Word[]{return words.filter(w=>isMemorizeItem(w)||!!w.review).map(w=>w.historyHidden?w:{...w,historyHidden:true});}
export function removeHistoryReference(words:Word[],word:Word){
 const index=words.indexOf(word);if(index<0||word.historyHidden)return null;
 const retained=isMemorizeItem(word)||word.review?{...word,historyHidden:true}:null;
 return {index,retained,words:retained?words.map(w=>w===word?retained:w):removeWord(words,index)};
}
export function restoreHistoryEntry(words:Word[],word:Word,index:number,retained:Word|null){
 if(retained){
  const exact=words.indexOf(retained);
  const matches=words.filter(w=>w.historyHidden&&w.timestamp===retained.timestamp&&w.en===retained.en&&w.fa===retained.fa);
  const target=exact>=0?retained:matches.length===1?matches[0]:null;
  if(target)return words.map(w=>w===target?{...w,historyHidden:false}:w);
  return words;
 }
 const next=[...words];next.splice(Math.min(index,next.length),0,word);return next;
}

export type ClearedHistoryEntry={word:Word;index:number;retained:Word|null};
// Keep a reference to each retained learning record, plus the original position
// of every visible history entry. Previously hidden items are not restored.
export function clearHistoryWithUndo(words:Word[]){
 const entries:ClearedHistoryEntry[]=[],next:Word[]=[];
 words.forEach((word,index)=>{
  const keep=isMemorizeItem(word)||!!word.review;
  const retained=keep?(word.historyHidden?word:{...word,historyHidden:true}):null;
  if(retained)next.push(retained);
  if(!word.historyHidden)entries.push({word,index,retained});
 });
 return {words:next,entries};
}
export function restoreClearedHistory(words:Word[],entries:readonly ClearedHistoryEntry[]):Word[]{
 const next=[...words],used=new Set<Word>();
 // Match references first, then immutable content identity. Keep the latest
 // review and enrollment data rather than restoring an old workspace snapshot.
 for(const {word,index,retained} of entries){
  let i=retained?next.indexOf(retained):-1;
  if(i<0||used.has(next[i]))i=next.findIndex(w=>!used.has(w)&&w.timestamp===word.timestamp&&w.en===word.en&&w.fa===word.fa);
  if(i>=0){
   const current=next[i];
   const restored=current.historyHidden?{...current,historyHidden:false}:current;
   next[i]=restored;used.add(restored);
  }else{
   const restored={...word,historyHidden:false};next.splice(Math.min(index,next.length),0,restored);used.add(restored);
  }
 }
 return next;
}
// The next row starts while the preceding one is still dissolving.
// A mild ease-in of the wave speed prevents separate starts or pauses.
export function historySweep(count:number){
 const n=Math.max(0,Math.floor(count));
 if(!n)return [];
 if(n===1)return [{delay:0,duration:520}];
 const span=Math.min(630,(n-1)*105);
 return Array.from({length:n},(_,i)=>{
  const p=i/(n-1);
  return {delay:Math.round(span*(1.3*p-.3*p*p)),duration:Math.round(520-110*p)};
 });
}
