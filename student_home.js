const SUPABASE_URL='https://blhgrvdetgrvpidvlgkw.supabase.co';
const SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJsaGdydmRldGdydnBpZHZsZ2t3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMzM0MTIsImV4cCI6MjExMzYwOTQxMn0.NdhCwjRoyFW9YYK0NbUjgIuISC5klAq-i_n2_Ixy7ew';
const $=id=>document.getElementById(id)
const key='phonics.classwork.v1'
const avatars=['icons/u192.png','xiaomi-mic.webp','xiaomi.webp']
const db=window.supabase?.createClient(SUPABASE_URL,SUPABASE_ANON_KEY)
const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',year:'numeric'})
const shortDate=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric'})
let session,profile,toast
function readSession(){
 try{return JSON.parse(sessionStorage.getItem(key)||localStorage.getItem(key)||'null')}catch{return null}
}
function logout(){
 for(const k of [key,'phonics.assignment.item.v1','phonics.study.queue.v1','phonics.class.v1'])sessionStorage.removeItem(k)
 localStorage.removeItem(key)
 location.replace('index.html')
}
function card(a,index){
 const n=document.createElement(a?'a':'div')
 n.className='lesson'
 const copy=document.createElement('div'),title=document.createElement('strong'),info=document.createElement('small'),img=new Image()
 img.src=avatars[[2,1,0][index]];img.alt=''
 if(a){
  n.href='classwork.html?assignment='+encodeURIComponent(a.id)
  title.textContent=a.title
  const count=a.items.length,done=a.items.filter(w=>w.done).length
  info.textContent=done===count?'已完成 · '+count+' 个单词':done?'已练习 '+done+' / '+count+' 个单词':count+' 个单词'
  if(a.target_ipa)info.textContent="/"+a.target_ipa+"/ · "+info.textContent
  if(index){
   const date=document.createElement('time')
   date.dateTime=a.created_at;date.textContent=shortDate.format(new Date(a.created_at))
   copy.append(date)
  }
  copy.append(title,info)
  if(!index){
   const go=document.createElement('span')
   go.className='action';go.textContent='▶ '+(done===count?'复习':done?'继续':'开始')
   copy.append(go)
  }
 }else{
  title.textContent=index?'暂无往日作业':'今天还没有作业'
  info.textContent=index?'以前的作业会显示在这里。':'老师发布后就能在这里看到。'
  copy.append(title,info)
 }
 n.append(copy,img)
 return n
}
function showProfile(){
 $('who').textContent=profile.name
 $('className').textContent=profile.class_name
 $('avatar').src=avatars[profile.avatar]||avatars[0]
 $('settings').disabled=false
}
async function load(){
 session=readSession()
 if(!session?.token){location.replace('student_join.html');return}
 try{
  const {data,error}=await db.rpc('phonics_classwork_student',{p_token:session.token})
  if(error)throw error
  profile=data;showProfile()
  const now=new Date(),day=calendar.format(now)
  $('day').textContent=shortDate.format(now)
  const recent=data.assignments.filter(a=>a.created_at).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))
  const today=recent.filter(a=>calendar.format(new Date(a.created_at))===day)
  const past=recent.filter(a=>calendar.format(new Date(a.created_at))!==day&&Date.parse(a.created_at)<now).slice(0,2)
  $('today').replaceChildren(card(today.find(a=>a.items.some(i=>!i.done))||today[0],0))
  $('historyCards').replaceChildren(...(past.length?past:[null]).map((a,i)=>card(a,i+1)))
  $('work').hidden=false;$('loading').hidden=true
 }catch(e){
  $('work').hidden=true;$('loading').hidden=false
  $('loading').innerHTML='暂时无法读取作业。<a href="student_home.html">重试</a>　<a href="student_join.html?login=1">重新登录</a>'
 }
}
avatars.forEach((src,i)=>{
 const label=document.createElement('label'),radio=document.createElement('input'),image=new Image()
 radio.type='radio';radio.value=i;radio.name='picture';image.src=src
 image.alt=['优米抱爱心','优米拿话筒','优米写作业'][i]
 label.append(radio,image);$('avatars').append(label)
})
$('settings').onclick=()=>{
 $('profile').reset()
 $('username').value=profile.name
 $('account').value=profile.account||''
 $('account').required=!!profile.account
 $('profile').elements.picture.value=profile.avatar||0
 $('accountTip').textContent=profile.account?'更改账号或密码后，其他设备需重新登录。':'可选。设置账号和密码后，换设备也能继续学习。请勿使用真实姓名或手机号。'
 $('oldLabel').hidden=!profile.account
 $('confirmLabel').hidden=true
 $('error').textContent=''
 $('prefs').showModal()
}
$('closePrefs').onclick=()=>$('prefs').close()
$('prefs').onclose=()=>$('profile').reset()
$('password').oninput=()=>{$('confirmLabel').hidden=!$('password').value}
$('logout').onclick=()=>{
 if(confirm(profile.account?'确认退出学生账号？':'还未设置账号，退出后无法通过姓名找回原进度。确认退出？'))logout()
}
$('profile').onsubmit=async e=>{
 e.preventDefault()
 const name=$('username').value.trim(),acct=$('account').value.trim().toLowerCase(),password=$('password').value
 const fail=message=>{$('error').textContent=message}
 if(!name)return fail('请填写用户名。')
 if(!profile.account&&!!acct!==!!password)return fail('请同时设置账号和密码。')
 if(profile.account&&(password||acct!==profile.account)&&!$('old').value)return fail('请填写当前密码。')
 if(password&&password!==$('confirmPassword').value)return fail('两次输入的密码不一致。')
 $('save').disabled=true;$('save').textContent='正在保存…'
 try{
  const {data,error}=await db.rpc('phonics_student_identity',{p_token:session.token,p_name:name,p_avatar:Number($('profile').elements.picture.value),p_account:acct||null,p_current:$('old').value||null,p_new:password||null})
  if(error)throw error
  if(!data?.token)return fail(data?.error||'保存失败，请重新登录。')
  const remember=JSON.parse(localStorage.getItem(key)||'null')?.token===session.token
  session={...session,token:data.token,name:data.name,className:data.class_name}
  sessionStorage.setItem(key,JSON.stringify(session))
  if(remember)localStorage.setItem(key,JSON.stringify(session))
  profile=data;showProfile();$('prefs').close()
  $('saved').hidden=false;clearTimeout(toast);toast=setTimeout(()=>$('saved').hidden=true,2200)
 }catch{fail('未能确认保存结果，请检查网络并刷新页面。')}
 finally{$('save').disabled=false;$('save').textContent='保存设置'}
}
window.addEventListener('pageshow',e=>{if(e.persisted)load()})
load()
