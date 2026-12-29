// Independent IPA synthesis. The model receives the phonemes, never the spelling of a fragment.
// British female voice, natural speed, full waveform. Only new/missing recordings use this path.
const IPASynthesis=(()=>{
 const modelId="onnx-community/Kokoro-82M-v1.0-ONNX";
 const moduleUrl="https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";
 const voice="bf_emma",version="kokoro82m-v1-q8-bf-emma-1";
 const memory=new Map();let engine=null,queue=Promise.resolve();
 const phonemeText=raw=>String(raw).replace(/\(r\)|\(ɹ\)/g,"").replace(/[\/\[\].·\s͡]/g,"").replace(/:/g,"ː").replace(/[rɹ]$/,"").replace(/r/g,"ɹ").replace(/g/g,"ɡ").replace(/tʃ/g,"ʧ").replace(/dʒ/g,"ʤ").replace(/ɛ/g,"e");
 // Kokoro British pronunciation symbols, one independent utterance per word.
 function wholeText(raw){
  const phones=phonemeText(raw).replace(/eɪ/g,"A").replace(/aɪ/g,"I").replace(/ɔɪ/g,"Y")
   .replace(/əʊ/g,"Q").replace(/aʊ/g,"W").replace(/eə/g,"ɛː").replace(/e/g,"ɛ");
  const values=phones.split(/([ˈˌ])/);
  let stress=values.length===1?"ˈ":"",out="";
  for(const value of values){
   if(value==="ˈ"||value==="ˌ"){stress=value;continue}
   if(!value)continue;
   out+=value.replace(/[AIYQWæɑɛɪɒɔʊʌəɜiu]/,v=>stress+v);
   stress="";
  }
  return out;
 }
 function load(){
  if(!engine)engine=import(moduleUrl).then(({KokoroTTS})=>KokoroTTS.from_pretrained(modelId,{dtype:"q8",device:"wasm"})).catch(e=>{engine=null;throw e});
  return engine;
 }
 function storage(){return new Promise(resolve=>{try{const req=indexedDB.open("phonics-ipa-audio-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("audio");req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null)}catch{resolve(null)}})}
 async function read(key){try{const db=await storage();if(!db)return null;return await new Promise(resolve=>{const tx=db.transaction("audio","readonly"),req=tx.objectStore("audio").get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);tx.oncomplete=()=>db.close()})}catch{return null}}
 async function save(key,blob){try{const db=await storage();if(!db)return;const tx=db.transaction("audio","readwrite");tx.objectStore("audio").put(blob,key);tx.oncomplete=tx.onerror=()=>db.close()}catch{}}
 function wav(raw){
  const samples=raw.audio,sr=raw.sampling_rate||24000;
  if(!samples||samples.length<sr*.09||samples.length>sr*20||!samples.every(Number.isFinite)||!samples.some(x=>Math.abs(x)>.007))throw Error("生成的音节音频无效");
  const data=new ArrayBuffer(44+samples.length*2),v=new DataView(data);
  const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  str(0,"RIFF");v.setUint32(4,data.byteLength-8,true);str(8,"WAVE");str(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,"data");v.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++)v.setInt16(44+2*i,Math.max(-1,Math.min(1,samples[i]))*32767,true);
  return new Blob([data],{type:"audio/wav"});
 }
 // Only the phonetic transcription is handed to the worker. The browser UI,
 // playback cancellation and all storage stay on the main thread.
 async function generate(input,whole){
  const tts=await load();
  const {input_ids}=tts.tokenizer(input,{truncation:false});
  if(input_ids.dims.at(-1)!==Array.from(input).length+2)throw Error("音标模型未完整识别音素");
  return wav(await tts.generate_from_ids(input_ids,{voice:whole?"bf_alice":voice,speed:1}));
 }
 if(typeof document==="undefined"){
  self.onmessage=async({data})=>{
   try{self.postMessage({blob:await generate(data.input,data.whole)})}
   catch(e){self.postMessage({error:e.message||"语音合成失败"})}
  };
  return;
 }
 const workerURL=document.currentScript?.src;
 let worker,workerBlocked=false;
 function synthesize(input,whole){
  if(workerBlocked||!workerURL||typeof Worker==="undefined")return generate(input,whole);
  try{worker??=new Worker(workerURL,{type:"module"})}catch{return generate(input,whole)}
  // get() queues work, so only one job owns these callbacks at a time.
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{
    worker.terminate();worker=null;
    reject(Error("语音合成超时"));
   },89000);
   worker.onmessage=({data})=>{
    clearTimeout(timer);
    if(data.blob)resolve(data.blob);else reject(Error(data.error));
   };
   worker.onerror=()=>{
    clearTimeout(timer);
    worker.terminate();worker=null;
    workerBlocked=true;
    resolve(generate(input,whole));
   };
   worker.postMessage({input,whole});
  });
 }
 function get(raw,keep=()=>true,whole=false){
  const phonemes=phonemeText(raw);
  if(!phonemes||phonemes.length>120||!/^[a-zɡɹɪæɒʊʌəɑɔɜθðʃʒŋʧʤːˈˌ]+$/u.test(phonemes))return Promise.reject(Error("音标暂不支持独立合成"));
  // A full stop requests a complete, falling standalone utterance; no spoken extra vowel.
  const input=(whole?wholeText(raw):phonemes)+".",key=(whole?"whole-bf-alice-v1":version)+":"+input;
  if(memory.has(key))return memory.get(key);
  const task=queue.catch(()=>{}).then(async()=>{
   const cached=await read(key);if(cached?.size>44)return cached;
   const blob=await synthesize(input,whole);
   save(key,blob);return blob;
  });
  queue=task;
  memory.set(key,task);task.catch(()=>{if(memory.get(key)===task)memory.delete(key)});
  if(memory.size>64)memory.delete(memory.keys().next().value);
  return task;
 }
 function word(ipa){return get(ipa,undefined,true)}
 async function prepareWords(rows){
  // Queue locally without delaying a successful import. Other devices regenerate on first use.
  const pending=new Set(rows.map(r=>r.ipa_uk).filter(Boolean));
  for(const ipa of pending){
   try{await word(ipa)}catch(e){
    if(!String(e.message).includes("音标暂不支持"))break;
   }
  }
 }
 return {get,phonemeText,wholeText,word,prepareWords};
})();
