// Unlock playback inside the same user gesture that opens the completion screen.
window.assignmentVictory=(()=>{
 const screen=document.getElementById('completion')
 let context,buffer,source,fallback
 function prepare(){
  if(!window.AudioContext&&!window.webkitAudioContext)return
  try{
   context??=new (window.AudioContext||window.webkitAudioContext)()
   if(context.state!=='running')context.resume().catch(()=>{})
   buffer??=fetch('victory.mp3').then(r=>r.arrayBuffer()).then(bytes=>context.decodeAudioData(bytes)).catch(()=>null)
  }catch{}
 }
 async function cheer(){
  const decoded=await buffer
  if(!screen.open)return
  if(!decoded||context.state!=='running'){
   fallback=new Audio('victory.mp3');fallback.play().catch(()=>{})
   return
  }
  source=context.createBufferSource()
  source.buffer=decoded
  source.connect(context.destination)
  source.start()
 }
 function quiet(){
  if(source){source.stop();source.disconnect();source=null}
  if(fallback){fallback.pause();fallback=null}
  if(typeof cancelVoice==="function")cancelVoice()
 }
 function celebrate(queue){
  if(screen.open)return
  prepare()
  document.getElementById('finishedName').textContent=queue.title||'课堂作业'
  document.getElementById('finishedCount').textContent=queue.words.length+' / '+queue.words.length
  const colors=['#ffb527','#23bd86','#ff8373','#50bdef','#b694ff']
  const confetti=screen.querySelector('.confetti')
  confetti.replaceChildren()
  for(let i=0;i<42;i++){
   const piece=document.createElement('i')
   piece.style.cssText='left:'+Math.random()*100+'%;background:'+colors[i%5]+';--drift:'+(Math.random()*110-55)+'px;animation-duration:'+(1.6+Math.random()*1.6)+'s;animation-delay:'+Math.random()*.65+'s'
   confetti.append(piece)
  }
  if(typeof interrupt==="function")interrupt()
  if(screen.showModal)screen.showModal()
  else{
   screen.setAttribute('open','')
   screen.style.cssText='display:block;position:fixed;inset:0;z-index:1000'
  }
  cheer().catch(()=>{})
 }
 function review(){
  if(screen.close)screen.close()
  else{
   quiet()
   screen.removeAttribute('open')
   screen.style.display='none'
  }
 }
 screen.addEventListener('close',quiet)
 window.addEventListener('pagehide',()=>{if(screen.open)quiet()})
 document.getElementById('finishHome').onclick=()=>{quiet();location.replace('index.html')}
 document.getElementById('finishReview').onclick=review
 return {celebrate}
})()
