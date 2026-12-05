// Local microphone visualization. Never connect the microphone to speakers,
// record audio, or send its samples anywhere. Recognition remains independent.
export const quietVoiceLevels=[.18,.18,.18,.18,.18] as const;
export function voiceLevels(bins:Uint8Array,sampleRate:number,fftSize:number,noise:number,voiced:boolean):number[]{
 if(!voiced)return [...quietVoiceLevels];
 const edges=[180,350,650,1100,1900,3400],hz=sampleRate/fftSize;
 return edges.slice(0,-1).map((low,i)=>{
  const start=Math.max(1,Math.floor(low/hz)),end=Math.min(bins.length,Math.max(start+1,Math.ceil(edges[i+1]/hz)));
  let sum=0;for(let j=start;j<end;j++)sum+=bins[j]*bins[j];
  const rms=Math.sqrt(sum/Math.max(1,end-start))/255;
  return .18+.82*Math.max(0,Math.min(1,(rms-noise-.04)*2.4));
 });
}
export function startVoiceMeter(isVoiced:()=>boolean,onLevels:(levels:readonly number[])=>void):()=>void{
 let closed=false,stream:MediaStream|undefined,context:AudioContext|undefined,source:MediaStreamAudioSourceNode|undefined,analyser:AnalyserNode|undefined,frame=0;
 function stop(){
  if(closed)return;closed=true;
  cancelAnimationFrame(frame);source?.disconnect();analyser?.disconnect();
  stream?.getTracks().forEach(track=>track.stop());
  if(context&&context.state!=='closed')void context.close().catch(()=>{});
  onLevels(quietVoiceLevels);
 }
 if(typeof AudioContext==='undefined'||!navigator.mediaDevices?.getUserMedia)return stop;
 try{context=new AudioContext();void context.resume().catch(()=>{});}catch{return stop;}
 const ctx=context;
 void navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false}).then(media=>{
  if(closed){media.getTracks().forEach(track=>track.stop());return;}
  stream=media;
  source=ctx.createMediaStreamSource(media);analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.4;
  source.connect(analyser); // no output connection
  const bins=new Uint8Array(analyser.frequencyBinCount);
  let noise=.07,lastFrame=0;
  function sample(now:number){
   if(closed||!analyser)return;
   if(now-lastFrame>=35){
    lastFrame=now;analyser.getByteFrequencyData(bins);
    const voiced=isVoiced();
    if(!voiced){
     const low=Math.max(1,Math.floor(180*analyser.fftSize/ctx.sampleRate)),high=Math.min(bins.length,Math.ceil(3400*analyser.fftSize/ctx.sampleRate));
     let sum=0;for(let i=low;i<high;i++)sum+=bins[i]*bins[i];
     noise=.92*noise+.08*Math.min(.65,Math.sqrt(sum/Math.max(1,high-low))/255);
    }
    onLevels(voiceLevels(bins,ctx.sampleRate,analyser.fftSize,noise,voiced));
   }
   frame=requestAnimationFrame(sample);
  }
  frame=requestAnimationFrame(sample);
 }).catch(stop);
 return stop;
}
