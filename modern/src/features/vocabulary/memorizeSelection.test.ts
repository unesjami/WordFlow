import {describe,it,expect} from 'vitest';
import {memorizeItems,isMemorizeItem,reviewAvailability} from '../../domain';
import {saveWord,setMemorizeItem,removeWordReference} from './model';
import {readyItems} from '../learning/session';
import {rate} from '../learning/model';
describe('opt-in Memorize collection',()=>{
 it('does not enroll newly translated words or sentences until selected',()=>{
  const entries=saveWord(saveWord([],'Apple','سیب'),'I like apples.','من سیب دوست دارم.');
  expect(memorizeItems(entries)).toEqual([]);
  const selected=setMemorizeItem(entries,entries[0],true);
  expect(memorizeItems(selected)).toEqual([selected[0]]);
  expect(readyItems(memorizeItems(selected))).toEqual([selected[0]]);
  expect(reviewAvailability(memorizeItems(selected),Date.now()).count).toBe(1);
  expect(memorizeItems(setMemorizeItem(selected,selected[0],false))).toEqual([]);
  expect(selected).toHaveLength(2);
 });
 it('preserves prior review history even after opting out and back in',()=>{
  const fresh=saveWord([],'Apple','سیب')[0];
  const old={...fresh,memorize:undefined,review:rate(fresh,'Good',1)};
  expect(isMemorizeItem(old)).toBe(true);
  const off=setMemorizeItem([old],old,false);
  expect(memorizeItems(off)).toEqual([]);
  const on=setMemorizeItem(off,off[0],true);
  expect(on[0].review).toEqual(old.review);
  expect(memorizeItems(removeWordReference(on,on[0])!.words)).toEqual([]);
 });
});