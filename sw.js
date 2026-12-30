const cacheName='youmi-1.4.11';
const files=["classwork.html","classwork.js","classwork.css","group-study.js","word-info.js","lexicon/parts.bin","ipa-work.js","ipa-patterns.js","ipa-work.css","student-dictionary.js","lexicon/bounds.json","youmi-win.webp","victory.mp3","completion.css","finish-learning.js","youmi-heart.webp","student_home.html","student_home.css","student_home.js","lookup.html","ipa.html","ipa-demo.css","ipa-demo.js","ipa-guide.js","xiaomi-mic.webp","mic.webp","study-repeat.css","xiaomi.webp","study-repeat.js","supabase-js-2.121.0.js","meadow.webp","forest.css","portal.css","student_join.html","audio/ai-syllables.js","audio/ipa-uk.js","audio/lesson-playback.js","audio/uk-lessons.js","audio/whole-words.js","audio/uk-word-voice.js","audio/uk-word-voice-worker.js","audio/whole/add.mp3","audio/whole/back.mp3","audio/whole/bag.mp3","audio/whole/big.mp3","audio/whole/black.mp3","audio/whole/cake.mp3","audio/whole/climb.mp3","audio/whole/cook.mp3","audio/whole/count.mp3","audio/whole/cry.mp3","audio/whole/cup.mp3","audio/whole/dark.mp3","audio/whole/dog.mp3","audio/whole/duck.mp3","audio/whole/egg.mp3","audio/whole/fog.mp3","audio/whole/foggy.mp3","audio/whole/girl.mp3","audio/whole/green.mp3","audio/whole/hand.mp3","audio/whole/lake.mp3","audio/whole/sock.mp3","audio/whole/tail.mp3","audio/whole/time.mp3","images/words/add.webp","images/words/back.webp","images/words/bag.webp","images/words/bed.webp","images/words/better.webp","images/words/big.webp","images/words/black.webp","images/words/bottle.webp","images/words/buddy.webp","images/words/cake.webp","images/words/car.webp","images/words/cat.webp","images/words/climb.webp","images/words/cook.webp","images/words/count.webp","images/words/cry.webp","images/words/cup.webp","images/words/daddy.webp","images/words/dark.webp","images/words/doctor.webp","images/words/dog.webp","images/words/duck.webp","images/words/egg.webp","images/words/foggy.webp","images/words/girl.webp","images/words/green.webp","images/words/hand.webp","images/words/lake.webp","images/words/letter.webp","images/words/middle.webp","images/words/ship.webp","images/words/sock.webp","images/words/tail.webp","images/words/ticket.webp","images/words/time.webp","index.html","student_learning.html","word-images.js","word-lookup.js","icons/u180.png","icons/u192.png","icons/u512.png","app.js","manifest.webmanifest","privacy.html"];
const scope=self.registration.scope;
// Keep the offline pack, but don't start every image and recording at once.
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 const queue=files.slice().sort((a,b)=>Number(/^(audio\/whole|images)/.test(a))-Number(/^(audio\/whole|images)/.test(b)));
 async function fill(){
  while(queue.length){
   const url=new URL(queue.shift(),scope);
   await cache.add(new Request(url,{cache:'no-cache',priority:'low'}));
  }
 }
 await Promise.all([fill(),fill(),fill(),fill()]);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('youmi-')&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request,url=new URL(r.url);
 if(r.method!=='GET'||!url.href.startsWith(scope)||r.headers.has('range'))return;
 const file=url.pathname.slice(new URL(scope).pathname.length)||'index.html';
 const shard=/^lexicon\/[0-9]+\.bin$/.test(file);
 const pack=/^images\/lessons\/[1-7]\.webp$/.test(file)||file==="audio/group-syllables.json"||/^audio\/patterns\/[a-z]+\.json$/.test(file);
 if(!pack&&!shard&&!files.includes(file))return;
 e.respondWith((async()=>{
  const c=await caches.open(cacheName),saved=await c.match(file);
  // Refresh the practice centre online, with a bounded wait for offline use.
  if(file==="ipa.html"||file==="ipa-demo.js"){
   try{
    const response=await fetch(r,{cache:"no-cache",signal:AbortSignal.timeout(3500)});
    if(response.ok){
     await c.put(file,response.clone()).catch(()=>{});
     return response;
    }
    return saved||response;
   }catch{
    return saved||Response.error();
   }
  }
  // Versioned pages contain no account data. Don't delay switching tabs on a slow network.
  if(saved)return saved;
  const res=await fetch(r);
  if((pack||shard)&&res.ok)await c.put(file,res.clone()).catch(()=>{});
  return res;
 })());
});
