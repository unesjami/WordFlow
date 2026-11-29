import {describe,it,expect} from 'vitest';
import {saveWord,removeWordReference} from './model';
import {dueQueue,practiceQueue,choices} from '../learning/model';
describe('unified Vocabulary and Memorize',()=>{
 it('automatically includes translated words and sentences in practice and review',()=>{
  const first=saveWord([],'Apple','سیب');
  const entries=saveWord(first,'I like apples.','من سیب دوست دارم.');
  expect(entries.map(item=>item.kind)).toEqual(['word','sentence']);
  expect(dueQueue(entries,Date.now())).toEqual([0,1]);
  for(const mode of ['typing','listen','choice'] as const)expect(practiceQueue(entries,mode)).toEqual(expect.arrayContaining(entries));
  expect(choices(entries[0],entries)).toEqual(expect.arrayContaining(entries.map(w=>w.fa)));
 });
 it('does not lose historical review data or hide legacy learned entries from practice',()=>{
  const entries=saveWord([],'Apple','سیب');
  const old={...entries[0],kept:true,review:{due:1000,interval:2,count:4,correct:3}};
  expect(practiceQueue([old],'typing')).toEqual([old]);
  expect(dueQueue([old],999)).toEqual([]);
  expect(dueQueue([old],1000)).toEqual([0]);
  expect(old.review.count).toBe(4);
 });
 it('removes an entry from both collection and learning source',()=>{
  const entries=saveWord(saveWord([],'Apple','سیب'),'I like apples.','من سیب دوست دارم.');
  const remaining=removeWordReference(entries,entries[0])!.words;
  expect(practiceQueue(remaining,'typing')).toEqual([entries[1]]);
 });
});
