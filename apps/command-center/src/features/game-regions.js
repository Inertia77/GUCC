import {API,resetDbGameOptions} from '../api.js?v=region1';
import {isLoggedIn} from '../auth.js';

const labels={CN:'中国大陆服',GLOBAL:'国际服'};
let latest=[];
let requestNumber=0;
const get=id=>document.getElementById(id);
const regionOf=row=>row.server_scope===null?'':row.server_scope;

function rowElement(row){
 const item=document.createElement('div');
 item.className='gucc-region-row';
 const info=document.createElement('div');
 const name=document.createElement('strong');
 name.textContent=row.game_name;
 const code=document.createElement('small');
 code.textContent=row.game_key+' · '+(row.game_kind==='live_service'?'持续运营':'单机')+' · '+(row.play_tier+'级');
 info.append(name,code);
 const select=document.createElement('select');
 select.setAttribute('aria-label',row.game_name+' 区服');
 for(const [value,label] of [['','未确认／不适用'],['CN',labels.CN],['GLOBAL',labels.GLOBAL]]){
  const option=new Option(label,value);
  select.add(option);
 }
 select.value=regionOf(row);
 if(row.game_kind!=='live_service')select.disabled=true;
 const button=document.createElement('button');
 button.type='button';
 button.textContent='保存';
 button.disabled=true;
 const status=document.createElement('span');
 status.className='gucc-region-status';
 status.setAttribute('role','status');
 select.addEventListener('change',()=>{button.disabled=select.value===regionOf(row);status.textContent='';});
 button.addEventListener('click',async()=>{
  if(!isLoggedIn()||button.disabled)return;
  button.disabled=true;select.disabled=true;status.textContent='保存中…';
  try{
   const updated=await API.saveGameRegion({p_game_key:row.game_key,p_server_scope:select.value||null,p_expected_updated_at:row.updated_at});
   if(!isLoggedIn())return;
   const oldScope=row.server_scope;
   Object.assign(row,updated);
   if(row.server_scope!==(select.value||null))throw Error('区服回读不一致，请重新加载');
   const readback=await API.listGameRegions();
   if(!Array.isArray(readback)||!readback.some(g=>g.game_key===row.game_key&&g.server_scope===row.server_scope&&g.updated_at===row.updated_at)){
    throw Error('数据库独立回读不一致，请刷新');
   }
   latest=readback;
   resetDbGameOptions();
   status.textContent=(oldScope===row.server_scope?'无变化':'已保存')+' · 云端回读确认';
  }catch(error){
   status.textContent=error instanceof Error?error.message:'保存失败，请刷新';
  }finally{
   if(isLoggedIn()){
    select.disabled=row.game_kind!=='live_service';
    button.disabled=select.value===regionOf(row);
   }
  }
 });
 item.append(info,select,button,status);
 return item;
}
function render(rows){
 const container=get('gameRegionList');
 if(!container)return;
 container.replaceChildren(...rows.map(rowElement));
 if(!rows.length)container.textContent='暂无游戏配置。';
}
export function resetGameRegions(){
 requestNumber++;
 latest=[];
 const list=get('gameRegionList');if(list)list.replaceChildren();
 const status=get('gameRegionStatus');if(status)status.textContent='';
 const details=get('gameRegionDetails');if(details)details.open=false;
}
export async function loadGameRegions(){
 const currentRequest=++requestNumber;
 const message=get('gameRegionStatus');
 if(!isLoggedIn()){resetGameRegions();return;}
 if(message)message.textContent='读取 GUCC 权威游戏区服…';
 try{
  const rows=await API.listGameRegions();
  if(currentRequest!==requestNumber||!isLoggedIn())return;
  if(!Array.isArray(rows)||rows.some(r=>!r.game_key||!['CN','GLOBAL',null].includes(r.server_scope)))throw Error('区服数据无效');
  latest=rows;
  render(latest);
  if(message)message.textContent='已读取 '+rows.length+' 款游戏 · 当前修改仅影响 GUCC 游戏级区服';
 }catch(error){
  if(currentRequest===requestNumber&&message)message.textContent=error instanceof Error?error.message:'GUCC 区服读取失败';
 }
}
export function initGameRegions(){
 get('gameRegionDetails')?.addEventListener('toggle',event=>{
  if(event.currentTarget.open)void loadGameRegions();
 });
 get('refreshGameRegions')?.addEventListener('click',()=>void loadGameRegions());
}
