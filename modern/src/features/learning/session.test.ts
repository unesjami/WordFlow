import {describe,it,expect} from 'vitest';
import {readyItems,defaultSelection,selectedItems} from './session';
import {rate} from './model';
import type {Word} from '../../domain';
const make=(timestamp:number):Word=>({en:'word '+timestamp,fa:'معنی',timestamp,kept:false});
describe('guided Memorize session',()=>{
 it('starts with due vocabulary and sentences, oldest first',()=>{const a=make(1),b={...make(2),en:'I like apples.'},c={...make(3),review:rate(a,'Good',0)};expect(readyItems([c,b,a],1)).toEqual([a,b]);});
 it('offers ten by default and respects custom selections',()=>{const pool=Array.from({length:15},(_,i)=>make(i));expect(selectedItems(pool,defaultSelection(pool))).toEqual(pool.slice(0,10));expect(selectedItems(pool,new Set([pool[11],pool[2]]))).toEqual([pool[2],pool[11]]);});
 it('excludes removed entries and respects the saved review schedule',()=>{const a=make(1),b=make(2);expect(selectedItems([b],new Set([a,b]))).toEqual([b]);expect(readyItems([{...a,review:rate(a,'Again',0)},b],1)).toEqual([b]);});
});
