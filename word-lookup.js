// Shared British-only word lookup. Never treat ambiguous pronunciation data as
// British. External services may be unavailable; callers keep manual inputs.
const WordLookup=(()=>{
 const entries=Object.freeze({
  add:['/æd/','加；添加'],bed:['/bed/','床'],car:['/kɑː/','汽车'],cat:['/kæt/','猫'],
  dog:['/dɒɡ/','狗'],hand:['/hænd/','手'],ship:['/ʃɪp/','轮船'],tail:['/teɪl/','尾巴'],
  time:['/taɪm/','时间'],
  back:['/bæk/','背部；后面'],bag:['/bæɡ/','包'],big:['/bɪɡ/','大的'],black:['/blæk/','黑色'],cake:['/keɪk/','蛋糕'],climb:['/klaɪm/','攀爬'],cook:['/kʊk/','烹饪'],count:['/kaʊnt/','数数'],cry:['/kraɪ/','哭'],cup:['/kʌp/','杯子'],dark:['/dɑːk/','黑暗的'],duck:['/dʌk/','鸭子'],egg:['/eɡ/','鸡蛋'],fog:['/fɒɡ/','雾'],foggy:['/ˈfɒɡ.i/','有雾的'],girl:['/ɡɜːl/','女孩'],green:['/ɡriːn/','绿色'],lake:['/leɪk/','湖'],sock:['/sɒk/','袜子'],
  doctor:['/ˈdɒk.tə/','医生'],better:['/ˈbet.ə/','更好'],bottle:['/ˈbɒt.əl/','瓶子'],
  buddy:['/ˈbʌd.i/','伙伴'],daddy:['/ˈdæd.i/','爸爸'],letter:['/ˈlet.ə/','信件、字母'],
  middle:['/ˈmɪd.əl/','中间'],ticket:['/ˈtɪk.ɪt/','票']
 });
 const valid=w=>/^[a-z]+(?:['-][a-z]+)*$/i.test(String(w||"").trim())&&String(w).length<=60;
 function normalize(w){return String(w||"").trim().toLowerCase()}
 function cleanIPA(value){
  const s=String(value||"").trim();
  if(!s||s.length>120||/[ɚɝ]|oʊ|æʊ/.test(s))return "";
  if(!/^[/\[]?[\p{L}\p{M}ːˈˌ.·()\sɡʔ‿]+[/\]]?$/u.test(s))return "";
  return "/"+s.replace(/^[/\[]|[/\]]$/g,"")+"/";
 }
 function british(entry){
  return (entry?.phonetics||[]).find(p=>/[-_]uk(?:[._-]|$)|[-_]gb(?:[._-]|$)|uk_pron/i.test(p.audio||""));
 }
 async function fetchJSON(url,timeout=8000){
  const controller=new AbortController(),id=setTimeout(()=>controller.abort(),timeout);
  try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw Error("词典暂不可用");return await response.json()}finally{clearTimeout(id)}
 }
 async function lookup(raw){
  const word=normalize(raw);if(!valid(word))throw Error("请填写一个英文单词。");
  if(Object.hasOwn(entries,word)){const [ipa,meaning]=entries[word];return {word,ipa,meaning,source:"内置英式词库",audio:""}}
  let entry=null,meaning="",audio="",ipa="";
  const [dictionary,translation]=await Promise.allSettled([
   fetchJSON("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(word)),
   fetchJSON("https://api.mymemory.translated.net/get?q="+encodeURIComponent(word)+"&langpair=en|zh-CN")
  ]);
  if(dictionary.status==="fulfilled"&&Array.isArray(dictionary.value))
   entry=dictionary.value.find(e=>normalize(e.word)===word)||null;
  const uk=british(entry);
  if(uk){ipa=cleanIPA(uk.text);audio=String(uk.audio||"");if(audio.startsWith("//"))audio="https:"+audio;if(!/^https:\/\//.test(audio))audio=""}
  if(translation.status==="fulfilled"&&translation.value?.responseStatus===200){
   const s=String(translation.value.responseData?.translatedText||"").trim();
   if(/[\u3400-\u9fff]/.test(s)&&s.length<=300&&!/MYMEMORY WARNING/i.test(s))meaning=s;
  }
  if(!entry&&!meaning)throw Error("暂时无法查询该词，可手动填写音标和中文释义。");
  return {word,ipa,meaning,audio,source:"在线词典与机器翻译（待核对）"};
 }
 return {lookup,valid,normalize,cleanIPA,british,entries};
})();
