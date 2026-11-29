import {isDueForReview,type Word} from '../../domain';
export function readyItems(words:readonly Word[],now=Date.now()):Word[]{
 return words.filter(word=>isDueForReview(word,now)).sort((a,b)=>(a.review?.due??0)-(b.review?.due??0)||a.timestamp-b.timestamp);
}
export function defaultSelection(items:readonly Word[],limit=10):Set<Word>{return new Set(items.slice(0,limit));}
export function selectedItems(items:readonly Word[],selected:ReadonlySet<Word>):Word[]{return items.filter(item=>selected.has(item));}
