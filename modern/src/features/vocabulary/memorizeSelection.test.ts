import {describe,it,expect} from 'vitest';
import {memorizeItems,isMemorizeItem,reviewAvailability} from '../../domain';
import {saveWord,setMemorizeItem,removeWordReference,upsertLiveTranslation,clearHistoryWithUndo,historyItems} from './model';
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
describe('word and short phrase only enrollment',()=>{
 it('rejects sentence enrollment from history and live translation',()=>{
  const entries=saveWord([],'I am fine','من خوب هستم');
  expect(setMemorizeItem(entries,entries[0],true)).toBe(entries);
  const live=upsertLiveTranslation([],'I am fine','من خوب هستم',null,true);
  expect(live.word.memorize).toBe(false);
  expect(historyItems(live.words)).toHaveLength(1);
  expect(memorizeItems(live.words)).toEqual([]);
 });
 it('allows meaningful short phrases and keeps their review data',()=>{
  const live=upsertLiveTranslation([],'machine learning','یادگیری ماشینی',null,true);
  expect(memorizeItems(live.words)).toEqual([live.word]);
 });
 it('filters legacy sentences out of practice without deleting prior history or review data',()=>{
  const sentence={...saveWord([],'I am fine','من خوب هستم')[0],memorize:true,review:{due:1,interval:1,count:2,correct:1}};
  expect(memorizeItems([sentence])).toEqual([]);
  expect(historyItems([sentence])).toEqual([sentence]);
  const cleared=clearHistoryWithUndo([sentence]);
  expect(cleared.words[0].review).toEqual(sentence.review);
  expect(cleared.words[0].historyHidden).toBe(true);
 });
});
