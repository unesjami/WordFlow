import {describe,it,expect} from 'vitest';
import {matchesCollection} from './model';
import type {Word} from '../../domain';
import {entryKind} from '../../domain';
describe('collection tabs',()=>{
 it('keeps learned and unlearned words visible together',()=>{
  const words:Word[]=[{en:'Beautiful',fa:'زیبا',kept:false,timestamp:1},{en:'Success',fa:'موفقیت',kept:true,timestamp:2}];
  expect(words.filter(word=>matchesCollection(entryKind(word),'words'))).toEqual(words);
  expect(words.filter(word=>matchesCollection(entryKind(word),'sentences'))).toEqual([]);
 });
 it('separates sentences from words without learning-status filters',()=>{
  expect(matchesCollection('sentence','sentences')).toBe(true);
  expect(matchesCollection('sentence','words')).toBe(false);
  expect(matchesCollection('word','sentences')).toBe(false);
  expect(matchesCollection('word','words')).toBe(true);
 });
});
