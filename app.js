'use strict';
const base='https://dnndpkyggfjvapnlavhf.supabase.co',apikey='sb_publishable_tUlWdDk81Eg7AvNzC6NMow_EL_3-H6l';
const $=id=>document.getElementById(id), q=$('query'), msg=$('status'), list=$('list');
let session, mode='all', version=0, pending, timer, persistent=false, refreshing;
async function post(path,data,token,signal){
 const ctl=new AbortController(), timeout=setTimeout(()=>ctl.abort(),15000);
 signal?.addEventListener('abort',()=>ctl.abort(),{once:true});
 try{
 const r=await fetch(base+path,{method:'POST',headers:{apikey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data),signal:ctl.signal,cache:'no-store',credentials:'omit'});
 if(!r.ok)throw r.status;
 return r.status===204?null:r.json();
 }finally{clearTimeout(timeout)}
}
async function auth(type,data){
 const s=await post('/auth/v1/token?grant_type='+type,data);
 if(!s.access_token)throw 401;
 s.until=Date.now()+1000*(s.expires_in||3600)-60000;
 return {access_token:s.access_token,refresh_token:s.refresh_token,until:s.until}
}
const key='chamber-elections:dnndpkyggfjvapnlavhf:session';
function read(){
 try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(session));persistent=true}
 catch{persistent=false;msg.textContent='הדפדפן חסם שמירת התחברות. לאחר טעינה מחדש תידרש כניסה'}
}
function forget(){try{localStorage.removeItem(key)}catch{} persistent=false}
function sync(){
 if(!persistent)return;
 const current=read();
 if(!current?.refresh_token){session=null;logout();return}
 session=current
}
window.addEventListener('storage',sync);
window.addEventListener('pageshow',sync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
async function renew(){
 sync();
 const old=session;
 if(!old||Date.now()<old.until)return;
 let fresh;
 try{fresh=await auth('refresh_token',{refresh_token:old.refresh_token})}
 catch(e){throw e===400?401:e}
 if(session?.refresh_token!==old.refresh_token)return;
 if(persistent&&read()?.refresh_token!==old.refresh_token){sync();return}
 session=fresh;if(persistent)save()
}
function ensureSession(){
 if(!refreshing){
 const work=navigator.locks?navigator.locks.request(key,renew):renew();
 refreshing=work;
 const done=()=>{if(refreshing===work)refreshing=null};
 work.then(done,done)
 }
 return refreshing
}
function logout(reason=''){
 const old=session;if(persistent)forget(); session=null;refreshing=null;q.value='';reset();
 $('app').hidden=true;$('login').hidden=false;$('error').textContent=reason;
 if(old)post('/auth/v1/logout?scope=local',{},old.access_token).catch(()=>{});
}
$('exit').onclick=()=>logout();
$('form').onsubmit=async e=>{
 e.preventDefault();$('enter').disabled=true;$('error').textContent='מתחבר…';
 try{
 session=await auth('password',{email:$('mail').value.trim(),password:$('pass').value});
 $('login').hidden=true;$('app').hidden=false;$('error').textContent='';
 document.querySelector('nav button').click();
 if($('remember').checked)save();else forget();
 }catch(err){$('error').textContent=err===400?'בדקו את המייל והסיסמה ואישור החשבון':err===429?'נסיונות רבים מדי. נסו שוב בהמשך':'ההתחברות נכשלה. בדקו את החיבור ונסו שוב'}
 finally{$('pass').value='';$('enter').disabled=false}
};
function add(parent,tag,text,cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el
}
function card(r){
 const box=add(list,'article','');
 add(box,'h2',r.company_name);
 add(box,'div',[r.first_name?.trim(),r.last_name?.trim()].filter(Boolean).join(' ')||'נציג לא הוגדר');
 const display=String(r.company_number).replace(/^([0-9]{3})([0-9]{3})([0-9]{3})$/, '$1 - $2 - $3');
 const f=add(box,'footer',''), b=add(f,'button',display);
 b.setAttribute('aria-label','העתקת ח.פ. '+r.company_number);
 b.onclick=async()=>{
 try{await navigator.clipboard.writeText(r.company_number);b.textContent='הועתק ✓'}
 catch{const range=document.createRange();range.selectNodeContents(b);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);msg.textContent='סמנו את המספר והעתיקו ידנית'}
 setTimeout(()=>b.textContent=display,1300)
 };
 const v=r.voting_status?.trim();
 if(v==='כן')add(f,'small','✓ זכאי להצבעה','yes');
 else if(v==='לא')add(f,'small','× אינו זכאי להצבעה','no');
 else add(f,'small','נדרש בירור');
}
function reset(){
 version++;clearTimeout(timer);pending?.abort();list.replaceChildren();msg.textContent='';
 $('clear').hidden=!q.value;$('intro').hidden=false;
}
function search(){
 reset();const id=version,value=q.value.trim();
 if(!session||value.replace(/[^a-zA-Z0-9א-ת]/g,'').length<2)return;
 $('intro').hidden=true;msg.textContent='מחפש…';
 timer=setTimeout(async()=>{
 try{
 if(!session)return;
 await ensureSession();
 if(id!==version||!session)return;
 pending=new AbortController();
 const rows=await post('/rest/v1/rpc/search_companies',{p_query:value,p_mode:mode},session.access_token,pending.signal);
 if(id!==version||!session)return;
 const n=Number(rows[0]?.total_results||rows.length);
 msg.textContent=!n?'לא נמצאו תוצאות':n===1?'נמצאה חברה אחת':n>rows.length?'מוצגות '+rows.length+' מתוך '+n+' חברות. צמצמו את החיפוש':'נמצאו '+n+' חברות';
 rows.forEach(card)
 }catch(err){
 if(id!==version)return;
 
 if(err===403)return logout('אין הרשאת חיפוש. פנו למנהל המערכת');
 if(err===401)return logout('יש להתחבר מחדש');
 msg.textContent='החיפוש נכשל. בדקו את החיבור ונסו שוב';add(list,'button','ניסיון נוסף').onclick=search
 }
 },250)
}
q.oninput=search;q.onkeydown=e=>{if(e.key==='Enter')q.blur()};
$('clear').onclick=()=>{q.value='';search();q.focus()};
const tabs=document.querySelectorAll('nav button');
tabs.forEach(b=>b.onclick=()=>{mode=b.dataset.mode;tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));search();q.focus()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});

const saved=read();
if(saved?.refresh_token&&saved.access_token&&Number.isFinite(saved.until)){
 session=saved;persistent=true;
 $('login').hidden=true;$('app').hidden=false;
}
