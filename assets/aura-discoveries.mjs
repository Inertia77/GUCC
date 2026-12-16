import {getSession,getAccessToken} from "../apps/command-center/src/auth.js";
import {CONFIG} from "../apps/command-center/src/config.js";
const root=document.getElementById('auraDiscovery');
const form=document.getElementById('auraDiscoveryForm');
const input=document.getElementById('auraDiscoveryText');
const status=document.getElementById('auraDiscoveryStatus');
const list=document.getElementById('auraDiscoveryList');
const count=document.getElementById('auraDiscoveryCount');
const shelf=document.getElementById('auraDiscoveryShelf');
const syncButton=document.getElementById('auraDiscoverySync');
const cloudLabel=document.getElementById('auraDiscoveryCloudLabel');
const prefix='gucc_aura_discoveries_v1:';
const owner=()=>String(getSession()?.user?.id||'');
const key=id=>prefix+id;
let loadedOwner='',local=[],cloud=[],online=false,busy=false,refreshAfter=false,storageOK=true;
const message=t=>{status.textContent=t;};
const valid=r=>r&&typeof r.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id)&&typeof r.text==='string'&&typeof r.createdAt==='string'&&!Number.isNaN(Date.parse(r.createdAt));
const same=(a,b)=>a.text.trim()===b.text&&Date.parse(a.createdAt)===Date.parse(b.createdAt);
function assertOwner(id){if(!id||owner()!==id||loadedOwner!==id)throw Error('登录身份已变化，请重新加载');}
function readLocal(id){
 const data=JSON.parse(localStorage.getItem(key(id))||'[]');
 if(!Array.isArray(data)||data.some(r=>!valid(r)||!r.text.trim()||r.text.length>2000))throw Error('本机草稿格式异常，原始数据未覆盖');
 return data;
}
function writeLocal(id,rows){assertOwner(id);localStorage.setItem(key(id),JSON.stringify(rows));local=rows;}
async function rpc(id,action,payload={}){
 assertOwner(id);const token=await getAccessToken();assertOwner(id);
 const response=await fetch(CONFIG.SUPABASE_URL.replace(/\/+$/,'')+'/rest/v1/rpc/aura_discovery_action',{
  method:'POST',headers:{apikey:CONFIG.SUPABASE_ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_payload:payload}),cache:'no-store'
 });
 const data=await response.json().catch(()=>null);assertOwner(id);
 if(!response.ok)throw Error(data?.message||'云端访问失败 '+response.status);
 return data;
}
async function readCloud(id){
 const rows=await rpc(id,'list');
 if(!Array.isArray(rows)||rows.some(r=>!valid(r)||!Object.hasOwn(r,'deletedAt'))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('云端灵感响应异常');
 return rows;
}
function reconcile(id){
 const map=new Map(cloud.map(r=>[r.id,r]));
 const current=readLocal(id);
 // Never discard local content on an uncertain write or a mismatched ID.
 const remaining=current.filter(r=>{const c=map.get(r.id);return !c||(!c.deletedAt&&!same(r,c));});
 if(remaining.length!==current.length)writeLocal(id,remaining);else local=current;
}
function resetIdentity(){
 loadedOwner=owner();local=[];cloud=[];online=false;storageOK=true;
 if(loadedOwner){try{local=readLocal(loadedOwner);}catch(e){storageOK=false;message(e.message);}}
}
function render(){
 const byId=new Map(cloud.map(r=>[r.id,r]));
 const merged=[...cloud.filter(r=>!r.deletedAt).map(r=>({...r,cloud:true})),...local.filter(r=>!byId.has(r.id)||(!byId.get(r.id).deletedAt&&!same(r,byId.get(r.id)))).map(r=>({...r,cloud:false}))].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
 form.querySelector('button').disabled=busy||!loadedOwner||!storageOK;input.disabled=!loadedOwner;
 syncButton.disabled=busy||!loadedOwner||!storageOK;
 cloudLabel.textContent=!loadedOwner?'尚未登录':online?'云端灵感':'本机待同步';
 list.replaceChildren();count.textContent=merged.length+' 条';
 if(!merged.length){const p=document.createElement('p');p.className='aura-discovery-empty';p.textContent='还没有可显示的灵感。';list.append(p);return;}
 for(const record of merged){
  const card=document.createElement('article');card.className='aura-discovery-card';
  card.dataset.discoveryId=record.id;card.dataset.discoveryStorage=record.cloud?'cloud':'local';
  const time=document.createElement('time');time.dateTime=record.createdAt;time.textContent=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(record.createdAt))+' · '+(record.cloud?'云端已核对':'本机待同步');
  const text=document.createElement('p');text.textContent=record.text;
  const actions=document.createElement('div');actions.className='aura-discovery-actions';
  const convert=document.createElement('button');convert.type='button';convert.dataset.discoveryConvert=record.id;convert.textContent='转为创作';convert.disabled=busy;
  convert.addEventListener('click',()=>{
   if(!owner()||owner()!==loadedOwner){void refresh();return;}
   const ui=window.GuccCreatorContextUI;
   if(!ui?.openNewProject){message('创作工具尚未就绪，请重新点击。');return;}
   ui.openNewProject(record.text);
  });
  const remove=document.createElement('button');remove.type='button';remove.className='aura-discovery-remove';remove.textContent='删除灵感';remove.disabled=busy||!storageOK;remove.addEventListener('click',()=>{
   if(window.confirm('删除这条灵感？已创建的项目不会受影响。'))void run('delete',record);
  });
  const attach=document.createElement('button');attach.type='button';attach.textContent='关联现有项目';attach.disabled=busy||!record.cloud;attach.title=record.cloud?'选择未锁定的进行中项目':'先同步原始灵感';
  attach.addEventListener('click',()=>{if(!record.cloud||owner()!==loadedOwner){void refresh();return;}const url=new URL('./apps/research-reference/',location.href);url.searchParams.set('type','discovery');url.searchParams.set('entity',record.id);window.location.assign(url.href);});
  actions.append(convert,attach,remove);card.append(time,text,actions);list.append(card);
 }
}
async function run(action,record){
 if(busy)return;const id=loadedOwner;if(!id||!storageOK)return;
 busy=true;render();
 try{
  cloud=await readCloud(id);online=true;reconcile(id);
  if(action==='sync'){
   for(const draft of [...local]){
    const result=await rpc(id,'save',draft);
    if(!valid(result)||result.id!==draft.id||(!result.deletedAt&&!same(draft,result)))throw Error('云端保存回执不一致');
   }
  }else if(action==='delete'){
   const existing=cloud.find(r=>r.id===record.id);
   if(existing&&!existing.deletedAt){
    if(!record.cloud&&!same(record,existing))throw Error('本机草稿与云端 ID 冲突，未删除');
    await rpc(id,'delete',{id:record.id});
    cloud=await readCloud(id);
    if(!cloud.some(r=>r.id===record.id&&r.deletedAt))throw Error('删除未获云端回读确认');
   }else if(!existing&&record.cloud)throw Error('未找到原云端记录，未删除');
   writeLocal(id,readLocal(id).filter(r=>r.id!==record.id));
  }
  cloud=await readCloud(id);reconcile(id);
  if(action==='sync'&&local.length)throw Error('仍有未核对的本机草稿');
  message(action==='delete'?'已核对删除结果。':local.length?'云端已读取 · '+local.length+' 条本机草稿待同步':'云端已核对 · 手机与电脑共享');
 }catch(e){
  if(owner()===id&&loadedOwner===id){online=false;try{local=readLocal(id);}catch{storageOK=false;}message('同步未确认，本机草稿保留：'+e.message);}
 }finally{
  busy=false;
  if(owner()!==loadedOwner){resetIdentity();refreshAfter=true;}
  render();if(refreshAfter){refreshAfter=false;void refresh();}
 }
}
async function refresh(){
 if(busy){refreshAfter=true;return;}
 if(owner()!==loadedOwner)resetIdentity();
 if(!loadedOwner){message('登录 GUCC DB 后可使用云端灵感。');render();return;}
 if(!storageOK){render();return;}
 try{local=readLocal(loadedOwner);}catch(e){storageOK=false;message(e.message);render();return;}
 render();await run('read');
}
if(root){
 form.addEventListener('submit',event=>{
  event.preventDefault();if(busy)return;const value=input.value.trim();if(!value)return;
  try{
   const id=loadedOwner;assertOwner(id);
   const record={id:crypto.randomUUID(),text:value,createdAt:new Date().toISOString()};
   writeLocal(id,[record,...readLocal(id)]);input.value='';shelf.open=true;message('已安全保存本机，正在核对云端。');render();void run('sync');
  }catch(e){message('保存失败，输入内容仍保留：'+e.message);}
 });
 syncButton.addEventListener('click',()=>void run('sync'));
 window.addEventListener('storage',e=>{if(e.key===key(owner())||e.key==='gameup_session_v5'){if(owner()!==loadedOwner)input.value='';void refresh();}});
 window.addEventListener('focus',()=>void refresh());
 window.addEventListener('online',()=>void refresh());
 void refresh();
}
