const WordImages=(()=>{
 const images=Object.freeze({"add":"images/words/add.webp","back":"images/words/back.webp","bag":"images/words/bag.webp","bed":"images/words/bed.webp","better":"images/words/better.webp","big":"images/words/big.webp","black":"images/words/black.webp","bottle":"images/words/bottle.webp","buddy":"images/words/buddy.webp","cake":"images/words/cake.webp","car":"images/words/car.webp","cat":"images/words/cat.webp","climb":"images/words/climb.webp","cook":"images/words/cook.webp","count":"images/words/count.webp","cry":"images/words/cry.webp","cup":"images/words/cup.webp","daddy":"images/words/daddy.webp","dark":"images/words/dark.webp","doctor":"images/words/doctor.webp","dog":"images/words/dog.webp","duck":"images/words/duck.webp","egg":"images/words/egg.webp","foggy":"images/words/foggy.webp","girl":"images/words/girl.webp","green":"images/words/green.webp","hand":"images/words/hand.webp","lake":"images/words/lake.webp","letter":"images/words/letter.webp","middle":"images/words/middle.webp","ship":"images/words/ship.webp","sock":"images/words/sock.webp","tail":"images/words/tail.webp","ticket":"images/words/ticket.webp","time":"images/words/time.webp"});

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
 return {local,find};
})();