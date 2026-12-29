// Reuse the IPA centre's demonstrations. Only the selected sound's words load.
const SoundLesson=(()=>{
 const bySymbol=new Map(ipaGuide.map(row=>[row[0],row]));
 let cleanup,autoTitle="";
 const titleFor=s=>"音标学习 /"+s+"/";
 function examples(symbol){
  return Object.entries(ipaPatterns[symbol]).flatMap(([spelling,rows])=>
   rows.map(([word,ipa,meaning_zh])=>({spelling,word,ipa_uk:"/"+ipa+"/",meaning_zh})));
 }
 function setup(){
  const select=$("targetIPA");
  for(const [name,start,end] of [["辅音",0,24],["短元音",24,31],["长元音",31,36],["双元音",36,44]]){
   const group=document.createElement("optgroup");group.label=name;
   for(const [sym] of ipaGuide.slice(start,end))group.append(new Option("/"+sym+"/　"+examples(sym)[0].word,sym));
   select.append(group);
  }
  select.value="ɔː";
  select.onchange=()=>{preview();$("newAssignmentShare").hidden=true;updateChosen()};
  syncSource();
 }
 function clearPreview(){
  cleanup?.();cleanup=null;
  $("ipaPreview").replaceChildren();
  if($("taskTitle").value===autoTitle)$("taskTitle").value="";
 }
 function preview(){
  const target=$("targetIPA").value;
  if(!$("taskTitle").value.trim()||$("taskTitle").value===autoTitle)$("taskTitle").value=titleFor(target);
  autoTitle=titleFor(target);
  cleanup?.();
  draw($("ipaPreview"),{target_ipa:target,items:examples(target)},"teacher");
 }
 async function publish(){
  const target=$("targetIPA").value,cid=$("classSelect").value,title=$("taskTitle").value.trim();
  if(!teacher||!cid||!title||!bySymbol.has(target)){notice("请选择班级和音标，并填写作业名称。","error");return}
  busy=true;updateChosen();
  const fields=["classSelect","sourceMode","targetIPA","reloadTeacher","taskTitle","due"];
  fields.forEach(key=>$(key).disabled=true);
  try{
   const id=await rpc("phonics_publish_ipa",{p_class:cid,p_title:title,p_due:$("due").value||null,p_target:target,p_items:examples(target)});
   if(!id)throw Error("作业未发布，请重试。");
   showNewShare(id,cid);
   $("newAssignmentShare").scrollIntoView({block:"nearest"});
   await loadTeacherTasks();
  }catch(e){fail(e);$("notice").scrollIntoView({block:"nearest"})}
  finally{busy=false;fields.forEach(key=>$(key).disabled=false);updateChosen()}
 }
 function summary(a){
  const row=el("div",null,"sound-summary");
  row.append(el("b","/"+a.target_ipa+"/"),el("span",[...new Set(a.items.map(w=>w.spelling))].join(" · ")));
  return row;
 }
 function sample(key){
  const [target]=ipaGuide.find(x=>x[1]===key)||bySymbol.get("ɔː");
  open({title:titleFor(target),target_ipa:target,items:examples(target)},true);
 }
 function open(a,isSample=false){
  if(!bySymbol.has(a.target_ipa))throw Error("当前音标不可用，请刷新页面。");
  cleanup?.();
  $("overview").hidden=$("student").hidden=true;
  document.body.classList.add("in-lesson");
  const root=$("soundLesson");root.hidden=false;
  document.title=a.title+" · 优米音标";
  const back=el("a",isSample?"‹ 返回首页":"‹ 我的作业","sound-back");
  back.href=isSample?"index.html":"classwork.html";
  const head=el("div",null,"sound-heading");
  head.append(back,el("span",isSample?"示例作业 · 不保存进度":a.due_date?"截止 "+dateText(a.due_date):"音标学习"));
  const body=el("div");
  root.replaceChildren(head,el("h1",a.title),body);
  draw(body,a,isSample?"sample":"student");
 }
 function draw(root,a,view){
  const [symbol,stem,,tip]=bySymbol.get(a.target_ipa);
  const teacherView=view==="teacher",groups=new Map(),pending=new Map();
  const lesson=el("div",null,"pattern-lesson");
  for(const item of a.items){
   if(!groups.has(item.spelling))groups.set(item.spelling,[]);
   groups.get(item.spelling).push(item);
  }
  const demo=el("div",null,"sound-demo"),video=document.createElement("video");
  video.playsInline=true;video.preload="auto";video.src="ipa-video/"+stem+".mp4";
  video.setAttribute("aria-label","/"+symbol+"/ 发音示范");
  const intro=el("div",null,"sound-intro");
  const toggle=button("▶ 发音示范",()=>{if(video.paused)playVideo();else video.pause()},"demo-toggle");
  const line=el("div",null,"sound-line");
  line.append(el("strong","/"+symbol+"/"),toggle);
  intro.append(line,el("p",tip));
  demo.append(video,intro);
  const status=el("p","","sound-status");status.setAttribute("role","status");
  const heading=el("div",null,"pattern-heading");
  const score=el("b"),meter=document.createElement("progress");
  meter.max=a.items.length;meter.setAttribute("aria-label","例词学习进度");
  heading.append(el("h2","字母与字母组合"),score);
  const rows=el("div",null,"pattern-groups");
  const finish=button("完成学习",()=>{
   if(!a.items.every(item=>item.done))return;
   stop();video.pause();
   window.assignmentVictory.celebrate({title:a.title,words:a.items});
  },"pattern-finish");
  function progress(){
   const count=a.items.filter(item=>item.done).length;
   score.textContent=teacherView?groups.size+" 组 · "+a.items.length+" 个例词":count+" / "+a.items.length+" 已练习";
   meter.value=count;finish.disabled=count!==a.items.length;
  }
  lesson.append(demo,heading);
  if(!teacherView)lesson.append(meter);
  lesson.append(el("p",teacherView?"点击字母组合预览拼读练习，点击单词试听。":"点击字母组合练习拼读，点击单词听发音。","sound-help"),status,rows);
  if(!teacherView)lesson.append(finish);
  root.replaceChildren(lesson);
  progress();

  let active=null,disposed=false,pack,loading,playId=0;
  const player=new Audio();
  function stop(){
   playId++;player.pause();player.onended=player.onerror=null;
   active?.classList.remove("sounding");active=null;
  }
  function release(){
   disposed=true;stop();video.pause();video.removeAttribute("src");video.load();
   player.removeAttribute("src");player.load();
  }
  cleanup=release;
  function playVideo(){
   stop();status.textContent="";
   if(video.error)video.load();
   video.play().catch(e=>{if(e.name!=="AbortError"&&!disposed)status.textContent="示范视频加载失败，请检查网络后再试。"});
  }
  video.onclick=toggle.onclick;
  video.onplaying=()=>{toggle.textContent="Ⅱ 暂停示范"};
  video.onpause=()=>{toggle.textContent=video.ended?"▶ 再看一次":"▶ 发音示范"};
  video.onended=()=>{toggle.textContent="▶ 再看一次"};
  function loadPack(){
   if(!loading)loading=fetch("audio/patterns/"+stem+".json").then(r=>{
    if(!r.ok)throw Error();return r.json();
   }).then(data=>{pack=data}).catch(()=>{loading=null});
   return loading;
  }
  if(!teacherView)loadPack();
  function complete(item,b){
   if(teacherView||item.done)return;
   if(!pending.has(item))pending.set(item,save(item,b).finally(()=>pending.delete(item)));
   return pending.get(item);
  }
  async function save(item,b){
   b.classList.add("saving");
   try{
    if(view==="student"){
     const token=local(sessionKey)?.token;
     if(!token||!await rpc("phonics_classwork_complete",{p_token:token,p_item:item.id}))throw Error();
    }
    item.done=true;b.classList.add("learned");
    b.setAttribute("aria-label",item.word+"，已练习，重新播放");
    progress();
   }catch{
    status.textContent=item.word+" 的进度未同步，请联网后再听一次。";
   }finally{b.classList.remove("saving")}
  }
  async function listen(item,b){
   video.pause();stop();const id=playId;active=b;b.classList.add("sounding");status.textContent="";
   if(!pack){status.textContent="正在加载例词发音…";await loadPack()}
   if(disposed||active!==b||id!==playId)return;
   status.textContent="";
   function failed(){
    if(active!==b||id!==playId)return;
    stop();status.textContent="请检查网络，再点一次 "+item.word+"。";
   }
   if(!pack||!Object.hasOwn(pack,item.word))return failed();
   player.src="data:audio/mpeg;base64,"+pack[item.word];
   player.onended=()=>{if(active===b&&id===playId){stop();complete(item,b)}};
   player.onerror=failed;
   player.play().catch(e=>{if(e.name!=="AbortError")failed()});
  }
  for(const [spelling,items] of groups){
   const row=el("section",null,"pattern-row"),list=el("div",null,"pattern-words");
   const heading=el("h3"),buttons=new Map();
   const trigger=button(spelling,()=>{
    stop();video.pause();status.textContent="";
    if(!pack)loadPack();
    GroupStudy.open({
     spelling,items:teacherView?items.map(w=>({...w})):items,
     preview:teacherView,allDone:()=>a.items.every(w=>w.done),
     celebrate:()=>finish.click(),
     voice:async word=>{if(!pack)await loadPack();return pack?.[word]},
     record:async item=>{
      if(teacherView)item.done=true;
      else await complete(item,buttons.get(item));
      return item.done;
     }
    });
   },"pattern-trigger");
   trigger.setAttribute("aria-label",spelling+" 拼读练习，共 "+items.length+" 个单词");
   trigger.setAttribute("aria-haspopup","dialog");
   heading.append(trigger);row.append(heading,list);
   for(const item of items){
    const b=button("",()=>listen(item,b),"pattern-word");
    const label=el("span"),i=item.word.indexOf(spelling);
    label.lang="en-GB";
    if(i<0)label.textContent=item.word;
    else label.append(item.word.slice(0,i),el("mark",spelling),item.word.slice(i+spelling.length));
    const tag=WordInfo.part(item.word,item.meaning_zh);
    const meaning=el("small",item.meaning_zh);
    if(tag){
     const pos=el("b",tag[0]+" ");
     pos.title=tag[1];
     meaning.prepend(pos);
    }
    b.append(label,meaning);
    b.classList.toggle("learned",!!item.done);
    b.classList.toggle("long",item.word.length>7);
    b.setAttribute("aria-label",item.word+(item.done?"，已练习，重新播放":"，播放发音"));
    buttons.set(item,b);list.append(b);
   }
   rows.append(row);
  }
  window.onpagehide=()=>{stop();video.pause()};
 }
 return {setup,preview,clearPreview,publish,summary,sample,open};
})();
