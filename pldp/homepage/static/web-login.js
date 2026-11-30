/* Browser-bound one-use QR approval. No user IDs or roles are supplied by JS. */
(()=>{
const entry=document.getElementById('webLogin'),box=document.getElementById('loginQR'),help=document.getElementById('loginHelp'),status=document.getElementById('loginStatus'),qr=document.getElementById('loginQRImage');
if(!entry)return;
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
entry.onclick=()=>open();document.getElementById('refreshLogin').onclick=()=>open();
legacy.onclick=()=>open('legacy');
document.getElementById('cancelLogin').onclick=async()=>{if(cancelling)return;cancelling=true;stop();box.hidden=help.hidden=true;qr.removeAttribute('src');try{if(pendingStart)await pendingStart.catch(()=>{});await call('cancel');}catch{}finally{cancelling=false;}};
window.addEventListener('pagehide',stop);
window.addEventListener('load',async()=>{
 if(new URLSearchParams(location.search).get('login')==='1'){await open();return;}
 try{const d=await call('session','GET');if(d.logged_in)entry.textContent='进入工作台';}catch{}
});
})();
