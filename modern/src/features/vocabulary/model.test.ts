import {describe,it,expect} from 'vitest';
import {searchWords,saveWord,removeWord} from './model';
import type {Word} from '../../domain';
const original:Word[]=[{en:'Apple',fa:'سیب',kept:true,timestamp:10,review:{due:20,interval:2,count:4,correct:3},tags:['fruit']}];
describe('vocabulary',()=>{it('searches both languages and tags',()=>{for(const q of ['APPLE','سیب','fruit'])expect(searchWords(original,q)[0]?.index).toBe(0);expect(searchWords(original,'pear')).toEqual([]);});it('adds without mutating previous words',()=>{expect(saveWord(original,' Pear ','ناک')).toHaveLength(2);expect(original).toHaveLength(1);});it('allows duplicate entries and rejects empty input',()=>{const duplicate=saveWord(original,'apple','سیب');expect(duplicate).toHaveLength(2);expect(duplicate[1]).toMatchObject({en:'apple',fa:'سیب',kept:false});expect(duplicate[0]).toEqual(original[0]);expect(()=>saveWord(original,'','ناک')).toThrow();});it('preserves review history while editing',()=>{expect(saveWord(original,'Apples','سیب',0)[0]).toEqual({...original[0],en:'Apples'});});it('deletes only the selected word',()=>{expect(removeWord(saveWord(original,'Pear','ناک'),0)[0].en).toBe('Pear');expect(()=>removeWord(original,4)).toThrow();});});

import {upsertLiveTranslation} from './model';
describe('live translation history',()=>{
 it('coalesces revisions of an unfinished draft into one history item',()=>{
  const first=upsertLiveTranslation([],'App','برنامه',null);
  const second=upsertLiveTranslation(first.words,'Apple','سیب',first.word);
  expect(second.words).toHaveLength(1);expect(second.word.en).toBe('Apple');expect(second.word.timestamp).toBe(first.word.timestamp);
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
