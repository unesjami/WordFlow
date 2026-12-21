/** Indeterminate microphone activity indicator (not a volume measurement). */
export function SpeechWave(){return <span className="wf-exercise-wave" aria-hidden="true">{Array.from({length:13},(_,i)=><i key={i} style={{animationDelay:(i%7)*-.09+'s',height:(8+((i*7)%17))+'px'}}/>)}</span>;}
