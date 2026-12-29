const SUPABASE_URL='https://blhgrvdetgrvpidvlgkw.supabase.co';
const SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJsaGdydmRldGdydnBpZHZsZ2t3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMzM0MTIsImV4cCI6MjExMzYwOTQxMn0.NdhCwjRoyFW9YYK0NbUjgIuISC5klAq-i_n2_Ixy7ew';
const $=id=>document.getElementById(id),mode=new URLSearchParams(location.search).get("mode")==="teacher"?"teacher":"student";
const query=new URLSearchParams(location.search);
const sharedAssignment=mode==="student"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.get("assignment")||"")?query.get("assignment"):"";
const sharedCode=sharedAssignment?(query.get("code")||"").slice(0,80):"";
const sessionKey="phonics.classwork.v1",practiceKey="phonics.assignment.item.v1";
let db,teacher=null,classes=[],words=[],batches=[],batchError="",selected=new Set(),teacherRequest=0,busy=false;
function notice(text,type=""){const n=$("notice");n.textContent=text;n.className="notice "+type}
function msg(error){if(["PGRST202","42883"].includes(error?.code))return "课堂作业数据库尚未启用。请教师完成数据库迁移；自主学习不受影响。";return error?.message||String(error)}
function fail(e){notice(msg(e),"error")}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,handler,cls="secondary"){const b=el("button",text,cls);b.type="button";b.onclick=handler;return b}
function local(key){try{return JSON.parse(sessionStorage.getItem(key)||(key===sessionKey?localStorage.getItem(key):null)||"null")}catch{return null}}
function setLocal(key,value){try{sessionStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
async function rpc(name,args){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
function validWord(w){const ipa=WordLookup.cleanIPA(w.ipa_uk),tokens=ipa?ukTokens(ipa):[];return WordLookup.valid(w.word)&&tokens.length>0&&tokens.every(t=>ukPlayer.key(t))}
const sourceNames={pdf:"PDF",manual:"手动输入",photo:"拍照识别",csv:"CSV"};
function currentBatch(){return batches.find(b=>String(b.id)===$("batchSelect").value)}
function sourceWords(){return $("sourceMode").value==="batch"?(currentBatch()?.words||[]).filter(validWord):words}
function fillBatches(){
 const select=$("batchSelect"),old=select.value;select.replaceChildren();
 const placeholder=el("option","请选择导入批次");placeholder.value="";select.append(placeholder);
 for(const b of batches){const o=el("option",b.title+" · "+(sourceNames[b.source_kind]||b.source_kind)+" · "+(b.words||[]).length+" 词 · "+new Date(b.created_at).toLocaleString("zh-CN"));o.value=b.id;select.append(o)}
 if(batches.some(b=>String(b.id)===old))select.value=old;
}
function syncSource(auto=false){
 const isSound=$("sourceMode").value==="ipa";
 $("wordOptions").hidden=isSound;
 $("soundChoice").hidden=$("ipaPreview").hidden=!isSound;
 $("composeTitle").textContent=isSound?"音标学习":"单词作业";
 $("publish").textContent=isSound?"发布音标作业":"发布单词作业";
 if(auto)$("newAssignmentShare").hidden=true;
 if(isSound){
  SoundLesson.preview();
  updateChosen();return;
 }
 SoundLesson.clearPreview();
 const batchMode=$("sourceMode").value==="batch",b=currentBatch(),eligible=sourceWords();
 $("batchControls").hidden=!batchMode;
 if(batchMode){$("batchInfo").textContent=batchError||(!b?(batches.length?"请选择一组词汇。":"暂无导入批次，请先导入新词汇组。"):"本组 "+b.words.length+" 个词，可发布 "+eligible.length+" 个"+(b.words.length>eligible.length?"；缺少有效英式音标的词请在词库补全。":"")+(eligible.length>100?"；单次作业上限 100 个，已选择前 100 个，可取消部分再选。":""))}
 if(auto){selected=new Set(batchMode?eligible.slice(0,100).map(w=>String(w.id)):[]);$("filter").value=""}
 else selected=new Set([...selected].filter(id=>eligible.some(w=>String(w.id)===id)));
 renderPicker();
}
function visibleWords(){const q=$("filter").value.trim().toLowerCase();return sourceWords().filter(w=>[w.word,w.ipa_uk,w.meaning_zh].some(x=>String(x||"").toLowerCase().includes(q)))}
let pickerVersion=0, morePicks;
function renderPicker(){
 morePicks?.disconnect();
 const root=$("wordPicker");root.replaceChildren();
 const matches=visibleWords(),version=++pickerVersion;
 if(!matches.length)root.append(el("p",$("sourceMode").value==="batch"?"当前批次没有符合条件的词汇。":"没有符合条件的英式音标词条。"));
 let index=0;
 function appendBatch(){
  if(version!==pickerVersion)return;
  const fragment=document.createDocumentFragment();
  for(const w of matches.slice(index,index+40)){
  const label=el("label",undefined,"pick"),check=document.createElement("input");check.type="checkbox";check.checked=selected.has(String(w.id));check.setAttribute("aria-label","选择 "+w.word);
  check.onchange=()=>{if(check.checked&&selected.size>=100){check.checked=false;notice("每次作业最多 100 个单词。","error");return}check.checked?selected.add(String(w.id)):selected.delete(String(w.id));updateChosen()};
  label.append(check,el("strong",w.word),el("span",w.ipa_uk),el("span",w.meaning_zh||"","translation"));fragment.append(label);
  }
  root.append(fragment);
  index+=40;
  if(index>=matches.length)return;
  if(!window.IntersectionObserver){requestAnimationFrame(appendBatch);return}
  morePicks=new IntersectionObserver(entries=>{
   if(version!==pickerVersion||!entries.some(e=>e.isIntersecting))return;
   morePicks.disconnect();
   appendBatch();
  },{root,rootMargin:"500px 0px"});
  morePicks.observe(root.lastElementChild);
 }
 appendBatch();
 updateChosen();
}
function updateChosen(){
 const ipa=$("sourceMode").value==="ipa";
 $("chosen").textContent=ipa?"已选 "+SoundLesson.chosen()+" 个音标":"已选 "+selected.size+" 个单词（最多 100 个）";
 $("publish").disabled=busy||!$("classSelect").value||(ipa?!SoundLesson.ready():!selected.size||selected.size>100);
}
async function loadTeacher(){
 const {data,error}=await db.auth.getUser();if(error)throw error;if(!data.user)throw Error("请先在教师工作台登录。");teacher=data.user;
 const a=await db.from("classes").select("id,name,invite_code").eq("teacher_id",teacher.id).order("created_at",{ascending:false});
 if(a.error)throw a.error;
 classes=a.data||[];
 const current=$("classSelect").value||new URLSearchParams(location.search).get("class");
 $("classSelect").replaceChildren();for(const c of classes){const opt=el("option",c.name);opt.value=c.id;$("classSelect").append(opt)}
 if(classes.some(c=>String(c.id)===current))$("classSelect").value=current;
 if(query.get("view")!=="progress"){
  libraryReady=null;
  if(!window.batchLinkHandled&&query.get("source")==="batch")$("sourceMode").value="batch";
  await chooseSource(false);
 }
 $("subtitle").textContent="教师工作台 · 作业与练习进度";await loadTeacherTasks();
}
let libraryReady;
async function loadLibrary(){
 if(typeof ukPlayer==="undefined")await loadTeacherScript("./audio/ipa-uk.js?v=8");
 if(typeof WordLookup==="undefined")await loadTeacherScript("./word-lookup.js?v=3");
 const result=await db.from("words").select("id,word,ipa_uk,meaning_zh").eq("teacher_id",teacher.id).order("word",{ascending:true});
 if(result.error)throw result.error;
 words=(result.data||[]).filter(validWord);
 try{
  batches=await rpc("phonics_list_word_batches",{});
  if(!Array.isArray(batches))throw Error();
  batchError="";
 }catch{batches=[];batchError="词汇组暂时无法加载，请刷新重试。"}
 fillBatches();
}
async function chooseSource(auto=true){
 if($("sourceMode").value!=="ipa"){
  if(!teacher)return;
  $("publish").disabled=true;
  try{await (libraryReady??=loadLibrary())}catch(e){libraryReady=null;fail(e);return}
  if($("sourceMode").value==="ipa")return;
  if(!window.batchLinkHandled&&query.get("source")==="batch"){
   window.batchLinkHandled=true;
   const requested=query.get("batch");
   if(requested&&batches.some(b=>String(b.id)===requested))$("batchSelect").value=requested;
   auto=true;
  }
 }
 syncSource(auto);
}
function assignmentLink(id,classId){
 const c=classes.find(c=>String(c.id)===String(classId));
 const url=new URL("classwork.html",location.href);url.searchParams.set("assignment",String(id));
 if(c?.invite_code)url.searchParams.set("code",String(c.invite_code));
 return url.href;
}
async function copyAssignment(link){
 try{await navigator.clipboard.writeText(link);notice("作业链接已复制，可发送给学生或家长。","ok")}
 catch(e){window.prompt("请复制以下作业链接：",link)}
}
function showNewShare(id,cid){
 const url=assignmentLink(id,cid);$("newAssignmentLink").value=url;$("newAssignmentShare").hidden=false;
 $("copyNewAssignment").onclick=()=>copyAssignment(url);$("newAssignmentLink").onclick=()=>$("newAssignmentLink").select();
}
function bar(done,total){const n=el("div",undefined,"progress"),i=el("i");i.style.width=(total?Math.min(100,100*done/total):0)+"%";n.append(i);return n}
function dateText(v){return v?String(v).slice(0,10):"不限日期"}
async function loadTeacherTasks(){
 const cid=$("classSelect").value,req=++teacherRequest,root=$("teacherTasks");root.textContent=cid?"正在加载…":"请先创建班级。";updateChosen();if(!cid)return;
 try{const assignments=await rpc("phonics_classwork_teacher",{p_class:cid});if(req!==teacherRequest)return;root.replaceChildren();notice("课堂已连接。","ok");
 if(!assignments.length){root.append(el("p","这个班级还没有作业。"));return}
 for(const a of assignments){const card=el("article",undefined,"task"),row=el("div",undefined,"row spread");
 row.append(el("h3",a.title),el("span",a.archived?"已归档":"进行中","tag"));card.append(row,el("p",dateText(a.due_date)+" · "+a.word_count+" 个单词","muted"));
 const students=a.students||[],finished=students.filter(s=>Number(s.done)>=Number(a.word_count)).length;
 card.append(el("p",finished+" / "+students.length+" 名学生完成"),bar(finished,students.length));
 if(students.length){const table=el("table",undefined,"table"),head=el("tr");for(const t of ["学生","已练习","状态"])head.append(el("th",t));table.append(head);
 for(const s of students){const tr=el("tr");tr.append(el("td",s.name),el("td",s.done+" / "+a.word_count),el("td",Number(s.done)>=Number(a.word_count)?"完成":"未完成"));table.append(tr)}card.append(table)}else card.append(el("p","暂无通过新课堂入口加入的学生。","muted"));
 if(!a.archived)card.append(button("复制作业链接",()=>copyAssignment(assignmentLink(a.id,cid))));
 if(!a.archived)card.append(button("归档作业",async()=>{if(!confirm("归档后，学生将不能继续练习此作业。已有记录保留。"))return;try{await rpc("phonics_classwork_archive",{p_assignment:a.id});$("newAssignmentShare").hidden=true;await loadTeacherTasks()}catch(e){fail(e)}}));
 root.append(card)
 }
 }catch(e){if(req===teacherRequest){root.textContent=msg(e);fail(e)}}
}
async function publish(){
 if(busy)return;
 if($("sourceMode").value==="ipa"){await SoundLesson.publish();return}
 const cid=$("classSelect").value,title=$("taskTitle").value.trim(),ids=[...selected];
 if(!cid||!title||ids.length<1||ids.length>100){notice("请选择班级、填写名称并选择 1–100 个单词。","error");return}
 busy=true;updateChosen();try{const assignmentId=await rpc("phonics_classwork_publish",{p_class:cid,p_title:title,p_due:$("due").value||null,p_word_ids:ids});$("taskTitle").value="";selected.clear();renderPicker();await loadTeacherTasks();if(assignmentId)showNewShare(assignmentId,cid);notice("作业发布成功。","ok")}catch(e){fail(e)}finally{busy=false;updateChosen()}
}
function enterAssignment(a,w){
 const item=w||a.items.find(w=>!w.done)||a.items[0];
 if(!item){notice("这份作业没有可练习的单词。","error");return false}
 if(!setLocal(practiceKey,{id:item.id,word:item.word,ipa:item.ipa_uk,meaning:item.meaning_zh,title:a.title})||!setLocal("phonics.study.queue.v1",{kind:"assignment",title:a.title,words:a.items})){
  sessionStorage.removeItem(practiceKey);notice("浏览器无法保存当前作业会话。","error");return false;
 }
 const url=new URL("student_learning.html",location.href);url.searchParams.set("task",item.id);location.replace(url.href);return true;
}
function sharedJoin(){
 const url=new URL("student_join.html",location.href);
 if(sharedAssignment)url.searchParams.set("assignment",sharedAssignment);
 if(sharedCode)url.searchParams.set("code",sharedCode);
 return url.href;
}
function showSharedJoin(message){
 $("studentLogin").hidden=false;$("studentTasksCard").hidden=true;$("studentJoinLink").href=sharedJoin();
 $("studentJoinLink").textContent=sharedCode?"加入课堂并开始作业":"输入邀请码并开始作业";
 $("subtitle").textContent=message;notice(message);
}
function renderStudent(data){
 $("studentIdentity").textContent=data.class_name+" · "+data.name;$("studentLogin").hidden=true;$("studentTasksCard").hidden=false;
 const root=$("studentTasks");root.replaceChildren();
 if(!data.assignments?.length){root.append(el("p","老师还没有发布作业。"));return}
 for(const a of data.assignments){const block=el("article",undefined,"task"),done=a.items.filter(w=>w.done).length;block.append(el("h3",a.title),el("p","截止："+dateText(a.due_date)+" · "+done+"/"+a.items.length+" 已练习","muted"),bar(done,a.items.length));
 if(a.target_ipa){
  block.append(SoundLesson.summary(a),button(done===a.items.length?"复习音标":done?"继续学习":"开始学习",()=>location.assign("classwork.html?assignment="+encodeURIComponent(a.id)),""));
  root.append(block);continue;
 }
 for(const w of a.items){const row=el("div",undefined,"studentword"),info=el("div");info.append(el("strong",w.word),el("p",(w.ipa_uk||"")+"　"+(w.meaning_zh||"")));
 if(w.done)info.append(el("span","已练习","tag done"));
 const go=button(w.done?"再练一次":"开始练习",()=>enterAssignment(a,w),"");row.append(info,go);block.append(row)}
 root.append(block)
 }
}
async function loadStudent(){
 const s=local(sessionKey);
 if(!s?.token){
  if(sharedAssignment){showSharedJoin("首次打开作业，请先填写姓名加入课堂。");location.replace(sharedJoin());return}
  $("subtitle").textContent="请先加入老师的班级。";notice("课堂作业需要邀请码。");return;
 }
 try{
  const data=await rpc("phonics_classwork_student",{p_token:s.token});
  if(sharedAssignment){
   const a=(data.assignments||[]).find(a=>String(a.id)===sharedAssignment);
   if(a?.target_ipa){SoundLesson.open(a);return}
   if(a){if(enterAssignment(a))return;renderStudent({...data,assignments:[a]});return}
   if(sharedCode&&s.code!==sharedCode){showSharedJoin("这份作业属于另一课堂，请确认后加入。");return}
   renderStudent({...data,assignments:[]});$("subtitle").textContent="这份作业已归档、已撤回或不可用。";notice("作业已不可用，请联系老师或返回我的作业。","error");const back=el("a","返回我的作业","button");back.href="classwork.html";$("studentTasks").replaceChildren(back);return;
  }
  renderStudent(data);$("subtitle").textContent="完成练习后，进度会自动同步给老师。";notice("正在显示最新作业。","ok");
 }catch(e){
  $("studentLogin").hidden=false;$("studentTasksCard").hidden=true;
  if(sharedAssignment){showSharedJoin("当前课堂会话无法验证，请重新加入或刷新重试。");return}fail(e);
 }
}
function loadTeacherScript(src){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=src;
  script.onload=resolve;
  script.onerror=()=>reject(Error("词库加载失败，请刷新重试。"));
  document.head.append(script);
 });
}
async function init(){
 if(mode==="student"&&query.has("sample")&&!sharedAssignment){
  SoundLesson.sample(query.get("sample"));return;
 }
 $("title").textContent=mode==="teacher"?"教师作业管理":"学生课堂作业";
 if(mode==="teacher"){document.body.classList.add("teaching");$("returnLink").hidden=false}
 $(mode).hidden=false;
 if(mode==="teacher"){
  const progress=query.get("view")==="progress";
  $("publishCard").hidden=progress;
  $("title").textContent=progress?"查看学生作业":"布置音标学习";
  for(const id of ["composeLink","progressLink"])$(id).onclick=e=>{
   e.preventDefault();const next=new URL($(id).href);next.searchParams.set("class",$("classSelect").value);location.assign(next);
  };
 }
 if(!window.supabase?.createClient){notice("课堂连接组件加载失败，请刷新。","error");return}
 db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
 if(mode==="teacher"){
  if(query.get("view")!=="progress")SoundLesson.setup();
  $("sourceMode").onchange=()=>chooseSource();$("batchSelect").onchange=()=>syncSource(true);$("filter").oninput=renderPicker;$("classSelect").onchange=()=>{$("newAssignmentShare").hidden=true;loadTeacherTasks()};$("reloadTeacher").onclick=()=>loadTeacher().catch(fail);$("publish").onclick=publish;
  $("selectVisible").onclick=()=>{for(const w of visibleWords()){if(selected.size>=100)break;selected.add(String(w.id))}renderPicker()};
  $("clearSelected").onclick=()=>{selected.clear();renderPicker()};
  try{await loadTeacher()}catch(e){fail(e);$("publish").disabled=true}
 }else{
  $("refreshStudent").onclick=loadStudent;
  $("leaveStudent").onclick=()=>{if(confirm("退出当前课堂会话？已有云端完成记录不删除。")){sessionStorage.removeItem(sessionKey);localStorage.removeItem(sessionKey);sessionStorage.removeItem(practiceKey);sessionStorage.removeItem("phonics.study.queue.v1");sessionStorage.removeItem("phonics.class.v1");location.href="student_join.html"}};
  await loadStudent();
 }
}
init().catch(fail);
