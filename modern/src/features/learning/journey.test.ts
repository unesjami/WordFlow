import {describe,it,expect} from 'vitest';
import {journeyStage,journeyStatus,canOpenJourneyStage,shouldAutoOpenJourney,canReplayJourneyStage,replayCheckpoint,journeyPercent,nextLearnPosition} from './journey';
describe('Memorize learning path',()=>{
 it('maps every stage in the correct order',()=>{expect([journeyStage('plan',0),journeyStage('study',0),journeyStage('recall',0),...([0,1,2,3].map(i=>journeyStage('exercise',i))),journeyStage('result',3)]).toEqual([0,1,2,3,4,5,6,7]);});
 it('opens only the next available stage',()=>{expect(Array.from({length:8},(_,i)=>canOpenJourneyStage(i,3,false))).toEqual([false,false,false,true,false,false,false,false]);});
 it('distinguishes completed, skipped, current and locked nodes',()=>{expect(Array.from({length:8},(_,i)=>journeyStatus(i,4,false,true,[{total:0}]))).toEqual(['complete','skipped','complete','skipped','current','locked','locked','locked']);});
 it('finishes the entire path without reopening completed stages',()=>{expect(journeyStatus(7,7,true)).toBe('complete');expect(canOpenJourneyStage(7,7,true)).toBe(false);});
});

describe('stage transition versus manual pause',()=>{
 it('opens the newly unlocked stage only while previewing the roadmap',()=>{expect(shouldAutoOpenJourney(1,1,true,false)).toBe(true);expect(shouldAutoOpenJourney(1,1,false,false)).toBe(false);});
 it('keeps a deliberate return or a restored map open',()=>{expect(shouldAutoOpenJourney(null,1,true,false)).toBe(false);});
 it('does not open stale transitions or completed sessions',()=>{expect(shouldAutoOpenJourney(1,2,true,false)).toBe(false);expect(shouldAutoOpenJourney(7,7,true,true)).toBe(false);});
});

import type {LessonCheckpoint} from './checkpoint';
const origin:LessonCheckpoint={id:'original',phase:'exercise',queue:[{en:'you',fa:'شما',timestamp:1,kept:true}],index:0,answer:'saved',revealed:true,reverse:true,remembered:1,missed:0,exerciseIndex:2,exerciseScores:[{right:1,total:1}],lastFeedback:'remembered',studyStep:'complete',mapVisible:true};
describe('independent practice replays',()=>{
 it('allows past stages without unlocking future stages',()=>{expect(Array.from({length:8},(_,i)=>canReplayJourneyStage(i,5,false))).toEqual([true,true,true,true,true,false,false,false]);expect(canOpenJourneyStage(5,5,false)).toBe(true);expect(canReplayJourneyStage(7,7,true)).toBe(true);expect(canReplayJourneyStage(-1,5,false)).toBe(false);});
 it('creates fresh isolated stage state without changing the original session',()=>{const before=JSON.stringify(origin),copy=replayCheckpoint(origin,1)!;expect(copy.phase).toBe('study');expect(copy.studyStep).toBe('word');expect(copy.answer).toBe('');expect(copy.queue).not.toBe(origin.queue);expect(copy.id).not.toBe(origin.id);expect(JSON.stringify(origin)).toBe(before);});
 it('reopens the requested exercise with fresh scores',()=>{const copy=replayCheckpoint(origin,4)!;expect(copy.exerciseIndex).toBe(1);expect(copy.exerciseScores).toEqual([]);expect(origin.exerciseIndex).toBe(2);});
 it('allows Prepare without a checkpoint and preserves the original Finish summary',()=>{expect(replayCheckpoint(origin,0)).toBeNull();const summary=replayCheckpoint(origin,7)!;expect(summary.exerciseScores).toEqual(origin.exerciseScores);expect(summary.exerciseScores).not.toBe(origin.exerciseScores);expect(summary.remembered).toBe(1);});
});

it('reports stage progress and allows previously skipped stages to reopen',()=>{expect(journeyPercent(1)).toBe(13);expect(journeyPercent(4)).toBe(50);expect(journeyPercent(7,true)).toBe(100);expect(journeyStatus(1,2,false,true)).toBe('skipped');expect(canReplayJourneyStage(1,2,false)).toBe(true);});
it('skips only the current word and advances the stage only at the end',()=>{expect(nextLearnPosition(0,15)).toBe(1);expect(nextLearnPosition(13,15)).toBe(14);expect(nextLearnPosition(14,15)).toBeNull();});
