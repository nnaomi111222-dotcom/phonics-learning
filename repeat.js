(()=>{
const btn=document.getElementById('imitate'),out=document.getElementById('feedback'),hint=out.textContent
let active
const rewards=document.getElementById('rewards'),stars=document.getElementById('stars')
function resetUI(){
 stopPops();stopReplay(true);detail.textContent=""
 rewards.hidden=true;btn.hidden=false;stars.replaceChildren()
 btn.removeAttribute('data-live');btn.setAttribute('aria-label','开始跟读')
}
// One soft pop for each lit star, using the recording context after mic release.
let rewardAudio
function stopPops(){
 if(rewardAudio){rewardAudio.close().catch(()=>{});rewardAudio=null}
}
function playPops(ctx,count){
 rewardAudio=ctx
 try{
  for(let i=0;i<count;i++){
   const t=ctx.currentTime+.02+i*.23,osc=ctx.createOscillator(),gain=ctx.createGain()
   osc.frequency.setValueAtTime(920,t)
   osc.frequency.exponentialRampToValueAtTime(540,t+.09)
   gain.gain.setValueAtTime(0,t)
   gain.gain.linearRampToValueAtTime(.065,t+.008)
   gain.gain.exponentialRampToValueAtTime(.0001,t+.13)
   osc.connect(gain).connect(ctx.destination)
   if(i===count-1)osc.onended=()=>{if(rewardAudio===ctx)stopPops()}
   osc.start(t);osc.stop(t+.14)
  }
 }catch{stopPops()}
}
function award(n){
 btn.hidden=true;rewards.hidden=false
 for(let i=0;i<3;i++){
  const star=document.createElement('span')
  star.className=i<n?'lit':''
  star.style.animationDelay=(i*230)+'ms'
  star.innerHTML='<svg viewBox="0 0 64 64"><path stroke="white" stroke-width="5" stroke-linejoin="round" d="M27 8Q32 -1 37 8L43 20 56 22Q65 23 59 31L49 41 51 54Q52 64 43 59L32 53 20 59Q11 64 13 53L15 41 5 31Q-1 23 8 22L21 20Z"/><path fill="none" stroke="#fff" opacity=".7" stroke-width="3" stroke-linecap="round" d="M26 24L32 12"/></svg>'
  stars.append(star)
 }
}
document.getElementById('again').onclick=()=>{resetUI();btn.focus({preventScroll:true});btn.click()}
function listen(s){
 const meter=s.ctx.createAnalyser()
 meter.fftSize=2048
 s.ctx.createMediaStreamSource(s.stream).connect(meter)
 const buf=new Float32Array(meter.fftSize)
 let voiced=0,quiet=0
 s.watch=setInterval(()=>{
  meter.getFloatTimeDomainData(buf)
  const level=Math.sqrt(buf.reduce((sum,v)=>sum+v*v,0)/buf.length)
  if(level>.012){voiced++;quiet=0}else quiet++
  if(voiced>=3&&quiet>=14)s.finish()
 },50)
}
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
 const rows=[Array(b.length+1).fill(Infinity)],trace=[]
 rows[0][0]=0
 for(const v of a){
  const prev=rows.at(-1),row=[Infinity],steps=[]
  b.forEach((w,j)=>{
   const d=1-v.reduce((s,t,k)=>s+t*w[k],0)
   const costs=[prev[j]+2*d,prev[j+1]+d+.08,row[j]+d+.08]
   const best=Math.min(...costs)
   row.push(best);steps.push(costs.indexOf(best))
  })
  rows.push(row);trace.push(steps)
 }
 const score=Math.round(100*Math.max(0,Math.min(1,1-rows.at(-1)[b.length]/(a.length+b.length)*1.45)))
 const parts=[0,0,0],weights=[0,0,0]
 let i=a.length,j=b.length
 while(i&&j){
  const k=Math.floor((i-1)*3/a.length),step=trace[i-1][j-1]
  const y=i-(step!==2),x=j-(step!==1)
  parts[k]+=rows[i][j]-rows[y][x];weights[k]+=step===0?2:1
  i=y;j=x
 }
 const distances=parts.map((v,k)=>v/Math.max(1,weights[k]))
 const max=Math.max(...distances),weak=distances.indexOf(max)
 const count=score>=70?3:score>=40?2:1
 let advice=''
 if(count<3){
  if(b.length<a.length*.5)advice='试着慢一点，把整个词读完。'
  else if(b.length>a.length*2)advice='跟着示范的节奏，把几个音连起来读吧。'
  else if(a.length>=9&&max-Math.min(...distances)>=.1)
   advice=['听听开头的第一个音，再跟着读一遍吧。','试着把中间的音和前后连起来读。','听听示范最后一个音是怎么收尾的吧。'][weak]
  else if(count===1)advice='先听一遍示范，再按自己的节奏读吧。'
 }
 return {score,count,advice}
}
const replay=document.getElementById('listenBack'),detail=document.getElementById('diagnosis')
let mine=null
function stopReplay(clear){
 if(!mine)return
 mine.pause();mine.currentTime=0;replay.textContent='回听自己'
 if(clear){URL.revokeObjectURL(mine.src);mine.removeAttribute('src');mine=null}
}
replay.onclick=async()=>{
 if(!mine)return
 if(!mine.paused)return stopReplay(false)
 interrupt()
 const audio=mine
 try{await audio.play();if(mine===audio&&!audio.paused)replay.textContent='停止回听'}
 catch{if(mine===audio)detail.textContent='播放失败，请重新录音。'}
}
function release(s){
 clearInterval(s.watch);clearTimeout(s.timer);s.stream?.getTracks().forEach(t=>t.stop())
}
function end(s,msg){
 if(active!==s)return
 active=null;release(s);s.ctx?.close();resetUI();out.textContent=msg
}
window.cancelRepeat=reset=>{stopPops();stopReplay(reset);if(active)end(active,hint);if(reset){resetUI();out.textContent=hint}}
window.addEventListener('pagehide',()=>window.cancelRepeat(true))
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.cancelRepeat()})
btn.onclick=async()=>{
 if(active){
  if(active.rec?.state==='recording')active.finish()
  else window.cancelRepeat()
  return
 }
 interrupt()
 const box=btn.parentElement,rect=box.getBoundingClientRect();if(rect.bottom>innerHeight-104||rect.top<0)box.scrollIntoView({block:"center"})
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){out.textContent='请使用支持录音的浏览器或新版安卓应用。';return}
 const s=active={},word=WordLookup.normalize(currentWord.word)
 btn.setAttribute('aria-label','取消跟读');out.textContent='正在准备英式示范…'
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
    const blob=new Blob(chunks,{type:rec.mimeType||chunks[0]?.type})
    const input=features(await s.ctx.decodeAudioData(await blob.arrayBuffer()))
    if(input.length<6)return end(s,'没听清，请靠近麦克风再读一次。')
    if(active!==s)return
    const {count,advice}=match(ref,input)
    const ctx=s.ctx;s.ctx=null
    end(s,count+' 颗星 · '+['勇敢开口，真棒！','读得不错，继续加油！','读得很棒！'][count-1])
    mine=new Audio(URL.createObjectURL(blob))
    mine.onended=()=>{replay.textContent='回听自己'}
    detail.textContent=advice
    award(count);playPops(ctx,count)
    if(btn.parentElement.getBoundingClientRect().bottom>innerHeight-105)btn.parentElement.scrollIntoView({block:'center'})
   }catch{end(s,'无法分析录音，请重试或更换浏览器。')}
  }
  s.finish=()=>{if(rec.state==='recording'){rec.stop();release(s);btn.removeAttribute('data-live');btn.setAttribute('aria-label','取消跟读');out.textContent='正在比对…'}}
  rec.start();btn.dataset.live='yes';btn.setAttribute('aria-label','结束跟读');out.textContent='请读 '+word+'，读完后停顿或点麦克风结束';listen(s)
  s.timer=setTimeout(s.finish,5000)
 }catch(e){end(s,e.name==='NotAllowedError'?'请在设置中允许麦克风权限后重试。':s.stream?'设备录音失败，请重试。':'示范或麦克风不可用，请检查网络和录音设备。')}
}
})()
