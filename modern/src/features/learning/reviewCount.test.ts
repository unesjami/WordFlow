import {describe,it,expect} from 'vitest';
import {reviewAvailability,type Word} from '../../domain';
import {dueQueue,rate} from './model';
import {saveWord,removeWordReference} from '../vocabulary/model';
describe('Memorize navigation count',()=>{
 it('counts newly saved words and sentences immediately',()=>{
  const words=saveWord(saveWord([],'Apple','سیب'),'I like apples.','من سیب دوست دارم.');
  expect(reviewAvailability(words,100)).toEqual({count:2,nextDue:null});
  expect(dueQueue(words,100)).toHaveLength(2);
  expect(reviewAvailability(removeWordReference(words,words[0])!.words,100).count).toBe(1);
 });
 it('follows the same due rules as the review queue',()=>{
  const word:Word={en:'Apple',fa:'سیب',kept:false,timestamp:1};
  const reviewed={...word,review:rate(word,'Good',100)};
  const words=[word,reviewed];
  expect(reviewAvailability(words,100)).toEqual({count:1,nextDue:reviewed.review.due});
  expect(reviewAvailability(words,reviewed.review.due)).toEqual({count:2,nextDue:null});
  expect(dueQueue(words,100)).toEqual([0]);
 });
 it('counts all ready items even when a review session has a 30-item limit',()=>{
  const word:Word={en:'Apple',fa:'سیب',kept:false,timestamp:1};
  expect(reviewAvailability(Array(42).fill(word),100).count).toBe(42);
  expect(reviewAvailability([],100)).toEqual({count:0,nextDue:null});
 });
});
