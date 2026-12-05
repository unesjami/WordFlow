import type { Word } from '../../domain';
import {classifyText,isMemorizeItem} from '../../domain';
const norm=(s:string)=>s.trim().normalize('NFKC').toLocaleLowerCase();
export function searchWords(words:Word[],query:string){const q=norm(query);return words.map((word,index)=>({word,index})).filter(({word})=>[word.en,word.fa,...(word.tags??[])].some(value=>norm(value).includes(q)));}
export function saveWord(words:Word[],en:string,fa:string,index:number|null=null,kind?:Word['kind']):Word[]{en=en.trim();fa=fa.trim();if(!en||!fa)throw new Error('Both languages are required.');if(index!==null&&(!Number.isInteger(index)||index<0||index>=words.length))throw new Error('Word no longer exists.');if(index===null)return [...words,{en,fa,kept:false,memorize:false,timestamp:Date.now(),kind:kind??classifyText(en)}];return words.map((w,i)=>i===index?{...w,en,fa}:w);}
export function removeWord(words:Word[],index:number):Word[]{if(!Number.isInteger(index)||index<0||index>=words.length)throw new Error('Word no longer exists.');return words.filter((_,i)=>i!==index);}

// The displayed word reference stays stable across earlier queued removals,
// even for two entries with identical text and timestamps.
export function removeWordReference(words:Word[],word:Word):{words:Word[];index:number}|null{const index=words.indexOf(word);return index<0?null:{words:removeWord(words,index),index};}

export function setMemorizeItem(words:Word[],word:Word,memorize:boolean):Word[]{return words.map(item=>item===word?{...item,memorize}:item);}

// Coalesce intermediate results from one live draft. Never overwrite an
// existing history item or any item that has been selected for learning.
export function upsertLiveTranslation(words:Word[],en:string,fa:string,previous:Word|null,memorize=false):{words:Word[];word:Word;owned:boolean}{
 en=en.trim();fa=fa.trim();if(!en||!fa)throw Error('Both languages are required.');
 const existing=words.find(w=>w.en===en&&w.fa===fa);
 if(existing){
  if(memorize&&!isMemorizeItem(existing)){const word={...existing,memorize:true};return {words:words.map(w=>w===existing?word:w),word,owned:false};}
  return {words,word:existing,owned:existing===previous&&!isMemorizeItem(existing)};
 }
 if(previous&&words.includes(previous)&&!isMemorizeItem(previous)&&!previous.review){
  const word={...previous,en,fa,kind:classifyText(en),memorize};
  return {words:words.map(w=>w===previous?word:w),word,owned:!memorize};
 }
 const word:Word={en,fa,kept:false,memorize,timestamp:Date.now(),kind:classifyText(en)};
 return {words:[...words,word],word,owned:!memorize};
}
