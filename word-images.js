const WordImages=(()=>{
 const images=Object.freeze({"add":"images/words/add.webp","back":"images/words/back.webp","bag":"images/words/bag.webp","bed":"images/words/bed.webp","better":"images/words/better.webp","big":"images/words/big.webp","black":"images/words/black.webp","bottle":"images/words/bottle.webp","buddy":"images/words/buddy.webp","cake":"images/words/cake.webp","car":"images/words/car.webp","cat":"images/words/cat.webp","climb":"images/words/climb.webp","cook":"images/words/cook.webp","count":"images/words/count.webp","cry":"images/words/cry.webp","cup":"images/words/cup.webp","daddy":"images/words/daddy.webp","dark":"images/words/dark.webp","doctor":"images/words/doctor.webp","dog":"images/words/dog.webp","duck":"images/words/duck.webp","egg":"images/words/egg.webp","foggy":"images/words/foggy.webp","girl":"images/words/girl.webp","green":"images/words/green.webp","hand":"images/words/hand.webp","lake":"images/words/lake.webp","letter":"images/words/letter.webp","middle":"images/words/middle.webp","ship":"images/words/ship.webp","sock":"images/words/sock.webp","tail":"images/words/tail.webp","ticket":"images/words/ticket.webp","time":"images/words/time.webp"});

 // Square, 5 by 5 photo sheets. Loading one sheet covers nearby words in a lesson.
 const sheets=[
  "walk wall tall talk autumn fault corn sport horse draw strawberry dawn door floor daughter caught thought four pour pen pig apple happy rabbit bubble",
  "ten top butter day key kite school go game fish fan off phone laugh enough van five of think three bath tooth this that mother",
  "they sun sit kiss city ice zoo zero buzz nose rose shop nation chef vision television measure treasure hat who whose chair cheese watch match",
  "jam jump giant bridge moon map summer lamb nine dinner knee knife sing ring pink bank leg bell hill red run carrot write wrong yes",
  "yellow you young wet wind white when gym build head bread hot box want book good put full could son love about ago teacher see",
  "tea sea he field star class calm food blue grew soup bird turn hurt her learn word play rain eight my sky night light pie",
  "boy toy coin oil no boat coat snow grow cow brown house mouth ear near deer here hair care share bear pure cure tour penguin",
 ];
 const positions=new Map();
 sheets.forEach((row,i)=>row.split(" ").forEach((w,j)=>positions.set(w,{sheet:i+1,col:j%5,row:Math.floor(j/5)})));
 function illustration(word){
  const pos=positions.get(word);
  if(!pos)return null;
  return {...pos,src:"images/lessons/"+pos.sheet+".webp"};
 }
 const cache=new Map();
 function local(w){w=String(w||"").trim().toLowerCase();return Object.hasOwn(images,w)?images[w]:""}
 async function find(w){
  w=String(w||"").trim().toLowerCase();if(!WordLookup.valid(w))return null;
  if(!cache.has(w))cache.set(w,(async()=>{
   // Only use the exact English Wikipedia title, not an unrelated search result.
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
   try{
    const uri="https://en.wikipedia.org/w/api.php?"+new URLSearchParams({action:"query",titles:w,prop:"pageimages|pageprops|info",inprop:"url",piprop:"thumbnail",pithumbsize:"640",pilicense:"free",format:"json",origin:"*",redirects:"1"});
    const r=await fetch(uri,{signal:controller.signal});if(!r.ok)return null;
    const data=await r.json(),page=Object.values(data?.query?.pages||{})[0];
    const source=String(page?.thumbnail?.source||"");
    if(!page||page.missing!==undefined||page.pageprops?.disambiguation!==undefined||String(page.title).toLowerCase()!==w||!/^https:\/\//.test(source))return null;
    return {url:source,source:page.fullurl||"https://en.wikipedia.org/wiki/"+encodeURIComponent(w)};
   }catch{return null}finally{clearTimeout(timer)}
  })());
  const result=await cache.get(w);if(!result)cache.delete(w);return result;
 }
 return {local,find,illustration};
})();