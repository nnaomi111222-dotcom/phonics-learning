const WholeWords=Object.freeze({"fog":"audio/whole/fog.mp3","add":"audio/whole/add.mp3","back":"audio/whole/back.mp3","bag":"audio/whole/bag.mp3","big":"audio/whole/big.mp3","black":"audio/whole/black.mp3","cake":"audio/whole/cake.mp3","climb":"audio/whole/climb.mp3","cook":"audio/whole/cook.mp3","count":"audio/whole/count.mp3","cry":"audio/whole/cry.mp3","cup":"audio/whole/cup.mp3","dark":"audio/whole/dark.mp3","dog":"audio/whole/dog.mp3","duck":"audio/whole/duck.mp3","egg":"audio/whole/egg.mp3","foggy":"audio/whole/foggy.mp3","girl":"audio/whole/girl.mp3","green":"audio/whole/green.mp3","hand":"audio/whole/hand.mp3","lake":"audio/whole/lake.mp3","sock":"audio/whole/sock.mp3","tail":"audio/whole/tail.mp3","time":"audio/whole/time.mp3"});

// Prefer complete UK recordings. Assignment callers can opt into the British neural voice.
const WholePronunciation=(()=>{
 const cache=new Map();
 function local(word){
  if(Object.hasOwn(WholeWords,word))return WholeWords[word];
  const clip=Object.hasOwn(ukLessons,word)?ukLessons[word].audio[0]:
   Object.hasOwn(ukExamples,word)&&!["doc","tor"].includes(word)?ukExamples[word]:"";
  return clip?"data:audio/mpeg;base64,"+clip:"";
 }
 const key=ipa=>String(ipa||"").replace(/\(r\)|[\s/.·ˌ]/g,"").replace(/r$/,"").replace(/:/g,"ː").replace(/ɹ/g,"r").replace(/g/g,"ɡ").replace(/ɛ/g,"e").replace(/ˈ/g,"");
 function matches(a,b){
  if(!b)return true;
  if(key(a)!==key(b))return false;
  if(!a.includes("ˈ")||!b.includes("ˈ"))return true;
  const stress=s=>(key(s.split("ˈ")[0]).match(/[æɑeɪɒɔʊʌəɜiua]/g)||[]).length;
  return stress(a)===stress(b);
 }
 async function remote(word,ipa){
  if(!WordLookup.valid(word))return "";
  const id=word+"|"+ipa;
  if(!cache.has(id))cache.set(id,(async()=>{
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5500);
   try{
    const res=await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(word),{signal:ctrl.signal});
    if(!res.ok)return "";
    for(const e of await res.json()){
     if(WordLookup.normalize(e.word)!==word)continue;
     for(const p of e.phonetics||[]){
      const url=String(p.audio||"").replace(/^\/\//,"https://");
      if(!/^https:\/\//.test(url)||!WordLookup.british({phonetics:[p]}))continue;
      if(ipa&&(!p.text||!matches(p.text,ipa)))continue;
      return url;
     }
    }
   }catch{}finally{clearTimeout(timer)}
   return "";
  })());
  const url=await cache.get(id);if(!url)cache.delete(id);return url;
 }
 async function lesson(word,ipa,{generate=false}={}){
  const known=Object.hasOwn(WordLookup.entries,word)&&WordLookup.entries[word][0];
  if(known&&matches(known,ipa)){
   const url=local(word);if(url)return url;
  }
  const example=WordInfo.lookup.get(word);
  if(example&&matches(example.ipa,ipa)){
   const clip=await WordInfo.clip(word);
   if(clip)return "data:audio/mpeg;base64,"+clip;
  }
  const recording=await remote(word,ipa);
  if(recording||!generate)return recording;
  return UKWordVoice.get(word,ipa);
 }
 async function prepareWords(rows){
  for(const row of rows){
   const w=WordLookup.normalize(row.word);
   if(WordLookup.valid(w))await lesson(w,row.ipa_uk).catch(()=>"");
  }
 }
 return {local,remote,lesson,prepareWords};
})();
