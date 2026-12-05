import {describe,it,expect} from 'vitest';
import {dueQueue,rate,normalizeAnswer,practiceQueue,choices,cloze} from './model';
import type {Word} from '../../domain';
const word:Word={en:'Apple',fa:'سیب',kept:false,timestamp:1,example:'An apple is red.'};
describe('legacy learning rules',()=>{it('schedules Again in ten minutes',()=>expect(rate(word,'Again',100)).toEqual({interval:0,due:600100,count:1,correct:0}));it('retains legacy factors and history',()=>{const w={...word,review:{interval:10,due:0,count:4,correct:3}};expect(rate(w,'Hard',0).interval).toBe(12);expect(rate(w,'Good',0).interval).toBe(20);expect(rate(w,'Easy',0)).toEqual({interval:30,due:2592000000,count:5,correct:4});});it('caps intervals and due queue',()=>{expect(rate({...word,review:{interval:300,due:0,count:1,correct:1}},'Easy',0).interval).toBe(365);expect(dueQueue(Array(40).fill(word),100)).toHaveLength(30);expect(dueQueue([{...word,review:{interval:1,due:101,count:1,correct:1}},word],100)).toEqual([1]);});it('normalizes Persian variants',()=>expect(normalizeAnswer(' كِي ')).toBe('کی'));it('builds cloze and unique choices',()=>{expect(cloze(word)).toBe('An _____ is red.');expect(practiceQueue([word],'choice')).toEqual([]);expect(choices(word,[word,{...word,fa:'ناک'}]).sort()).toEqual(['سیب','ناک'].sort());expect(practiceQueue(Array(20).fill(word),'typing')).toHaveLength(10);});});

it('includes sentences and previously marked words while preserving original review indices',()=>{const entries:Word[]=[{...word,en:'I like apples.',kind:'sentence'},{...word,kept:true},word];expect(dueQueue(entries,100)).toEqual([0,1,2]);expect(practiceQueue(entries,'typing')).toHaveLength(3);expect(practiceQueue(entries,'typing')).toEqual(expect.arrayContaining(entries));});

import {guidedModes,guidedQueue,guidedChoices,guidedCloze} from './model';
describe('one exercise roadmap',()=>{
 it('contains each of the four modes in order',()=>expect(guidedModes).toEqual(['choice','typing','listen','cloze']));
 it('supports single-word choice and blank practice without an example',()=>{
  const saved={...word,example:undefined};expect(guidedQueue([saved],'choice')).toEqual([saved]);
  expect(guidedChoices(saved,[saved])).toEqual(expect.arrayContaining([saved.en,saved.fa]));
  expect(guidedCloze(saved)).not.toContain(saved.en);expect(guidedQueue([saved],'cloze')).toEqual([saved]);
 });
});
