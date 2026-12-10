import {getSession} from "../apps/command-center/src/auth.js";
const root=document.getElementById('auraDiscovery');
const form=document.getElementById('auraDiscoveryForm');
const input=document.getElementById('auraDiscoveryText');
const status=document.getElementById('auraDiscoveryStatus');
const list=document.getElementById('auraDiscoveryList');
const count=document.getElementById('auraDiscoveryCount');
const shelf=document.getElementById('auraDiscoveryShelf');
const prefix='gucc_aura_discoveries_v1:';
const owner=()=>String(getSession()?.user?.id||'');
const storageKey=()=>owner()?prefix+owner():'';
let loadedOwner='',records=[];
const message=t=>{status.textContent=t;};
function refresh(){
 const current=owner();loadedOwner=current;records=[];
 form.querySelector('button').disabled=!current;input.disabled=!current;
 if(!current){message('登录 GUCC DB 后可保存本机灵感草稿。');render();return;}
 try{
  const raw=JSON.parse(localStorage.getItem(storageKey())||'[]');
  if(!Array.isArray(raw)||raw.some(r=>typeof r.id!=='string'||typeof r.text!=='string'||typeof r.createdAt!=='string'))throw Error('草稿格式不正确');
  records=raw;message('本机保存 · 尚未跨设备同步');
 }catch(error){form.querySelector('button').disabled=true;message('草稿无法读取，未覆盖原数据。'+error.message);}
 render();
}
function persist(next){
 if(!loadedOwner||owner()!==loadedOwner)throw Error('登录身份已变化，请重新加载');
 localStorage.setItem(storageKey(),JSON.stringify(next));
 records=next;render();
}
function render(){
 list.replaceChildren();count.textContent=String(records.length)+' 条';
 if(!records.length){const p=document.createElement('p');p.className='aura-discovery-empty';p.textContent='还没有灵感记录。';list.append(p);return;}
 for(const record of records){
  const card=document.createElement('article');card.className='aura-discovery-card';
  const time=document.createElement('time');time.dateTime=record.createdAt;const d=new Date(record.createdAt);time.textContent=Number.isNaN(d.valueOf())?'日期未核实':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d);
  const text=document.createElement('p');text.textContent=record.text;
  const actions=document.createElement('div');actions.className='aura-discovery-actions';
  const convert=document.createElement('button');convert.type='button';convert.dataset.discoveryConvert=record.id;convert.textContent='转为创作';
  convert.addEventListener('click',()=>{
   if(!owner()||owner()!==loadedOwner){refresh();return;}
   const ui=window.GuccCreatorContextUI;
   if(!ui?.openNewProject){message('创作工具尚未就绪，请稍后重新点击。');return;}
   ui.openNewProject(record.text);
  });
  const remove=document.createElement('button');remove.type='button';remove.className='aura-discovery-remove';remove.textContent='删除草稿';remove.addEventListener('click',()=>{
   if(!window.confirm('删除这条本机灵感草稿？已创建的项目不会受影响。'))return;
   try{const current=JSON.parse(localStorage.getItem(storageKey())||'[]');persist(current.filter(r=>r.id!==record.id));message('草稿已删除。');}catch(e){message('未删除：'+e.message);}
  });
  actions.append(convert,remove);card.append(time,text,actions);list.append(card);
 }
}
if(root){
 form.addEventListener('submit',event=>{
  event.preventDefault();const value=input.value.trim();if(!value)return;
  try{
   const current=JSON.parse(localStorage.getItem(storageKey())||'[]');
   if(!Array.isArray(current))throw Error('原始草稿格式不正确');
   const record={id:crypto.randomUUID(),text:value,createdAt:new Date().toISOString()};
   persist([record,...current]);input.value='';shelf.open=true;message('已保存本机灵感。尚未创建任何项目。');
  }catch(e){message('保存失败，输入内容仍保留：'+e.message);}
 });
 window.addEventListener('storage',e=>{if(e.key===storageKey()||e.key==='gameup_session_v5'){if(owner()!==loadedOwner)input.value='';refresh();}});
 refresh();
}
