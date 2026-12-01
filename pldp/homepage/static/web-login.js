/* Browser-bound one-use QR approval. No user IDs or roles are supplied by JS. */
(()=>{
const entry=document.getElementById('webLogin'),box=document.getElementById('loginQR'),help=document.getElementById('loginHelp'),status=document.getElementById('loginStatus'),qr=document.getElementById('loginQRImage');
if(!entry)return;
const trialEntry=document.getElementById('rootTrialEntry');
const base='/pldp/web/portal/api/';let timer=null,generation=0,busy=false,cancelling=false,pendingStart=null;
function token(){return document.cookie.split('; ').find(v=>v.startsWith('csrftoken='))?.slice(10)||'';}
async function call(name,method='POST',query=''){
 const r=await fetch(base+name+'/'+query,{method,credentials:'same-origin',cache:'no-store',headers:method==='POST'?{'X-CSRFToken':token()}:{} });
 let data;try{data=await r.json();}catch{throw Error('登录接口暂不可用，请稍后重试。');}
 if(!r.ok||data.code!==0)throw Error(data.msg||'登录请求失败。');return data.data;
}
function stop(){generation++;clearTimeout(timer);timer=null;}
async function poll(g){
 if(g!==generation)return;
 try{const d=await call('status');if(g!==generation)return;if(d.status==='ready'){stop();location.assign('/pldp/web/portal/');return;}timer=setTimeout(()=>poll(g),1800);}
 catch(e){if(g===generation){stop();qr.hidden=true;status.textContent=e.message+' 点击刷新二维码重新获取。';}}
}
async function open(mode='wechat'){
 if(busy||cancelling)return;busy=true;entry.disabled=true;stop();const g=generation;
 document.getElementById('home').scrollIntoView({behavior:'smooth',block:'start'});box.hidden=help.hidden=false;qr.hidden=legacy.hidden=true;status.textContent='正在生成登录二维码…';
 try{const session=await call('session','GET');if(g!==generation)return;if(session.logged_in){location.assign('/pldp/web/portal/');return;}
 pendingStart=call('start','POST','?mode='+mode);const d=await pendingStart;if(g!==generation)return;if(d.status==='ready'){location.assign('/pldp/web/portal/');return;}qr.src=d.qr_image;qr.hidden=false;const native=d.scan_mode==='wechat';qr.alt=native?'用微信扫一扫打开电脑登录确认页':'使用小程序扫一扫授权网页登录';legacy.hidden=!native;status.textContent=native?'请用微信扫一扫，并在手机上确认登录 · 5分钟有效':'请用小程序内的扫一扫，并在手机上确认授权 · 5分钟有效';timer=setTimeout(()=>poll(g),1800);}
 catch(e){if(g===generation)status.textContent=e.message;}
 finally{pendingStart=null;busy=false;entry.disabled=false;}
}
const legacy=document.createElement('button');legacy.type='button';legacy.textContent='使用小程序内扫码';legacy.hidden=true;
document.getElementById('refreshLogin').after(legacy);
entry.onclick=()=>mobileScreen.matches?openMobile('login'):open();document.getElementById('refreshLogin').onclick=()=>open();
legacy.onclick=()=>open('legacy');
document.getElementById('cancelLogin').onclick=async()=>{if(cancelling)return;cancelling=true;stop();box.hidden=help.hidden=true;qr.removeAttribute('src');try{if(pendingStart)await pendingStart.catch(()=>{});await call('cancel');}catch{}finally{cancelling=false;}};
const mobileScreen=matchMedia('(max-width: 700px), (max-height: 550px) and (pointer: coarse)');
const dialog=document.createElement('dialog');
dialog.setAttribute('aria-labelledby','pldp-mobile-title');
dialog.innerHTML=`
  <style>
    #pldp-mobile-gate { box-sizing:border-box; width:min(420px,calc(100% - 28px)); max-height:calc(100dvh - 28px); overflow:auto; margin:auto; padding:20px; border:1px solid #d0ded6; border-radius:16px; background:#f9fbf7; color:#183830; }
    #pldp-mobile-gate::backdrop { background:#10282088; }
    #pldp-mobile-gate h2 { margin:0 0 10px; font-size:21px; }
    #pldp-mobile-gate p { margin:8px 0 14px; font-size:14px; }
    #pldp-mobile-gate button,#pldp-mobile-gate a { min-height:44px; display:inline-flex; align-items:center; padding:8px 12px; border:1px solid #b7cdc3; border-radius:8px; background:#e7eddf; color:#00513e; font:inherit; }
    #pldp-mobile-gate form { display:grid; gap:9px; }
    #pldp-mobile-gate [hidden] { display:none !important; }
    #pldp-mobile-gate label { display:grid; gap:3px; }
    #pldp-mobile-gate input { width:100%; min-width:0; padding:8px; border:1px solid #b7cdc3; border-radius:6px; font:16px system-ui; }
    #pldp-mobile-gate-close { margin-top:12px; }
  </style>
  <h2 id="pldp-mobile-title"></h2>
  <p id="pldp-mobile-message" role="status"></p>
  <button type="button" id="pldp-mobile-retry" hidden>重新授权</button>
  <a id="pldp-mobile-wechat" target="_blank" rel="noopener" hidden>打开微信确认</a>
  <button type="button" id="pldp-mobile-apply" hidden>填写试用申请</button>
  <form hidden>
    <label>营业执照上的组织名称<input name="organization_name" required maxlength="128"></label>
    <label>联系人姓名<input name="contact_name" required maxlength="64" autocomplete="name"></label>
    <label>联系电话<input name="contact_phone" required type="tel" inputmode="numeric" pattern="1[3-9][0-9]{9}" autocomplete="tel"></label>
    <label>营业执照<input name="license" required type="file" accept="image/jpeg,image/png"></label>
    <button type="submit">提交试用申请</button>
  </form>
  <button type="button" id="pldp-mobile-close">关闭</button>`;
dialog.id='pldp-mobile-gate';
document.body.append(dialog);
const mobileTitle=dialog.querySelector('h2');
const mobileMessage=dialog.querySelector('[role=status]');
const wechatLink=dialog.querySelector('a');
const retry=dialog.querySelector('#pldp-mobile-retry');
const apply=dialog.querySelector('#pldp-mobile-apply');
const form=dialog.querySelector('form');
let mobileIntent='login', mobileRun=0, mobileTimer, mobileRequest, mobileCancelling=false, uploaded, submissionKey;
let mobileWaiting=false, mobilePolling=false;
function showTrial(){
 mobileTitle.textContent='申请试用';
 apply.hidden=true;
 form.hidden=false;
 form.querySelector('input').focus();
}
async function openMobile(intent){
 if(mobileRequest||mobileCancelling)return;
 mobileIntent=intent;
 const run=++mobileRun;
 mobileWaiting=false;
 clearTimeout(mobileTimer);
 form.hidden=retry.hidden=apply.hidden=wechatLink.hidden=true;
 mobileTitle.textContent=intent==='trial'?'申请试用':'微信登录';
 mobileMessage.textContent='正在准备微信授权…';
 if(!dialog.open)dialog.showModal();
 try{
  const session=await call('session','GET');
  if(run!==mobileRun)return;
  if(session.logged_in){
   if(intent==='login')location.assign('/pldp/web/portal/');
   else mobileMessage.textContent='当前账号已有工作台权限，请直接登录。';
   return;
  }
  mobileRequest=call('start','POST','?mode=mobile&intent='+intent);
  const data=await mobileRequest;
  if(run!==mobileRun)return;
  if(data.status==='ready'){
   if(intent==='login')location.assign('/pldp/web/portal/');
   else mobileMessage.textContent='当前账号已有工作台权限，请直接登录。';
   return;
  }
  wechatLink.href=data.url_link;
  wechatLink.hidden=false;
  mobileMessage.textContent='打开微信，核对账号后确认。使用微信分身时，如手机系统显示选择框，请选正确的微信。';
 }catch(error){
  if(run===mobileRun){mobileMessage.textContent=error.message;retry.hidden=false;}
 }finally{mobileRequest=null;}
}
async function pollMobile(run){
 if(run!==mobileRun||!dialog.open||!mobileWaiting||mobilePolling)return;
 clearTimeout(mobileTimer);
 mobilePolling=true;
 try{
  const result=await call('status');
  if(run!==mobileRun||!dialog.open)return;
  if(result.status==='ready'){
   mobileWaiting=false;
   location.replace('/pldp/web/portal/');
   return;
  }
  if(result.status==='trial_required'){
   mobileWaiting=false;
   wechatLink.hidden=true;
   const trial=await call('mobile-trial','GET');
   if(run!==mobileRun)return;
   if (!trial.eligibility.can_submit) {
    mobileMessage.textContent=trial.eligibility.reason||'当前账号暂不可提交试用申请。';
    return;
   }
   mobileMessage.textContent='当前微信账号尚未加入组织，可申请厂家根组织试用。';
   if(mobileIntent==='trial')showTrial();else apply.hidden=false;
   return;
  }
  if(result.status==='denied'){
   mobileWaiting=false;
   wechatLink.hidden=true;retry.hidden=false;
   mobileMessage.textContent=result.message;
   return;
  }
 }catch(error){
  if(run===mobileRun){mobileWaiting=false;mobileMessage.textContent=error.message;retry.hidden=false;wechatLink.hidden=true;}
 }finally{
  mobilePolling=false;
  if(mobileWaiting&&dialog.open)mobileTimer=setTimeout(()=>pollMobile(mobileRun),1500);
 }
}
wechatLink.addEventListener('click',()=>{
 mobileMessage.textContent='请在微信中确认。返回本页后将自动继续。';
 mobileWaiting=true;
 void pollMobile(mobileRun);
});
function resumeMobile(){
 if(!document.hidden)void pollMobile(mobileRun);
}
document.addEventListener('visibilitychange',resumeMobile);
window.addEventListener('pageshow',resumeMobile);
window.addEventListener('focus',resumeMobile);
retry.onclick=()=>openMobile(mobileIntent);
apply.onclick=showTrial;
form.elements.license.onchange=()=>{uploaded=null;submissionKey=null;};
form.addEventListener('input',()=>{submissionKey=null;});
form.onsubmit=async event=>{
 event.preventDefault();
 const button=form.querySelector('[type=submit]');
 if(button.disabled)return;
 button.disabled=true;
 const run=mobileRun;
 const data=new FormData(form);
 const post=async(path,body,json=false)=>{
  const r=await fetch(base+path+'/',{method:'POST',credentials:'same-origin',
   headers:{'X-CSRFToken':token(),...(json?{'Content-Type':'application/json'}:{})},body});
  const payload=await r.json();
  if(!r.ok||payload.code!==0)throw Error(payload.msg||'申请提交失败，请重试。');
  return payload.data;
 };
 try{
  if(!uploaded){
   const file=new FormData();
   file.append('license',data.get('license'));
   const license=await post('mobile-trial/license',file);
   uploaded=license.license_upload_id||license.id;
  }
  if(run!==mobileRun)return;
  submissionKey ||= crypto.randomUUID();
  const result=await post('mobile-trial/submit',JSON.stringify({
   organization_name:data.get('organization_name'),contact_name:data.get('contact_name'),
   contact_phone:data.get('contact_phone'),license_upload_id:uploaded,request_id:submissionKey
  }),true);
  if(run!==mobileRun)return;
  form.hidden=true;form.reset();uploaded=null;submissionKey=null;
  mobileMessage.textContent='申请已提交 · '+result.status_label;
 }catch(error){if(run===mobileRun)mobileMessage.textContent=error.message;}
 finally{button.disabled=false;}
};
dialog.querySelector('#pldp-mobile-close').onclick=()=>dialog.close();
dialog.addEventListener('close',async()=>{
 mobileCancelling=true;
 mobileWaiting=false;
 ++mobileRun;
 clearTimeout(mobileTimer);
 form.reset();uploaded=null;submissionKey=null;
 try{if(mobileRequest)await mobileRequest.catch(()=>{});await call('cancel');}catch{}finally{mobileCancelling=false;}
});
if(trialEntry)trialEntry.addEventListener('click',event=>{
 if(!mobileScreen.matches)return;
 event.preventDefault();event.stopImmediatePropagation();openMobile('trial');
},true);
window.addEventListener('pagehide',stop);
window.addEventListener('load',async()=>{
 if(new URLSearchParams(location.search).get('login')==='1'){if(mobileScreen.matches)await openMobile('login');else await open();return;}
 try{const d=await call('session','GET');if(d.logged_in)entry.textContent='进入工作台';}catch{}
});
})();
