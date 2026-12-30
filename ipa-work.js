// Reuse the IPA centre's demonstrations. Only the selected sound's words load.
const SoundLesson=(()=>{
 const bySymbol=new Map(ipaGuide.map(row=>[row[0],row]));
 let cleanup,autoTitle="";
 const selectedSounds=new Set();
 const drafts=new Map();
 const extraSpellings={
  p:"pe",b:"be",t:"ed te",d:"ed de",k:"cc que",ɡ:"gu gue",f:"ff gh lf",v:"ve",θ:"th",ð:"the",
  s:"sc ps st ce",z:"ze x",ʃ:"ti ci si ssi",ʒ:"si zi ge",h:"wh",tʃ:"tch ti",dʒ:"dg di",
  m:"mn lm",n:"gn pn",ŋ:"ngue",l:"le",r:"rh",j:"i u eu ew",w:"u o",
  ɪ:"e a ey",e:"ai ie a",æ:"ai",ɒ:"au ou",ʊ:"oo o",ʌ:"oo",ə:"e i o u ou ar ur ure re",
  "iː":"y ey ei ae eo", "ɑː":"ear er au", "ɔː":"o a ar ore oar war quar oa",
  "uː":"u o ui oe ough", "ɜː":"urr irr err", "eɪ":"a ey ei ea et",
  "aɪ":"i uy ei eye", "ɔɪ":"uoy", "əʊ":"oe ou ough eau", "aʊ":"ough",
  "ɪə":"ier ea", "eə":"ere eir ayre", "ʊə":"oor eur"
 };
 function draft(symbol){
  if(!drafts.has(symbol)){
   const groups=new Map();
   for(const item of examples(symbol)){
    if(!groups.has(item.spelling))groups.set(item.spelling,[]);
    groups.get(item.spelling).push(item);
   }
   drafts.set(symbol,groups);
  }
  return drafts.get(symbol);
 }
 async function checkedWord(name,notation,gloss,target,key,groups){
  if(!/^[a-z]{1,60}$/.test(name)||!name.includes(key))throw Error("单词须包含 "+key+"。");
  const existing=[...groups.values()].flat();
  if(existing.some(item=>item.word===name))throw Error("已在作业中。");
  if(existing.length>=100)throw Error("每项音标作业最多 100 个词。");
  const plain=notation.trim().replace(/^\/|\/$/g,"").replaceAll("g","ɡ").replaceAll(":","ː");
  const tokens=/^[a-zɡɪæɒʊʌəɑɔɜθðʃʒŋːˈˌ.]{1,90}$/.test(plain)&&ukTokens(plain);
  if(!tokens||!tokens.includes(target)||!tokens.every(token=>ukPlayer.key(token)))throw Error("请核对英式音标，须包含 /"+target+"/。");
  const meaning_zh=gloss.trim().slice(0,120)||"暂无中文释义";
  const ipa_uk="/"+plain+"/";
  if(!await WholePronunciation.lesson(name,ipa_uk,{generate:true}))throw Error("暂无匹配的英式整词录音。");
  return {word:name,spelling:key,ipa_uk,meaning_zh};
 }
 function batchInput(label,placeholder,importList){
  const root=el("div",null,"ipa-batch"),input=document.createElement("textarea");
  input.rows=2;input.maxLength=20000;input.placeholder=placeholder;
  input.setAttribute("aria-label",label);
  const file=document.createElement("input");
  file.type="file";file.accept=".txt,.csv,text/plain,text/csv";
  file.setAttribute("aria-label","上传"+label+"文件");
  const status=el("p","","sound-status");status.setAttribute("role","status");
  const actions=el("div",null,"ipa-actions");
  const submit=button("批量添加"+label,()=>run());
  const upload=button("上传 TXT / CSV",()=>file.click());
  file.hidden=true;
  file.onchange=()=>{
   const selected=file.files[0];
   file.value="";
   if(selected)run(selected);
  };
  async function run(selected){
   if(submit.disabled||busy)return;
   submit.disabled=upload.disabled=input.readOnly=true;
   status.textContent="正在导入…";
   try{
    if(selected&&(!/\.(txt|csv)$/i.test(selected.name)||selected.size>65536))throw Error("请选择不超过 64 KB 的 TXT 或 CSV 词表。");
    const raw=selected?await selected.text():input.value;
    const names=[...new Set(raw.toLowerCase().split(/[\s,，;；、"]+/u).filter(Boolean))];
    if(!names.length||names.length>100)throw Error(names.length?"每次最多导入 100 项。":"请粘贴或上传要添加的内容。");
    await importList(names,root,status);
    if(root.isConnected)input.value="";
   }catch(error){status.textContent=error.message}
   finally{submit.disabled=upload.disabled=input.readOnly=false}
  }
  actions.append(submit,upload,file);root.append(input,actions,status);
  return root;
 }
 function batchEditor(target,key,groups,items,refresh){
  return batchInput("单词","粘贴单词，用逗号、空格或换行分隔",async(names,root,status)=>{
   const skipped=[],staged=[];
   let estimated=0;
   for(let i=0;i<names.length;i+=5){
    status.textContent="正在处理 "+(i+1)+"–"+Math.min(i+5,names.length)+" / "+names.length+"。首次补录需加载英式语音模型。";
    const rows=await Promise.all(names.slice(i,i+5).map(async name=>{
     try{
      if(!/^[a-z]{1,60}$/.test(name)||!name.includes(key))throw Error("须包含 "+key);
      if([...groups.values()].some(group=>group.some(item=>item.word===name)))throw Error("已在作业中");
      const known=WordInfo.lookup.get(name);
      const hint=known||await StudentDictionary.lookup(name).catch(()=>null);
      return {item:await checkedWord(name,hint?.ipa||"",hint?.meaning||"",target,key,groups),estimated:hint?.estimated};
     }catch(error){return {name,error:error.message}}
    }));
    if(!root.isConnected||busy)return;
    for(const row of rows){
     if(row.item)staged.push(row);
     else skipped.push(row.name+"（"+row.error.replace(/。$/u,"")+"）");
    }
   }
   let count=0;
   const existing=new Set([...groups.values()].flat().map(item=>item.word));
   for(const {item,estimated:guess} of staged){
    if(existing.has(item.word)||existing.size>=100){
     skipped.push(item.word+(existing.has(item.word)?"（已在作业中）":"（已达 100 词上限）"));
     continue;
    }
    items.push(item);existing.add(item.word);count++;
    if(guess)estimated++;
   }
   if(count)refresh();
   status.textContent="已添加 "+count+" 个单词。"+(estimated?"其中 "+estimated+" 个音标由系统推算。":"")+
    (skipped.length?" 未添加："+skipped.join("、")+"。":"");
  });
 }
 function renderEditor(target){
  const groups=draft(target),editor=el("fieldset",null,"ipa-editor");
  editor.disabled=busy;
  editor.append(el("legend","编辑 /"+target+"/ 的字母组合和例词"));
  function addGroups(keys){
   const valid=keys.filter(key=>/^[a-z]{1,8}$/.test(key)&&!groups.has(key));
   for(const key of valid)groups.set(key,[]);
   return valid;
  }
  const options=el("div",null,"ipa-actions");
  for(const key of new Set([...Object.keys(ipaPatterns[target]),...(extraSpellings[target]||"").split(" ").filter(Boolean)])){
   if(!groups.has(key))options.append(button("+ "+key,()=>{addGroups([key]);repaint()}));
  }
  const grouping=batchInput("字母组合","粘贴字母组合，例如 ore, oar, ar",(keys)=>{
   const added=addGroups(keys);
   const skipped=keys.filter(key=>!added.includes(key));
   repaint();
   const status=$("ipaEditor").querySelector(".ipa-batch [role=status]");
   status.textContent="已添加 "+added.length+" 组，统一关联 /"+target+"/。"+
    (skipped.length?" 重复或格式不符："+skipped.join("、")+"。":"");
  });
  editor.append(options,grouping);
  for(const [key,items] of groups){
   const row=el("section",null,"ipa-edit-row"),heading=el("div",null,"ipa-actions");
   heading.append(el("strong",key),button("删除组合",()=>{groups.delete(key);repaint()}));
   row.append(heading);
   const list=el("div",null,"ipa-actions");
   function renderWords(){
    list.replaceChildren();
    for(const item of items){
     const remove=button(item.word+" "+item.ipa_uk+" ×",()=>{items.splice(items.indexOf(item),1);refresh()});
     remove.setAttribute("aria-label","删除 "+item.word);
     list.append(remove);
    }
   }
   function refresh(){renderWords();renderPreview(target);updateChosen()}
   renderWords();
   row.append(list,batchEditor(target,key,groups,items,refresh));
   editor.append(row);
  }
  $("ipaEditor").replaceChildren(editor);
  function repaint(){renderEditor(target);renderPreview(target);updateChosen()}
 }
 function chosen(){return selectedSounds.size}
 function ready(){return chosen()>0&&[...selectedSounds].every(symbol=>{
  const groups=[...draft(symbol).values()];
  return groups.length>0&&groups.every(items=>items.length>0)&&groups.flat().length<=100;
 })}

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
  selectedSounds.add(select.value);
  $("addIPA").onclick=()=>{selectedSounds.add(select.value);preview();updateChosen()};
  select.onchange=()=>{preview();$("newAssignmentShare").hidden=true;updateChosen()};
  syncSource();
 }
 function renderSelection(){
  const root=$("ipaSelected");
  root.replaceChildren(...[...selectedSounds].map(symbol=>{
   const item=el("span",null,"ipa-selection");
   const remove=button("×",()=>{selectedSounds.delete(symbol);preview();updateChosen()});
   remove.setAttribute("aria-label","取消选择 /"+symbol+"/");
   item.append(button("/"+symbol+"/",()=>{$("targetIPA").value=symbol;preview()}),remove);
   return item;
  }));
  $("addIPA").disabled=busy||selectedSounds.has($("targetIPA").value);
 }
 function renderPreview(target){
  cleanup?.();
  draw($("ipaPreview"),{target_ipa:target,items:[...draft(target).values()].flat()},"teacher");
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
  renderSelection();
  renderEditor(target);
  renderPreview(target);
 }
 async function publish(){
  const cid=$("classSelect").value,title=$("taskTitle").value.trim();
  if(!teacher||!cid||!title||!ready()){notice("请选择班级和音标，并为每组填写例词。","error");return}
  const targets=[...selectedSounds],due=$("due").value||null;
  const fields=["classSelect","sourceMode","targetIPA","reloadTeacher","taskTitle","due","ipaEditor","ipaSelected"];
  const prefix=title===autoTitle?"音标学习":title;
  const titles=targets.map(symbol=>targets.length===1?(title===autoTitle?titleFor(symbol):title):prefix+" /"+symbol+"/");
  if(titles.some(value=>value.length>80)){notice("作业名称太长，请缩短后重试。","error");return}
  busy=true;updateChosen();
  fields.forEach(key=>$(key).inert=true);
  $("addIPA").disabled=true;
  const published=[];
  let error;
  try{
   for(const [index,target] of targets.entries()){
    const id=await rpc("phonics_publish_ipa",{p_class:cid,p_title:titles[index],p_due:due,p_target:target,p_items:[...draft(target).values()].flat()});
    if(!id)throw Error("作业未发布，请重试。");
    published.push(id);selectedSounds.delete(target);
   }
  }catch(e){error=e}
  finally{
   busy=false;fields.forEach(key=>$(key).inert=false);
   if(published.length){
    await loadTeacherTasks();
    if(published.length===1)showNewShare(published[0],cid);
    else $("newAssignmentShare").hidden=true;
   }
   renderSelection();updateChosen();
   if(error)notice("已发布 "+published.length+" 项。其余音标仍保留，可重试。"+msg(error),"error");
   else notice("已发布 "+published.length+" 项音标作业，可在作业列表分别复制链接。","ok");
  }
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
  meter.max=Math.max(1,a.items.length);meter.setAttribute("aria-label","例词学习进度");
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
   const clip=pack?.[item.word];
   const src=clip?"data:audio/mpeg;base64,"+clip:await WholePronunciation.lesson(item.word,item.ipa_uk,{generate:true}).catch(()=>"");
   if(disposed||active!==b||id!==playId)return;
   if(!src)return failed();
   player.src=src;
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
 return {setup,preview,clearPreview,publish,summary,sample,open,chosen,ready};
})();
