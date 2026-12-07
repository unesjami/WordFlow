import {isDueForReview,type Word} from '../../domain';
export function readyItems(words:readonly Word[],now=Date.now()):Word[]{
 return words.filter(word=>isDueForReview(word,now)).sort((a,b)=>(a.review?.due??0)-(b.review?.due??0)||a.timestamp-b.timestamp);
}
export function defaultSelection(items:readonly Word[],limit=10):Set<Word>{return new Set(items.slice(0,limit));}
export function selectedItems(items:readonly Word[],selected:ReadonlySet<Word>):Word[]{return items.filter(item=>selected.has(item));}

// Keep the selector bounded to one viewport, including after a resize or deletion.
export function pageSlice<T>(items:readonly T[],page:number,size:number){
 const limit=Math.max(1,Math.floor(size)),pages=Math.max(1,Math.ceil(items.length/limit));
 const current=Math.max(0,Math.min(pages-1,Math.floor(page)));
 return {items:items.slice(current*limit,(current+1)*limit),page:current,pages};
}

// The first screen lists every saved word, with due items first. A single
// continuous collection replaces viewport-dependent pagination.
export function practicePool(words:readonly Word[],ready:readonly Word[],showAll:boolean):Word[]{
 const available=new Set(words),due=ready.filter(word=>available.has(word)),dueSet=new Set(due);
 return showAll?[...due,...words.filter(word=>!dueSet.has(word))]:due;
}
export function recommendedSelection(pool:readonly Word[],ready:readonly Word[]):Set<Word>{
 const due=new Set(ready),eligible=pool.filter(word=>due.has(word));
 return defaultSelection(eligible.length?eligible:pool);
}
