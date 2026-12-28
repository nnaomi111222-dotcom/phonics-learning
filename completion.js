// Unlock playback inside the same user gesture that starts the lesson.
window.assignmentVictory=(()=>{
 const screen=document.getElementById('completion')
 let context,buffer,source,shown=false
 function prepare(){
  if(shown||!window.AudioContext&&!window.webkitAudioContext)return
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
   playRecordingFallback('victory.mp3').catch(()=>{})
   return
  }
  source=context.createBufferSource()
  source.buffer=decoded
  source.connect(context.destination)
  source.start()
 }
 function quiet(){
  if(source){source.stop();source.disconnect();source=null}
  if(shown&&cancelVoice)cancelVoice()
 }
 function celebrate(queue){
  if(shown)return
  shown=true
  document.getElementById('finishedName').textContent=queue.title||'课堂作业'
  document.getElementById('finishedCount').textContent=queue.words.length+' / '+queue.words.length
  const colors=['#ffb527','#23bd86','#ff8373','#50bdef','#b694ff']
  const confetti=screen.querySelector('.confetti')
  for(let i=0;i<42;i++){
   const piece=document.createElement('i')
   piece.style.cssText='left:'+Math.random()*100+'%;background:'+colors[i%5]+';--drift:'+(Math.random()*110-55)+'px;animation-duration:'+(1.6+Math.random()*1.6)+'s;animation-delay:'+Math.random()*.65+'s'
   confetti.append(piece)
  }
  interrupt()
  screen.showModal()
  cheer().catch(()=>{})
 }
 function mark(queue,id){
  if(!queue||queue.kind!=='assignment')return
  const word=queue.words.find(w=>w.id===id)
  if(!word||word.done)return
  word.done=true
  try{sessionStorage.setItem('phonics.study.queue.v1',JSON.stringify(queue))}catch{}
  if(queue.words.every(w=>w.done))celebrate(queue)
 }
 screen.addEventListener('close',quiet)
 window.addEventListener('pagehide',quiet)
 document.getElementById('finishHome').onclick=()=>{quiet();location.replace('index.html')}
 document.getElementById('finishReview').onclick=()=>screen.close()
 return {prepare,mark}
})()
