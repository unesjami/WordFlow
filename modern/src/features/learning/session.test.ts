import {describe,it,expect} from 'vitest';
import {readyItems,defaultSelection,selectedItems,practicePool,recommendedSelection,prepareSelection,togglePreparedWord,SESSION_WORD_LIMIT} from './session';
import {rate} from './model';
import type {Word} from '../../domain';
const make=(timestamp:number):Word=>({en:'word '+timestamp,fa:'معنی',timestamp,kept:false});
describe('guided Memorize session',()=>{
 it('starts with due vocabulary and sentences, oldest first',()=>{const a=make(1),b={...make(2),en:'I like apples.'},c={...make(3),review:rate(a,'Good',0)};expect(readyItems([c,b,a],1)).toEqual([a,b]);});
 it('offers ten by default and respects custom selections',()=>{const pool=Array.from({length:15},(_,i)=>make(i));expect(selectedItems(pool,defaultSelection(pool))).toEqual(pool.slice(0,10));expect(selectedItems(pool,new Set([pool[11],pool[2]]))).toEqual([pool[2],pool[11]]);});
 it('excludes removed entries and respects the saved review schedule',()=>{const a=make(1),b=make(2);expect(selectedItems([b],new Set([a,b]))).toEqual([b]);expect(readyItems([{...a,review:rate(a,'Again',0)},b],1)).toEqual([b]);});
});

import {pageSlice} from './session';
describe('single-screen word selector',()=>{
 it('pages through every saved item without duplication',()=>{
  const items=Array.from({length:11},(_,i)=>i);
  expect([0,1,2].flatMap(page=>pageSlice(items,page,4).items)).toEqual(items);
 });
 it('clamps the page after a resize or item deletion',()=>{
  expect(pageSlice([1,2,3],9,2)).toEqual({items:[3],page:1,pages:2});
  expect(pageSlice([],5,0)).toEqual({items:[],page:0,pages:1});
 });
});

describe('continuous practice collection',()=>{
 it('shows all saved words once, with due words first',()=>{const words=Array.from({length:49},(_,i)=>make(i));const due=[words[6],words[2]];const pool=practicePool(words,due,true);expect(pool).toHaveLength(49);expect(new Set(pool).size).toBe(49);expect(pool.slice(0,2)).toEqual(due);});
 it('keeps the optional due filter and excludes removed words',()=>{const a=make(1),b=make(2);expect(practicePool([b],[a,b],false)).toEqual([b]);});
 it('selects only due words when fewer than ten are due',()=>{const words=Array.from({length:15},(_,i)=>make(i));expect([...recommendedSelection(words,[words[3],words[5]])]).toEqual([words[3],words[5]]);});
 it('offers a ten-word refresher when caught up',()=>{const words=Array.from({length:15},(_,i)=>make(i));expect([...recommendedSelection(words,[])]).toEqual(words.slice(0,10));});
});

describe('Prepare session cap',()=>{
 it('checks all words by default when at most fifteen exist',()=>{const words=Array.from({length:8},(_,i)=>make(i));expect([...prepareSelection(words)]).toEqual(words);});
 it('selects at most fifteen from a larger due-first collection',()=>{const words=Array.from({length:49},(_,i)=>make(i));const pool=practicePool(words,[words[48]],true);expect(prepareSelection(pool).size).toBe(SESSION_WORD_LIMIT);expect([...prepareSelection(pool)][0]).toBe(words[48]);});
 it('cannot select a sixteenth word but can replace an existing choice',()=>{const words=Array.from({length:20},(_,i)=>make(i));const initial=prepareSelection(words);expect(togglePreparedWord(words,initial,words[15])).toEqual(initial);const reduced=togglePreparedWord(words,initial,words[0]);const replaced=togglePreparedWord(words,reduced,words[15]);expect(replaced.size).toBe(15);expect(replaced.has(words[15])).toBe(true);});
 it('caps oversized custom choices and excludes removed words',()=>{const words=Array.from({length:20},(_,i)=>make(i));expect(prepareSelection(words.slice(1),new Set(words)).size).toBe(15);expect(prepareSelection(words.slice(1),new Set([words[0]])).size).toBe(0);expect(prepareSelection(words,new Set()).size).toBe(0);});
});
