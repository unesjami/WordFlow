import {describe,it,expect} from 'vitest';
import {removeWordReference} from './model';
import type {Word} from '../../domain';
const word=(en:string):Word=>({en,fa:'معنی',kept:false,timestamp:1});
describe('rapid queued deletion',()=>{
 it('removes the clicked references using the latest list, not stale indices',()=>{
  const a=word('a'),b=word('b'),c=word('c'),d=word('d');
  const first=removeWordReference([a,b,c,d],b)!;
  const second=removeWordReference(first.words,d)!;
  const third=removeWordReference(second.words,a)!;
  expect(third.words).toEqual([c]);expect(second.index).toBe(2);
 });
 it('preserves separate identical entries and ignores repeated requests',()=>{
  const a=word('same'),b=word('same');
  const first=removeWordReference([a,b],a)!;
  expect(first.words[0]).toBe(b);
  expect(removeWordReference(first.words,a)).toBeNull();
  expect(removeWordReference(first.words,b)?.words).toEqual([]);
 });
});
