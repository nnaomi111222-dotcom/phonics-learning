const WholeWords=Object.freeze({"fog":"audio/whole/fog.mp3","add":"audio/whole/add.mp3","back":"audio/whole/back.mp3","bag":"audio/whole/bag.mp3","big":"audio/whole/big.mp3","black":"audio/whole/black.mp3","cake":"audio/whole/cake.mp3","climb":"audio/whole/climb.mp3","cook":"audio/whole/cook.mp3","count":"audio/whole/count.mp3","cry":"audio/whole/cry.mp3","cup":"audio/whole/cup.mp3","dark":"audio/whole/dark.mp3","dog":"audio/whole/dog.mp3","duck":"audio/whole/duck.mp3","egg":"audio/whole/egg.mp3","foggy":"audio/whole/foggy.mp3","girl":"audio/whole/girl.mp3","green":"audio/whole/green.mp3","hand":"audio/whole/hand.mp3","lake":"audio/whole/lake.mp3","sock":"audio/whole/sock.mp3","tail":"audio/whole/tail.mp3","time":"audio/whole/time.mp3"});

// Use known local recordings first; an explicit UK dictionary clip next;
// only a device voice labelled en-GB as last resort, never a US/default voice.
const WholePronunciation=(()=>{
 const cache=new Map();
 function local(word){const w=String(word).toLowerCase();return Object.hasOwn(ukLessons,w)&&ukLessons[w]?.audio?.[0] ? "data:audio/mpeg;base64,"+ukLessons[w].audio[0] : Object.hasOwn(ukExamples,w)&&!["doc","tor"].includes(w)?"data:audio/mpeg;base64,"+ukExamples[w]:Object.hasOwn(WholeWords,w)?WholeWords[w]:""}
 async function remote(word){
  if(!cache.has(word))cache.set(word,(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
   try{
    const r=await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(word),{signal:controller.signal});
    if(!r.ok)return "";
    const entries=await r.json(),entry=entries.find(e=>String(e.word||"").toLowerCase()===word);
    const p=WordLookup.british(entry),url=String(p?.audio||"").replace(/^\/\//,"https://");
    return /^https:\/\//.test(url)?url:"";
   }catch{return ""}finally{clearTimeout(timer)}
  })());
  const url=await cache.get(word);if(!url)cache.delete(word);return url;
 }
 let playing=null;
 function cancel(){if(playing)playing()}
 async function speak(word,keep=()=>true){
  const synth=window.speechSynthesis;if(!synth||!window.SpeechSynthesisUtterance)throw Error("暂无英式整词录音；此设备也没有可用的英式语音。");
  let voice=synth.getVoices().find(v=>/^en[-_]GB$/i.test(v.lang));
  if(!voice){await new Promise(r=>setTimeout(r,400));voice=synth.getVoices().find(v=>/^en[-_]GB$/i.test(v.lang))}
  if(!keep())return false;
  if(!voice)throw Error("暂无英式整词录音；请安装或启用 English (United Kingdom) 语音。");
  return new Promise((resolve,reject)=>{
   const u=new SpeechSynthesisUtterance(word);u.voice=voice;u.lang="en-GB";u.rate=.88;u.pitch=1;
   let timer;let finished=false;
   function finish(e){if(finished)return;finished=true;clearTimeout(timer);if(playing===stop)playing=null;u.onend=u.onerror=null;e?reject(e):resolve(true)}
   function stop(){synth.cancel();finish()}
   playing=stop;u.onend=()=>finish();u.onerror=()=>finish(Error("英式整词语音播放失败。"));
   timer=setTimeout(()=>{synth.cancel();finish(Error("英式整词语音播放超时。"))},12000);synth.speak(u);
  })
 }
 async function lesson(word,ipa){
 const example=WordInfo.lookup.get(word);
 if(example&&IPASynthesis.wholeText(example.ipa)===IPASynthesis.wholeText(ipa)){
  const clip=await WordInfo.clip(word);
  if(clip)return "data:audio/mpeg;base64,"+clip;
 }
 const known=Object.hasOwn(WordLookup.entries,word)&&WordLookup.entries[word][0];
 if(known&&IPASynthesis.wholeText(known)===IPASynthesis.wholeText(ipa)){
  const local=WholePronunciation.local(word);
  if(local)return local;
 }
 if(!ipa)return "";
 const blob=await IPASynthesis.word(ipa).catch(()=>null);
 if(!blob)return "";
 return new Promise(resolve=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>resolve("");
  reader.readAsDataURL(blob);
 });
}
 return {local,remote,speak,cancel,lesson};
})();
