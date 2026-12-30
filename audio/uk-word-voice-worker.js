// Kokoro generates the full utterance from the lesson's British IPA.
let engine;
let queue=Promise.resolve();

function load(){
 return engine??=import("https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js")
  .then(({KokoroTTS})=>KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX",{dtype:"q8",device:"wasm"}))
  .catch(error=>{engine=null;throw error});
}

self.onmessage=({data:{id,phonemes}})=>{
 queue=queue.then(async()=>{
  try{
   const voice=await load();
   const {input_ids}=voice.tokenizer(phonemes);
   const audio=await voice.generate_from_ids(input_ids,{voice:"bf_emma",speed:0.97});
   const wav=audio.toWav();
   if(!(wav instanceof ArrayBuffer)||wav.byteLength<5800||wav.byteLength>480000)throw Error("Invalid word audio");
   self.postMessage({id,wav},[wav]);
  }catch{
   self.postMessage({id,error:"英式整词录音暂时无法生成，请联网后重试。"});
  }
 });
};
