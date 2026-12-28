(()=>{
const btn=document.getElementById('imitate'),out=document.getElementById('feedback'),hint=out.textContent
let active
// 25 ms windows, log spectral bands, cosine distance with time warping.
function features(buf){
 const x=buf.getChannelData(0),r=buf.sampleRate,n=Math.round(r*.025),hop=Math.round(r*.015),frames=[]
 let peak=0
 for(let i=0;i+n<x.length;i+=hop){
  let power=0
  for(let j=0;j<n;j++)power+=x[i+j]**2
  const rms=Math.sqrt(power/n)
  peak=Math.max(peak,rms);frames.push({i,rms})
 }
 if(peak<.008)return []
 const win=Float32Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n))
 const coeff=Array.from({length:96},(_,k)=>2*Math.cos(2*Math.PI*(k+2)/n))
 return frames.filter(f=>f.rms>peak*.065).map(({i,rms})=>{
  const v=new Float64Array(16)
  for(let k=0;k<96;k++){
   let a=0,b=0
   for(let j=0;j<n;j++){const z=x[i+j]*win[j]+coeff[k]*a-b;b=a;a=z}
   v[k < 32?k>>2:8+((k-32)>>3)]+=a*a+b*b-coeff[k]*a*b
  }
  const log=v.map(t=>Math.log(1+t/(n*rms*rms))),avg=log.reduce((a,b)=>a+b)/16
  const norm=Math.hypot(...log.map(t=>t-avg))||1
  return log.map(t=>(t-avg)/norm)
 })
}
function match(a,b){
 let prev=Array(b.length+1).fill(Infinity);prev[0]=0
 for(const v of a){
  const row=[Infinity]
  b.forEach((w,j)=>{
   const d=1-v.reduce((s,t,k)=>s+t*w[k],0)
   row.push(Math.min(prev[j]+2*d,prev[j+1]+d+.08,row[j]+d+.08))
  });prev=row
 }
 return Math.round(100*Math.max(0,Math.min(1,1-prev[b.length]/(a.length+b.length)*1.45)))
}
function release(s){
 clearTimeout(s.timer);s.stream?.getTracks().forEach(t=>t.stop())
}
function end(s,msg){
 if(active!==s)return
 active=null;release(s);s.ctx?.close();btn.textContent='跟读打分';out.textContent=msg
}
window.cancelRepeat=reset=>{if(active)end(active,hint);if(reset)out.textContent=hint}
window.addEventListener('pagehide',()=>window.cancelRepeat(true))
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.cancelRepeat()})
btn.onclick=async()=>{
 if(active){
  if(active.rec?.state==='recording')active.finish()
  else window.cancelRepeat()
  return
 }
 interrupt()
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){out.textContent='请使用支持录音的浏览器或新版安卓应用。';return}
 const s=active={},word=WordLookup.normalize(currentWord.word)
 btn.textContent='取消';out.textContent='正在准备英式示范…'
 try{
  s.ctx=new (window.AudioContext||window.webkitAudioContext)()
  await s.ctx.resume()
  const url=(!samples[word]?.uk||samePhones(ukTokens(samples[word].uk),ukTokens(currentWord.ipa)))&&WholePronunciation.local(word)||await WholePronunciation.remote(word)
  if(!url)return end(s,'暂无可比对的整词录音，请先听示范。')
  const res=await fetch(url,{signal:AbortSignal.timeout(10000)})
  const ref=features(await s.ctx.decodeAudioData(await res.arrayBuffer()))
  if(active!==s)return
  if(!ref.length)return end(s,'示范音量过低，暂时无法打分。')
  out.textContent='请允许使用麦克风。'
  s.stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(active!==s)return release(s)
  const chunks=[],rec=s.rec=new MediaRecorder(s.stream)
  rec.ondataavailable=e=>chunks.push(e.data)
  rec.onerror=()=>end(s,'录音失败，请检查麦克风后重试。')
  rec.onstop=async()=>{
   release(s);if(active!==s)return
   try{
    const input=features(await s.ctx.decodeAudioData(await new Blob(chunks).arrayBuffer()))
    if(input.length<6)return end(s,'没听清，请靠近麦克风再读一次。')
    const score=match(ref,input)
    end(s,'跟读相似度 '+score+' / 100 · '+(score>=85?'很接近示范！':input.length>ref.length*1.6?'试着读得更连贯。':input.length<ref.length*.65?'试着把单词读完整。':'再听一遍整词，模仿轻重和节奏。'))
   }catch{end(s,'无法分析录音，请重试或更换浏览器。')}
  }
  s.finish=()=>{if(rec.state==='recording'){rec.stop();release(s);btn.textContent='取消';out.textContent='正在比对…'}}
  rec.start();btn.textContent='结束跟读';out.textContent='请读 '+word+'，读完点结束，5 秒后自动停止。'
  s.timer=setTimeout(s.finish,5000)
 }catch(e){end(s,e.name==='NotAllowedError'?'请在设置中允许麦克风权限后重试。':s.stream?'设备录音失败，请重试。':'示范或麦克风不可用，请检查网络和录音设备。')}
}
})()
