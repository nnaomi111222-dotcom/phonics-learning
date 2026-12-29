// Boundaries between graphemes. Unlisted regular spellings use one letter per sound.
const GroupStudy=(()=>{
 const special={
  walk:"w al k",wall:"w al l",tall:"t al l",talk:"t al k",
  autumn:"au t u mn",fault:"f au l t",corn:"c or n",sport:"s p or t",horse:"h or se",
  draw:"d r aw",strawberry:"s t r aw b e rr y",dawn:"d aw n",door:"d oor",floor:"f l oor",
  daughter:"d augh t er",caught:"c augh t",thought:"th ough t",four:"f our",pour:"p our",
  apple:"a pp · le",happy:"h a pp y",rabbit:"r a bb i t",bubble:"b u bb · le",
  letter:"l e tt er",butter:"b u tt er",day:"d ay",add:"a dd",middle:"m i dd · le",
  key:"k ey",kite:"k i…e t",duck:"d u ck",sock:"s o ck",school:"s ch oo l",game:"g a…e m",
  egg:"e gg",foggy:"f o gg y",fish:"f i sh",off:"o ff",phone:"ph o…e n",laugh:"l au gh",
  enough:"e n ou gh",five:"f i…e v",think:"th i n k",three:"th r ee",bath:"b a th",tooth:"t oo th",
  this:"th i s",that:"th a t",mother:"m o th er",they:"th ey",kiss:"k i ss",ice:"i…e c",
  buzz:"b u zz",nose:"n o…e s",rose:"r o…e s",ship:"sh i p",shop:"sh o p",nation:"n a ti o n",
  chef:"ch e f",vision:"v i si o n",television:"t e l e v i si o n",measure:"m ea s ure",
  treasure:"t r ea s ure",who:"wh o",whose:"wh o se",chair:"ch air",cheese:"ch ee se",
  watch:"w a tch",match:"m a tch",bridge:"b r i dge",moon:"m oo n",summer:"s u mm er",
  lamb:"l a mb",climb:"c l i mb",nine:"n i…e n",dinner:"d i nn er",knee:"kn ee",
  knife:"kn i…e f",sing:"s i ng",ring:"r i ng",lake:"l a…e k",bell:"b e ll",hill:"h i ll",
  carrot:"c a rr o t",write:"wr i…e t",wrong:"wr o ng",yellow:"y e ll ow",you:"y ou",young:"y ou ng",
  white:"wh i…e t",when:"wh e n",build:"b ui l d",head:"h ea d",bread:"b r ea d",
  box:"b o x ·",book:"b oo k",good:"g oo d",full:"f u ll",could:"c ou ld",love:"l o ve",
  about:"a b ou t",teacher:"t ea ch er",doctor:"d o c t or",see:"s ee",green:"g r ee n",
  tea:"t ea",sea:"s ea",field:"f ie l d",car:"c ar",star:"s t ar",class:"c l a ss",calm:"c al m",
  food:"f oo d",blue:"b l ue",grew:"g r ew",soup:"s ou p",bird:"b ir d",girl:"g ir l",
  turn:"t ur n",hurt:"h ur t",her:"h er",learn:"l ear n",word:"w or d",play:"p l ay",
  rain:"r ai n",tail:"t ai l",eight:"eigh t",night:"n igh t",light:"l igh t",pie:"p ie",
  boy:"b oy",toy:"t oy",coin:"c oi n",oil:"oi l",boat:"b oa t",coat:"c oa t",
  snow:"s n ow",grow:"g r ow",cow:"c ow",brown:"b r ow n",house:"h ou se",mouth:"m ou th",
  ear:"ear",near:"n ear",deer:"d eer",here:"h ere",hair:"h air",care:"c are",share:"sh are",
  bear:"b ear",zoo:"z oo",pure:"p · ure",cure:"c · ure",tour:"t our"
 };
 const chunks={
  autumn:"au;tumn",strawberry:"straw;ber;ry",daughter:"daugh;ter",apple:"ap;ple",
  happy:"hap;py",rabbit:"rab;bit",bubble:"bub;ble",letter:"let;ter",butter:"but;ter",
  middle:"mid;dle",foggy:"fog;gy",enough:"e;nough",mother:"moth;er",city:"cit;y",
  zero:"ze;ro",nation:"na;tion",vision:"vi;sion",television:"tel;e;vi;sion",
  measure:"meas;ure",treasure:"treas;ure",giant:"gi;ant",summer:"sum;mer",dinner:"din;ner",
  carrot:"car;rot",yellow:"yel;low",about:"a;bout",ago:"a;go",teacher:"tea;cher",doctor:"doc;tor"
 };
 let syllables;
 function loadSyllables(){
  if(!syllables)syllables=fetch("audio/group-syllables.json").then(r=>{
   if(!r.ok)throw Error();return r.json();
  }).catch(()=>{syllables=null;return {}});
  return syllables;
 }
 function open({spelling,items,record,voice,preview,allDone,celebrate}){
  if(!items.length||document.getElementById("groupDialog"))return;
  const dialog=document.createElement("dialog"),frame=document.createElement("iframe");
  dialog.id="groupDialog";
  frame.title=spelling+" 拼读练习";
  dialog.setAttribute("aria-label",frame.title);
  frame.allow="microphone; autoplay";
  const loading=document.createElement("p");
  loading.textContent="正在准备 "+spelling+" 的拼读练习…";
  const cancel=document.createElement("button");
  cancel.type="button";cancel.textContent="返回";cancel.onclick=()=>dialog.close();
  const waiting=document.createElement("div");waiting.append(loading,cancel);
  dialog.append(waiting,frame);
  frame.onload=()=>{
   if(waiting.isConnected)loading.textContent="拼读页加载失败，请返回后刷新重试。";
  };
  dialog.onclose=()=>{
   if(frame.contentDocument)frame.contentWindow.cancelRepeat?.(true);
   dialog.remove();
  };
  const data={
   spelling,items,record,voice,preview,allDone,
   labels:word=>Object.hasOwn(special,word)?special[word].split(" "):Array.from(word),
   chunks:word=>Object.hasOwn(chunks,word)?chunks[word]:"",
   syllables:items.some(x=>Object.hasOwn(chunks,x.word))?loadSyllables():Promise.resolve({}),
   ready(){waiting.remove();frame.style.visibility="visible";frame.focus()},
   close(finished=false){
    dialog.close();
    if(finished&&!preview&&allDone())celebrate();
   }
  };
  frame.groupPractice=data;
  frame.src="student_learning.html?group="+encodeURIComponent(spelling);
  document.body.append(dialog);
  dialog.showModal();
 }
 return {open};
})();
