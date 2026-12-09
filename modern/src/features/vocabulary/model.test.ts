import {describe,it,expect} from 'vitest';
import {searchWords,saveWord,removeWord} from './model';
import type {Word} from '../../domain';
const original:Word[]=[{en:'Apple',fa:'سیب',kept:true,timestamp:10,review:{due:20,interval:2,count:4,correct:3},tags:['fruit']}];
describe('vocabulary',()=>{it('searches both languages and tags',()=>{for(const q of ['APPLE','سیب','fruit'])expect(searchWords(original,q)[0]?.index).toBe(0);expect(searchWords(original,'pear')).toEqual([]);});it('adds without mutating previous words',()=>{expect(saveWord(original,' Pear ','ناک')).toHaveLength(2);expect(original).toHaveLength(1);});it('allows duplicate entries and rejects empty input',()=>{const duplicate=saveWord(original,'apple','سیب');expect(duplicate).toHaveLength(2);expect(duplicate[1]).toMatchObject({en:'apple',fa:'سیب',kept:false});expect(duplicate[0]).toEqual(original[0]);expect(()=>saveWord(original,'','ناک')).toThrow();});it('preserves review history while editing',()=>{expect(saveWord(original,'Apples','سیب',0)[0]).toEqual({...original[0],en:'Apples'});});it('deletes only the selected word',()=>{expect(removeWord(saveWord(original,'Pear','ناک'),0)[0].en).toBe('Pear');expect(()=>removeWord(original,4)).toThrow();});});

import {upsertLiveTranslation} from './model';
describe('live translation history',()=>{
 it('appends a changed translation without replacing the previous saved item',()=>{
  const first=upsertLiveTranslation([],'App','برنامه',null);
  const second=upsertLiveTranslation(first.words,'Apple','سیب',first.word);
  expect(second.words).toHaveLength(2);expect(second.words[0]).toBe(first.word);
  expect(second.words[0]).toMatchObject({en:'App',fa:'برنامه'});expect(second.word.en).toBe('Apple');
  expect(first.words).toHaveLength(1);expect(second.owned).toBe(false);
 });
 it('keeps a chain of distinct edits as independent records',()=>{
  const first=upsertLiveTranslation([],'magnificent!','باشکوه',null);
  const second=upsertLiveTranslation(first.words,'magnificent','باشکوه',first.word);
  const third=upsertLiveTranslation(second.words,'wonderful','عالی',second.word);
  expect(third.words.map(w=>w.en)).toEqual(['magnificent!','magnificent','wonderful']);
  expect(third.words[0]).toBe(first.word);expect(third.words[1]).toBe(second.word);
 });
 it('preserves distinct meanings of the same source text and ignores an exact repeat',()=>{
  const first=upsertLiveTranslation([],'light','نور',null);
  const second=upsertLiveTranslation(first.words,'light','سبک',first.word);
  expect(second.words.map(w=>w.fa)).toEqual(['نور','سبک']);
  expect(upsertLiveTranslation(second.words,'light','نور',second.word).words).toBe(second.words);
 });
 it('never overwrites a memorized translation or adds exact duplicates',()=>{
  const first=upsertLiveTranslation([],'Apple','سیب',null,true);
  const next=upsertLiveTranslation(first.words,'Banana','موز',first.word);
  expect(next.words).toHaveLength(2);expect(next.words[0]).toBe(first.word);
  expect(upsertLiveTranslation(next.words,'Apple','سیب',null).words).toBe(next.words);
 });
 it('enrolls an existing result without duplicating it',()=>{
  const first=upsertLiveTranslation([],'Apple','سیب',null);
  const next=upsertLiveTranslation(first.words,'Apple','سیب',first.word,true);
  expect(next.words).toHaveLength(1);expect(next.word.memorize).toBe(true);expect(next.owned).toBe(false);
 });
});

import {clearHistory,historyItems,removeHistoryReference,restoreHistoryEntry} from './model';
import {memorizeItems} from '../../domain';
describe('separate translation history',()=>{
 it('clears history without deleting enrolled words or review data',()=>{
  const plain=saveWord([],'Pear','ناک')[0];const next=clearHistory([plain,...original]);
  expect(historyItems(next)).toEqual([]);expect(memorizeItems(next)).toHaveLength(1);expect(next[0].review).toEqual(original[0].review);
 });
 it('removes and restores history visibility without duplicating learning records',()=>{
  const removal=removeHistoryReference(original,original[0])!;
  expect(historyItems(removal.words)).toEqual([]);expect(memorizeItems(removal.words)).toHaveLength(1);
  const restored=restoreHistoryEntry(removal.words,original[0],removal.index,removal.retained);
  expect(historyItems(restored)).toHaveLength(1);expect(restored).toHaveLength(1);
 });
 it('retranslating a hidden item restores its history and preserves review',()=>{
  const hidden=clearHistory(original);const result=upsertLiveTranslation(hidden,'Apple','سیب',null);
  expect(historyItems(result.words)).toHaveLength(1);expect(result.word.review).toEqual(original[0].review);
 });
});

import {clearHistoryWithUndo,restoreClearedHistory,historySweep} from './model';
describe('bulk history undo',()=>{
 it('restores every visible entry but leaves previously hidden items hidden',()=>{
  const hidden={...original[0],en:'Hidden',historyHidden:true};
  const plain={en:'Pear',fa:'ناک',timestamp:9,kept:false};
  const all=[plain,original[0],hidden];const cleared=clearHistoryWithUndo(all);
  expect(historyItems(cleared.words)).toHaveLength(0);
  expect(cleared.entries).toHaveLength(2);
  const restored=restoreClearedHistory(cleared.words,cleared.entries);
  expect(historyItems(restored).map(w=>w.en)).toEqual(['Pear','Apple']);
  expect(restored.find(w=>w.en==='Hidden')?.historyHidden).toBe(true);
 });
 it('preserves new translations and later learning updates',()=>{
  const cleared=clearHistoryWithUndo(original);
  const changed={...cleared.words[0],review:{due:100,interval:4,count:5,correct:4}};
  const fresh={en:'New',fa:'جدید',timestamp:99,kept:false};
  const restored=restoreClearedHistory([changed,fresh],cleared.entries);
  expect(restored).toHaveLength(2);expect(restored[0].review).toEqual(changed.review);
  expect(restored[0].historyHidden).toBe(false);expect(restored[1]).toBe(fresh);
 });
 it('preserves duplicate original records without overwriting each other',()=>{
  const duplicate={...original[0]};const cleared=clearHistoryWithUndo([original[0],duplicate]);
  expect(historyItems(restoreClearedHistory(cleared.words,cleared.entries))).toHaveLength(2);
 });
 it('accelerates the overlapping micro-pixel wave and finishes within 1.1 seconds',()=>{
  const timing=historySweep(12);
  expect(timing[1].delay-timing[0].delay).toBeGreaterThan(timing[11].delay-timing[10].delay);
  expect(Math.max(...timing.map(t=>t.delay+t.duration))).toBeLessThanOrEqual(1100);
  expect(historySweep(0)).toEqual([]);
  for(const count of [2,3,5,12,24]){
   const wave=historySweep(count);
   expect(wave[0].delay).toBe(0);
   expect(Math.max(...wave.map(step=>step.delay+step.duration))).toBeLessThanOrEqual(1100);
   for(let i=1;i<wave.length;i++){
    expect(wave[i].delay).toBeGreaterThan(wave[i-1].delay);
    expect(wave[i].delay-wave[i-1].delay).toBeLessThanOrEqual(140);
    expect(wave[i].delay).toBeLessThan(wave[i-1].delay+wave[i-1].duration);
   }
  }
 });
});
