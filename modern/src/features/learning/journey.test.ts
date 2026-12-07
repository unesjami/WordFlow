import {describe,it,expect} from 'vitest';
import {journeyStage,journeyStatus,canOpenJourneyStage,shouldAutoOpenJourney} from './journey';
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
