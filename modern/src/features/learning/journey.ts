import type {LessonPhase,LessonCheckpoint} from './checkpoint';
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

/** Replays are independent of the current stage, including after Finish. */
export function canReplayJourneyStage(index:number,current:number,finished:boolean){
 return Number.isInteger(index)&&index>=0&&index<=7&&(finished||index<current);
}
export function replayCheckpoint(origin:LessonCheckpoint,index:number):LessonCheckpoint|null{
 if(index===0)return null;
 if(!Number.isInteger(index)||index<1||index>7)throw Error('Invalid replay stage');
 const phase=index===1?'study':index===2?'recall':index===7?'result':'exercise';
 return {id:origin.id+'-replay-'+index,phase,queue:[...origin.queue],index:0,answer:'',revealed:false,reverse:false,
  remembered:index===7?origin.remembered:0,missed:index===7?origin.missed:0,
  exerciseIndex:index>=3&&index<=6?index-3:0,
  exerciseScores:index===7?origin.exerciseScores.map(score=>({...score})):[],
  lastFeedback:null,studyStep:'word',mapVisible:false,finished:false,learnSkipped:false};
}

export function journeyPercent(stage:number,finished=false){return finished?100:Math.round(Math.min(7,Math.max(0,stage))/8*100);}
export function nextLearnPosition(index:number,count:number){return index+1<count?index+1:null;}
