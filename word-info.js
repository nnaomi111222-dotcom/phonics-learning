// Parts of speech describe the sense on the card, e.g. draw = 画画, thought = 想法.
const WordInfo=(()=>{
 const labels={
  n:["n.","名词"],v:["v.","动词"],a:["adj.","形容词"],d:["adv.","副词"],
  p:["prep.","介词"],r:["pron.","代词"],m:["num.","数词"],t:["det.","限定词"],
  c:["conj.","连词"],i:["interj.","感叹词"],b:["art.","冠词"],u:["aux.","助动词"],
  modal:["modal","情态动词"]
 };
 const entries=new Map();
 const classes={
  n:`wall autumn fault corn sport horse strawberry dawn door floor daughter thought pen pig apple rabbit bubble
   top butter day key kite school game fish fan phone van bath tooth mother sun city ice zoo buzz nose rose shop nation
   chef vision television treasure hat chair cheese watch match jam giant bridge moon map summer lamb dinner knee knife
   ring pink bank leg bell hill red carrot yellow wind gym head bread box book son teacher tea sea field star class food
   blue soup bird word rain sky night light pie boy toy coin oil boat coat snow cow brown house mouth ear deer hair bear tour
   bag bed letter dog middle cat cup duck sock egg ship hand lake doctor green car girl tail
   back black cake fog time bottle buddy daddy ticket pegasus apples oranges cats dogs friends teddy plane
   information astronaut penguin spider giraffe playground pineapple umbrella sunshine yacht mother-in-law watermelon
   banana orange pencil student water elephant butterfly rainbow computer dinosaur library ice-cream photosynthesis zebra`,
  v:`walk talk draw caught pour go laugh think sit kiss measure jump sing run write build want put love see grew turn
   hurt learn play grow care share cure add climb cook count cry give open running`,
  a:"tall happy wrong young wet white hot good full calm pure foggy big dark better kind beautiful",
  d:"off when ago near here very",p:"of about",r:"this that they who whose you he",t:"her my enough",
  m:"four ten five three zero nine eight ninety-nine",i:"yes no hello",modal:"could",u:"don't"
 };
 for(const [tag,words] of Object.entries(classes))for(const w of words.trim().split(/\s+/))entries.set(w,tag);
 const lookup=new Map();
 const stems=new Map(ipaGuide.map(([symbol,name])=>[symbol,name]));
 for(const [symbol,rows] of Object.entries(ipaPatterns)){
  for(const [word,ipa,meaning] of Object.values(rows).flat()){
   if(!lookup.has(word))lookup.set(word,{ipa:"/"+ipa+"/",meaning,stem:stems.get(symbol)});
  }
 }
 const packs=new Map();
 async function clip(word){
  const stem=lookup.get(word)?.stem;
  if(!stem)return "";
  if(!packs.has(stem)){
   if(packs.size>=3)packs.delete(packs.keys().next().value);
   packs.set(stem,fetch("audio/patterns/"+stem+".json").then(r=>{
    if(!r.ok)throw Error();return r.json();
   }).catch(()=>{packs.delete(stem);return null}));
  }
  return (await packs.get(stem))?.[word]||"";
 }
 function part(word,meaning="",tag=""){
  // Respect an explicit grammatical label supplied by a teacher.
  const label=meaning.match(/^\s*(adj|adv|n|v|vi|vt|prep|pron|num|det|conj|interj|art|aux)\./i)?.[1]?.toLowerCase();
  if(label)return Object.values(labels).find(([abbr])=>abbr===label+".")||labels.v;
  const example=lookup.get(word);
  if(example&&meaning&&example.meaning!==meaning){
   if(word==="thought"&&/想过|认为|思考了/.test(meaning))return labels.v;
   if(word==="watch"&&/看|观察/.test(meaning))return labels.v;
   if(word==="match"&&/匹配/.test(meaning))return labels.v;
  }
  return labels[entries.get(word)||tag]||null;
 }
 return {lookup,clip,part};
})();
