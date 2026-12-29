// Student lookups never query a class roster or a teacher's word list.
window.StudentDictionary=(()=>{
 function usableIPA(value){
  const ipa=WordLookup.cleanIPA(value);
  const tokens=ukTokens(ipa);
  return ipa&&tokens.length&&tokens.every(token=>ukPlayer.key(token))?ipa:"";
 }
 const vowelPhones=new Set("ɪ e æ ɒ ʊ ʌ ə iː ɑː ɔː uː ɜː eɪ aɪ ɔɪ əʊ aʊ ɪə eə ʊə i u".split(" "));
 function splitBritishIPA(raw){
  if(/[.·]/.test(raw))return raw.split(/[.·]/).filter(Boolean);
  const phones=ukTokens(raw),vowels=phones.map((p,i)=>vowelPhones.has(p)?i:-1).filter(i=>i>=0);
  if(vowels.length<2)return [raw];
  const onset=new Set("bl br dr dw fl fr gl gr kl kr kw pl pr sk sl sm sn sp st sw tr tw θr ʃr spl spr str skr skw".split(" "));
  const marks=new Set();for(const m of raw.matchAll(/[ˈˌ]/g))marks.add(ukTokens(raw.slice(0,m.index)).length);
  let start=0;const result=[];
  for(let i=1;i<vowels.length;i++){
   const left=vowels[i-1],right=vowels[i];let split=right;
   const explicit=[...marks].find(n=>n>left&&n<=right);
   if(explicit!==undefined)split=explicit;
   else{
    const between=phones.slice(left+1,right);
    let n=0;
    for(let count=1;count<=Math.min(3,between.length);count++){
     const tail=between.slice(-count).join("");if(count===1&&!["ŋ","ʒ"].includes(tail)||onset.has(tail))n=count;
    }
    split=right-n;
    // A stressed short vowel ordinarily retains its following consonant when possible.
    if(split===left+1&&between.length&&["ɪ","e","æ","ɒ","ʊ","ʌ"].includes(phones[left])&&raw.includes("ˈ")&&!marks.has(split))split++;
   }
   result.push(phones.slice(start,split).join(""));start=split;
  }
  result.push(phones.slice(start).join(""));return result;
 }
 const overrides={
  pegasus:['ˈpeɡ.ə.səs','飞马；飞马座'],apples:['ˈæp.əlz','苹果（复数）'],oranges:['ˈɒr.ɪn.dʒɪz','橙子（复数）'],
  cats:['kæts','猫（复数）'],dogs:['dɒɡz','狗（复数）'],friends:['frendz','朋友们'],
  teddy:['ˈted.i','泰迪熊'],give:['ɡɪv','给；给予'],kind:['kaɪnd','友善的；种类'],
  open:['ˈəʊ.pən','打开；开着的'],plane:['pleɪn','飞机；平面'],very:['ˈver.i','非常'],
  information:['ˌɪn.fəˈmeɪ.ʃən','信息；资料'],astronaut:['ˈæs.trə.nɔːt','宇航员'],
  penguin:['ˈpeŋ.ɡwɪn','企鹅'],spider:['ˈspaɪ.də','蜘蛛'],giraffe:['dʒɪˈrɑːf','长颈鹿'],
  play:['pleɪ','玩；演奏'],playground:['ˈpleɪ.ɡraʊnd','操场；游乐场'],
  'ninety-nine':['ˌnaɪn.tiˈnaɪn','九十九'],pineapple:['ˈpaɪn.æp.əl','菠萝'],
  umbrella:['ʌmˈbrel.ə','雨伞'],sunshine:['ˈsʌn.ʃaɪn','阳光'],yacht:['jɒt','游艇'],
  'mother-in-law':['ˈmʌð.ər.ɪn.lɔː','婆婆；岳母'],watermelon:['ˈwɔː.tə.mel.ən','西瓜'],
  apple:['ˈæp.əl','苹果'],hello:['həˈləʊ','你好'],banana:['bəˈnɑː.nə','香蕉'],
  orange:['ˈɒr.ɪndʒ','橙子；橙色'],school:['skuːl','学校'],teacher:['ˈtiː.tʃə','老师'],
  pencil:['ˈpen.səl','铅笔'],student:['ˈstjuː.dənt','学生'],water:['ˈwɔː.tə','水'],
  elephant:['ˈel.ɪ.fənt','大象'],butterfly:['ˈbʌt.ə.flaɪ','蝴蝶'],rainbow:['ˈreɪn.bəʊ','彩虹'],
  computer:['kəmˈpjuː.tə','电脑'],dinosaur:['ˈdaɪ.nə.sɔː','恐龙'],beautiful:['ˈbjuː.tɪ.fəl','美丽的'],
  running:['ˈrʌn.ɪŋ','跑步；正在跑'],strawberry:['ˈstrɔː.bər.i','草莓'],library:['ˈlaɪ.brər.i','图书馆'],
  'ice-cream':['ˌaɪsˈkriːm','冰淇淋'],"don't":['dəʊnt','不要；不（do not 的缩写）'],
  photosynthesis:['ˌfəʊ.təʊˈsɪn.θə.sɪs','光合作用'],zebra:['ˈzeb.rə','斑马']
 }
 let bounds,engine,grammar
 const shards=new Map()
 async function read(url){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6000)
  try{
   const res=await fetch(url,{signal:ctrl.signal})
   if(!res.ok)throw Error('Dictionary unavailable')
   return await res.arrayBuffer()
  }finally{clearTimeout(timer)}
 }
 // One optional, compressed table that follows the same order as the dictionary shards.
 async function part(word){
  const item=await local(word);
  if(!item)return "";
  grammar??=read('lexicon/parts.bin').then(async bytes=>{
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
   return new Response(stream).json()
  }).catch(()=>{grammar=null;return []})
  return (await grammar)[item.shard]?.[item.index]||""
 }
 async function local(word){
  bounds??=read('lexicon/bounds.json').then(data=>JSON.parse(new TextDecoder().decode(data))).catch(e=>{bounds=null;throw e})
  const starts=await bounds
  let i=starts.length-1
  while(i>0&&word<starts[i])i--
  if(!shards.has(i)){
   if(shards.size>=3)shards.delete(shards.keys().next().value)
   shards.set(i,read('lexicon/'+i+'.bin').then(async bytes=>{
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return '\n'+await new Response(stream).text()
   }).catch(e=>{shards.delete(i);throw e}))
  }
  const text=await shards.get(i),pos=text.indexOf('\n'+word+'\t')
  if(pos<0)return null
  const line=text.slice(pos+word.length+2,text.indexOf('\n',pos+1))
  return {shard:i,index:text.slice(0,pos).split("\n").length-1,phones:line.split('\t')[0],meaning:line.slice(line.indexOf('\t')+1).replace(/\s+/g,' ')}
 }
 // eSpeak marks stressed vowels. Place the primary mark before the syllable
 // for display and use the IPA symbols supported by the British clip player.
 function toIPA(phones,word){
  let s=phones.replace(/[\sˌ]/g,'').replace(/ɹ/g,'r').replace(/ɐ/g,'ə').replace(/ɛ/g,'e').replace(/iə/g,'ɪə').replace(/a(?![ɪʊ])/g,'æ')
  if(/(?:y|ee|ie)$/i.test(word))s=s.replace(/([^aeɔ])ɪ$/,'$1i')
  const mark=s.indexOf('ˈ'),plain=s.replace(/ˈ/g,'')
  const tokens=ukTokens(plain)
  if(!tokens.length||!tokens.every(t=>ukPlayer.key(t)))return ''
  const vowelCount=tokens.filter(t=>vowelPhones.has(t)).length
  if(vowelCount<2||mark<0)return usableIPA(plain)
  const before=ukTokens(s.slice(0,mark)).filter(t=>vowelPhones.has(t)).length
  const parts=splitBritishIPA(before===0?'ˈ'+plain:plain)
  if(!parts[before])return usableIPA(plain)
  parts[before]='ˈ'+parts[before]
  return usableIPA(parts.join('.').replace('.ˈ','ˈ'))
 }
 async function estimate(word){
  // Only load the pinned English phonemizer when the spelling isn't indexed.
  engine??=(async()=>{
   const res=await fetch('https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js',{
    integrity:'sha384-w+2+zdHrz1bNypuNWcuFSZ+lMZIDvqjQsAHIHSu/L7QRv91/YI4G2Q7kypzaCtEx',
    credentials:'omit',referrerPolicy:'no-referrer'
   })
   if(!res.ok)throw Error('Phonemizer unavailable')
   const url=URL.createObjectURL(new Blob([await res.arrayBuffer()],{type:'text/javascript'}))
   try{return await import(url)}finally{URL.revokeObjectURL(url)}
  })().catch(e=>{engine=null;throw e})
  const {phonemize}=await engine
  const result=await phonemize(word,'en-gb-x-rp')
  return toIPA(result.join(''),word)
 }
 async function lookup(word){
  if(!WordLookup.valid(word))throw Error('Invalid word')
  if(Object.hasOwn(overrides,word)){
   const [ipa,meaning]=overrides[word]
   return {ipa:usableIPA(ipa),meaning}
  }
  const row=await local(word).catch(()=>null)
  const ref=row&&toIPA(row.phones,word)
  if(ref)return {ipa:ref,meaning:row.meaning,estimated:true}
  const [online,guess]=await Promise.all([
   WordLookup.lookup(word).catch(()=>null),
   Promise.race([estimate(word).catch(()=>''),new Promise(resolve=>setTimeout(()=>resolve(''),6500))])
  ])
  const verified=usableIPA(online?.ipa)
  return {ipa:verified||guess,estimated:!verified&&!!guess,meaning:row?.meaning||online?.meaning||''}
 }
 return {lookup,part,splitBritishIPA}
})()
