import {describe,it,expect} from 'vitest';
import {matchesCollection} from './model';
describe('collection status filters',()=>{
 it('shows both learned and unlearned vocabulary by default',()=>{
  expect(matchesCollection('word',true,'words','all')).toBe(true);
  expect(matchesCollection('word',false,'words','all')).toBe(true);
  expect(matchesCollection('sentence',false,'words','all')).toBe(false);
 });
 it('filters the existing learned flag without modifying vocabulary',()=>{
  expect(matchesCollection('word',true,'words','learned')).toBe(true);
  expect(matchesCollection('word',false,'words','learned')).toBe(false);
  expect(matchesCollection('word',true,'words','active')).toBe(false);
  expect(matchesCollection('word',false,'words','active')).toBe(true);
 });
 it('never filters sentences by learning status',()=>{
  for(const status of ['all','active','learned'] as const){
   expect(matchesCollection('sentence',false,'sentences',status)).toBe(true);
   expect(matchesCollection('sentence',true,'sentences',status)).toBe(true);
   expect(matchesCollection('word',true,'sentences',status)).toBe(false);
  }
 });
});
