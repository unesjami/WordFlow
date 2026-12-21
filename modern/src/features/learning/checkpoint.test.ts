import {describe,it,expect} from 'vitest';
import {decodeLesson,encodeLesson,decodeExercise,encodeExercise,type LessonCheckpoint,type ExerciseCheckpoint,lessonKey,exerciseKey} from './checkpoint';
import type {Word} from '../../domain';
const one:Word={en:'you',fa:'شما',timestamp:1,kept:true},two:Word={en:'hello',fa:'سلام',timestamp:2,kept:true};
const base:LessonCheckpoint={id:'lesson',phase:'study',queue:[two,one],index:1,answer:'',revealed:false,reverse:false,remembered:0,missed:0,exerciseIndex:0,exerciseScores:[],lastFeedback:null};
describe('Memorize refresh checkpoints',()=>{
 it('restores exact lesson phase and word order with fresh vocabulary objects',()=>{const words=[{...one},{...two}];const state=decodeLesson(encodeLesson(base),words)!;expect(state.phase).toBe('study');expect(state.index).toBe(1);expect(state.queue).toEqual([words[1],words[0]]);expect(state.queue[1]).toBe(words[0]);});
 it('restores recall answer, direction and reveal state',()=>{const state={...base,phase:'recall' as const,answer:'شما',reverse:true,revealed:true};expect(decodeLesson(encodeLesson(state),[one,two])).toEqual(state);});
 it('does not restore deleted words, malformed JSON or invalid positions',()=>{expect(decodeLesson(encodeLesson(base),[one])).toBeNull();expect(decodeLesson('{',[one,two])).toBeNull();expect(decodeLesson(encodeLesson({...base,index:99}),[one,two])).toBeNull();});
 it('reconciles a review committed immediately before reload',()=>{const review={count:1,correct:1,due:1000,interval:2};const state=decodeLesson(encodeLesson({...base,phase:'recall',revealed:true,pending:{known:true,review}}),[{...one,review},two])!;expect(state.phase).toBe('exercise');expect(state.remembered).toBe(1);expect(state.revealed).toBe(false);});
 it('keeps an unfinished review available for retry',()=>{const state=decodeLesson(encodeLesson({...base,phase:'recall',revealed:true,pending:{known:true,review:{count:1,correct:1,due:1000,interval:2}}}),[one,two])!;expect(state.phase).toBe('recall');expect(state.revealed).toBe(true);expect(state.remembered).toBe(0);});
 it('restores completed exercise scores and final screen',()=>{const state={...base,phase:'result' as const,exerciseIndex:3,exerciseScores:[{right:1,total:2},{right:2,total:2},{right:0,total:2},{right:2,total:2}]};expect(decodeLesson(encodeLesson(state),[one,two])).toEqual(state);});
 it('isolates accounts and lesson and exercise storage',()=>{expect(lessonKey('a')).not.toBe(lessonKey('b'));expect(lessonKey('a')).not.toBe(exerciseKey('a'));});
});
describe('guided exercise checkpoints',()=>{
 const state:ExerciseCheckpoint={mode:'choice',queue:[two,one],index:1,right:1,answer:'شما',feedback:true,options:['سلام','شما']};
 it('restores shuffled order, options and feedback exactly',()=>expect(decodeExercise(encodeExercise('lesson',0,state),'lesson',0,'choice',[one,two])).toEqual(state));
 it('rejects older lessons and unrelated stages',()=>{const raw=encodeExercise('lesson',0,state);expect(decodeExercise(raw,'other',0,'choice',[one,two])).toBeNull();expect(decodeExercise(raw,'lesson',1,'typing',[one,two])).toBeNull();});
 it('restores completed exercise before Continue without asking again',()=>{const complete={...state,index:2,feedback:null,answer:'',options:[]};expect(decodeExercise(encodeExercise('lesson',0,complete),'lesson',0,'choice',[one,two])).toEqual(complete);});
});

it('restores the verified word and sentence stage without restarting the word',()=>{const state={...base,studyStep:'sentence' as const};expect(decodeLesson(encodeLesson(state),[one,two])?.studyStep).toBe('sentence');});

it('preserves the roadmap and finished state without discarding the lesson',()=>{const state={...base,phase:'result' as const,mapVisible:true,finished:true,learnSkipped:true};expect(decodeLesson(encodeLesson(state),[one,two])).toEqual(state);});
it('returns to the roadmap after recovering the final committed recall review',()=>{const review={count:1,correct:1,due:1000,interval:2};const state=decodeLesson(encodeLesson({...base,phase:'recall',mapVisible:false,pending:{known:true,review}}),[{...one,review},two])!;expect(state.phase).toBe('exercise');expect(state.mapVisible).toBe(true);});

describe('Speaking exercise checkpoints',()=>{
 const dictation:ExerciseCheckpoint={mode:'listen',queue:[one,two],index:0,right:1,answer:'you',feedback:true,options:[]};
 it('keeps older dictation checkpoints compatible',()=>expect(decodeExercise(encodeExercise('lesson',2,dictation),'lesson',2,'listen',[one,two])).toEqual(dictation));
 it('restores the exact speaking prompt and successful speech after reload',()=>{for(const speaking of ['prompt','passed'] as const){const state={...dictation,speaking,speechTarget:'You are my friend.'};expect(decodeExercise(encodeExercise('lesson',2,state),'lesson',2,'listen',[one,two])).toEqual(state);}});
 it('ignores speaking state before dictation is checked',()=>{const unfinished:ExerciseCheckpoint={...dictation,feedback:null,right:0,speaking:'passed',speechTarget:'You are my friend.'};expect(decodeExercise(encodeExercise('lesson',2,unfinished),'lesson',2,'listen',[one,two])?.speaking).toBeUndefined();});
 it('never restores a passed speaking challenge without a target',()=>{const state:ExerciseCheckpoint={...dictation,speaking:'passed',speechTarget:''};expect(decodeExercise(encodeExercise('lesson',2,state),'lesson',2,'listen',[one,two])?.speaking).toBe('prompt');});
});
