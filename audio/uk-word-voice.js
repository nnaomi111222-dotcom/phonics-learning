const UKWordVoice=(()=>{
 const version="uk-word-emma-v1";
 const pending=new Map(),inflight=new Map();
 let worker,nextId=0;

 function stop(){
  worker?.terminate();worker=null;
  for(const request of pending.values())request.finish(null);
 }

 function render(phonemes){
  if(!worker){
   worker=new Worker(new URL("audio/uk-word-voice-worker.js?v=149",document.baseURI),{type:"module"});
   worker.onerror=stop;
   worker.onmessage=({data})=>pending.get(data.id)?.finish(data.wav);
  }
  return new Promise((resolve,reject)=>{
   const id=++nextId,timer=setTimeout(stop,180000);
   pending.set(id,{finish(wav){
    clearTimeout(timer);pending.delete(id);
    if(wav)resolve(new Blob([wav],{type:"audio/wav"}));
    else reject(Error("英式整词录音暂时无法生成，请联网后重试。"));
   }});
   worker.postMessage({id,phonemes});
  });
 }

 async function generate(key,phonemes){
  const storage=await globalThis.caches?.open(version).catch(()=>null);
  const request=new URL("audio/.generated/"+encodeURIComponent(key),document.baseURI).href;
  const saved=await storage?.match(request).catch(()=>null);
  const wav=saved?await saved.blob():await render(phonemes);
  if(!saved&&storage)await storage.put(request,new Response(wav)).catch(()=>{});
  // Data URLs work across the parent page and its same-origin practice frame.
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(reader.error);
   reader.readAsDataURL(wav);
  });
 }

 async function get(word,ipa){
  if(!/^[a-z]{1,60}$/.test(word))return "";
  const raw=String(ipa||"").replace(/^\/|\/$/g,"");
  if(!/^[a-zɡɪæɒʊʌəɑɔɜθðʃʒŋːˈˌ.]{1,90}$/.test(raw))return "";
  const phonemes=raw.replaceAll(".","").replaceAll("r","ɹ")+".";
  const id=word+"|"+raw;
  if(!inflight.has(id))inflight.set(id,generate(id,phonemes).finally(()=>inflight.delete(id)));
  return inflight.get(id);
 }
 return {get};
})();
