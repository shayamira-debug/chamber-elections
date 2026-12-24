'use strict';
const base='https://dnndpkyggfjvapnlavhf.supabase.co',apikey='sb_publishable_tUlWdDk81Eg7AvNzC6NMow_EL_3-H6l';
const $=id=>document.getElementById(id), q=$('query'), msg=$('status'), list=$('list');
let session, mode='all', version=0, pending, timer, last=0, refreshing;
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
 return s
}
function logout(reason=''){
 const old=session; session=null;refreshing=null;q.value='';reset();
 $('app').hidden=true;$('login').hidden=false;$('error').textContent=reason;
 if(old)post('/auth/v1/logout?scope=local',{},old.access_token).catch(()=>{});
}
$('exit').onclick=()=>logout();
$('form').onsubmit=async e=>{
 e.preventDefault();$('enter').disabled=true;$('error').textContent='מתחבר…';
 try{
 session=await auth('password',{email:$('mail').value.trim(),password:$('pass').value});
 last=Date.now();$('login').hidden=true;$('app').hidden=false;$('error').textContent='';
 document.querySelector('nav button').click();
 }catch(err){$('error').textContent=err===400?'בדקו את המייל והסיסמה ואישור החשבון':err===429?'נסיונות רבים מדי. נסו שוב בהמשך':'ההתחברות נכשלה. בדקו את החיבור ונסו שוב'}
 finally{$('pass').value='';$('enter').disabled=false}
};
function expired(){
 if(session&&Date.now()-last>=900000)logout('עברו 15 דקות ללא פעילות. התחברו מחדש');
 return !session
}
for(const event of ['pointerdown','keydown','input','scroll'])document.addEventListener(event,()=>{if(!expired())last=Date.now()},{passive:true});
setInterval(expired,10000);document.addEventListener('visibilitychange',expired);
function add(parent,tag,text,cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el
}
function card(r){
 const box=add(list,'article','');
 add(box,'h2',r.company_name);
 add(box,'div',[r.first_name?.trim(),r.last_name?.trim()].filter(Boolean).join(' ')||'נציג לא הוגדר');
 const f=add(box,'footer',''), b=add(f,'button',r.company_number);
 b.setAttribute('aria-label','העתקת ח.פ. '+r.company_number);
 b.onclick=async()=>{
 try{await navigator.clipboard.writeText(r.company_number);b.textContent='הועתק ✓'}
 catch{const range=document.createRange();range.selectNodeContents(b);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);msg.textContent='סמנו את המספר והעתיקו ידנית'}
 setTimeout(()=>b.textContent=r.company_number,1300)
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
 if(expired()||value.replace(/[^a-zA-Z0-9א-ת]/g,'').length<2)return;
 $('intro').hidden=true;msg.textContent='מחפש…';
 timer=setTimeout(async()=>{
 try{
 if(expired())return;
 if(Date.now()>=session.until){
 refreshing??=auth('refresh_token',{refresh_token:session.refresh_token});
 const fresh=await refreshing;if(id!==version)return;session=fresh;refreshing=null;
 }
 pending=new AbortController();
 const rows=await post('/rest/v1/rpc/search_companies',{p_query:value,p_mode:mode},session.access_token,pending.signal);
 if(id!==version||expired())return;
 const n=Number(rows[0]?.total_results||rows.length);
 msg.textContent=!n?'לא נמצאו תוצאות':n===1?'נמצאה חברה אחת':n>rows.length?'מוצגות '+rows.length+' מתוך '+n+' חברות. צמצמו את החיפוש':'נמצאו '+n+' חברות';
 rows.forEach(card)
 }catch(err){
 if(id!==version)return;
 const renewing=!!refreshing;refreshing=null;
 if(err===403)return logout('אין הרשאת חיפוש. פנו למנהל המערכת');
 if(err===401||renewing)return logout('יש להתחבר מחדש');
 msg.textContent='החיפוש נכשל. בדקו את החיבור ונסו שוב';add(list,'button','ניסיון נוסף').onclick=search
 }
 },250)
}
q.oninput=search;q.onkeydown=e=>{if(e.key==='Enter')q.blur()};
$('clear').onclick=()=>{q.value='';search();q.focus()};
const tabs=document.querySelectorAll('nav button');
tabs.forEach(b=>b.onclick=()=>{mode=b.dataset.mode;tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));search();q.focus()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
