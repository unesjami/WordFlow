import type {LessonPhase} from './checkpoint';
export function journeyStage(phase:LessonPhase,exerciseIndex:number){return phase==='study'?1:phase==='recall'?2:phase==='exercise'?3+exerciseIndex:phase==='result'?7:0;}
export type JourneyStatus='current'|'complete'|'locked'|'skipped';
export function journeyStatus(index:number,current:number,finished=false,learnSkipped=false,exerciseScores:readonly {total:number}[]=[]):JourneyStatus{
 if(finished||index<current){
  if(index===1&&learnSkipped||index>=3&&index<=6&&exerciseScores[index-3]?.total===0)return 'skipped';
  return 'complete';
 }
 return index===current?'current':'locked';
}
export function canOpenJourneyStage(index:number,current:number,finished:boolean){return !finished&&index===current;}

/** A stage-completion preview is distinct from a deliberate pause on the map. */
export function shouldAutoOpenJourney(pending:number|null,current:number,mapVisible:boolean,finished:boolean){return pending!==null&&mapVisible&&canOpenJourneyStage(pending,current,finished);}
