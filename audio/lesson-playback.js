// A shared lesson player: play original decoded samples, retaining quiet consonant
// releases. Only verified very-low-level exterior padding and gain are adjusted.
// No new phoneme is synthesized, no clips are joined and no pitch/time edits are made.
const lessonAudio=(()=>{
 const decoded=new Map();
 let decoder=null,context=null,current=null;
 try{const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;decoder=new Offline(1,1,24000)}catch{}
 function analyze(buffer){
  const sr=buffer.sampleRate,frame=Math.max(1,Math.round(sr*.005)),n=buffer.length,channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const energy=[];let peak=0;
  for(let j=0;j<n;j+=frame){
   let sum=0,count=0;
   for(const data of channels)for(let i=j;i<Math.min(j+frame,n);i++){const v=data[i];sum+=v*v;count++;peak=Math.max(peak,Math.abs(v))}
   energy.push(Math.sqrt(sum/Math.max(1,count)));
  }
  const max=Math.max(...energy),threshold=Math.min(.0005,max*.0025); // around -66 dBFS; never gate voiced audio
  let first=energy.findIndex(x=>x>threshold),last=energy.length-1;
  if(first<0)first=0;
  while(last>first&&energy[last]<=threshold)last--;
  // Keep a 30 ms safety margin adjacent to every detected sound, preserving quiet releases.
  const start=Math.max(0,(first-6)*frame),end=Math.min(n,(last+7)*frame);
  const active=energy.filter(x=>x>max*.04),rms=Math.sqrt(active.reduce((s,v)=>s+v*v,0)/Math.max(1,active.length));
  return {buffer,start:start/sr,end:end/sr,rms,peak,rawDuration:n/sr};
 }
 function prepare(clip){
  if(!clip||!decoder)return Promise.resolve(null);
  if(!decoded.has(clip)){
   const data=Uint8Array.from(atob(clip),c=>c.charCodeAt(0));
   const promise=decoder.decodeAudioData(data.buffer).then(analyze,()=>null);
   decoded.set(clip,promise);
  }
  return decoded.get(clip);
 }
 function stop(){if(current)current()}
 function gainFor(a,opts){
  if(opts.preserve)return 1;
  // Match active RMS to the approved doc baseline without crushing dynamics.
  // Weak syllables are a little lighter, rather than stretched or pitch-shifted.
  const target=opts.weak?.122:.145;
  return Math.max(.62,Math.min(1.24,target/Math.max(.001,a.rms),.95/Math.max(.001,a.peak)));
 }
 function play(clip,opts={},fallback){
  stop();
  return new Promise((resolve,reject)=>{
   let source=null,gain=null,finished=false;
   function finish(err){if(finished)return;finished=true;if(current===cancel)current=null;if(source){source.onended=null;try{source.disconnect()}catch{}}if(gain)try{gain.disconnect()}catch{};err?reject(err):resolve(true)}
   function cancel(){if(source)try{source.stop()}catch{};finish()}
   current=cancel;
   function useFallback(){
    if(finished)return;
    if(current===cancel)current=null;
    finished=true;
    Promise.resolve().then(fallback).then(resolve,reject);
   }
   try{
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!decoder||!Context){useFallback();return}
    if(!context||context.state==="closed")context=new Context({latencyHint:"interactive"});
    const ready=context.state==="running"?Promise.resolve():context.resume();
    Promise.all([prepare(clip),ready]).then(([a])=>{
     if(finished)return;
     if(!a||context.state!=="running"){useFallback();return}
     source=context.createBufferSource();gain=context.createGain();
     source.buffer=a.buffer;source.playbackRate.value=1;
     gain.gain.value=gainFor(a,opts);source.connect(gain);gain.connect(context.destination);
     let start=opts.preserve?0:a.start,end=opts.preserve?a.rawDuration:a.end;
     source.onended=()=>finish();
     source.start(0,start,Math.max(.001,end-start));
    }).catch(e=>{if(!finished){if(source)finish(e);else useFallback()}});
   }catch(e){if(source)finish(e);else useFallback()}
  });
 }
 async function inspect(clip,opts={}){
  const a=await prepare(clip);if(!a)return null;
  const start=opts.preserve?0:a.start,end=opts.preserve?a.rawDuration:a.end;
  return {start,end,rawDuration:a.rawDuration,duration:end-start,rms:a.rms,peak:a.peak,gain:gainFor(a,opts)};
 }
 return {prepare,play,stop,inspect};
})();
