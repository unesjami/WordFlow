import type { Word } from '../../domain';
import {classifyText} from '../../domain';
const norm=(s:string)=>s.trim().normalize('NFKC').toLocaleLowerCase();
export function searchWords(words:Word[],query:string){const q=norm(query);return words.map((word,index)=>({word,index})).filter(({word})=>[word.en,word.fa,...(word.tags??[])].some(value=>norm(value).includes(q)));}
export function saveWord(words:Word[],en:string,fa:string,index:number|null=null,kind?:Word['kind']):Word[]{en=en.trim();fa=fa.trim();if(!en||!fa)throw new Error('Both languages are required.');if(index!==null&&(!Number.isInteger(index)||index<0||index>=words.length))throw new Error('Word no longer exists.');if(index===null)return [...words,{en,fa,kept:false,timestamp:Date.now(),kind:kind??classifyText(en)}];return words.map((w,i)=>i===index?{...w,en,fa}:w);}
export function removeWord(words:Word[],index:number):Word[]{if(!Number.isInteger(index)||index<0||index>=words.length)throw new Error('Word no longer exists.');return words.filter((_,i)=>i!==index);}

// The displayed word reference stays stable across earlier queued removals,
// even for two entries with identical text and timestamps.
export function removeWordReference(words:Word[],word:Word):{words:Word[];index:number}|null{const index=words.indexOf(word);return index<0?null:{words:removeWord(words,index),index};}

export type CollectionTab='words'|'sentences';
export type LearningStatus='all'|'active'|'learned';
// Status applies only to vocabulary; sentences remain a separate collection.
export function matchesCollection(kind:'word'|'sentence',kept:boolean,tab:CollectionTab,status:LearningStatus):boolean{
 return tab==='sentences'?kind==='sentence':kind==='word'&&(status==='all'||(status==='learned'?kept:!kept));
}
