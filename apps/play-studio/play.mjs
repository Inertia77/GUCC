import {API} from '../command-center/src/api.js';
import {exchange,snapshot,equal} from './sync.mjs';
import {CONFIG} from '../command-center/src/config.js';
import {getSession,getAccessToken} from '../command-center/src/auth.js';
import {start, change, elapsed, advice} from './model.mjs';

const $ = id => document.getElementById(id);
const values = form => Object.fromEntries(new FormData(form));
const user = () => getSession()?.user?.id;
const owner = user();
const date = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',dateStyle:'short',timeStyle:'short'});
let db, games, state, busy = false;
const game = () => games.find(g=>g.game_key === $('game').value);
const clock = ms => [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
  .map(n=>String(n).padStart(2,'0')).join(':');
function line(node, ...parts) {
  const p=document.createElement('p');
  p.textContent=parts.filter(Boolean).join(' · ');
  node.append(p);
}
function attempts(node,s) {
  s.attempts.forEach((r,i)=>line(node,'#'+(i+1),r.score!==''?r.score+' 分':'',r.result,r.team,r.idea));
}
function tick(){
  const s=state?.active;
  if(!s)return;
  const now=Date.now(), ms=elapsed(s,now);
  $('clock').textContent=clock(ms);
  $('progress').hidden=!s.budget;
  if(s.budget)$('progress').value=Math.min(1,ms/(60000*s.budget));
  const hint=advice(s,now);
  if($('advice').textContent!==hint)$('advice').textContent=hint;
}
function policy(){
  const saved=state.policies.find(p=>p.key===game().game_key);
  $('policy').reset();
  if(saved)for(const key of ['focus','skip','priority'])$('policy').elements[key].value=saved[key];
}
const goals=s=>[s.cycle,s.boss,s.region,s.ideal&&'目标 '+s.ideal,s.acceptable&&'可接受 '+s.acceptable,s.budget&&'预算 '+s.budget+' 分钟'].filter(Boolean).join(' · ');
function render(){
  const s=state.active;
  $('setup').hidden=!!s;
  $('active').hidden=!s;
  if(s){
    $('title').textContent=s.name+' / '+s.mode;
    $('goal').textContent=goals(s);
    $('toggle').textContent=s.state==='active'?'暂停':'继续';
    $('attempt').hidden=$('result').hidden=!s.challenge;
    $('battle').disabled=s.state==='paused';
    $('runs').replaceChildren();
    attempts($('runs'),s);
    tick();
  }else policy();
  const history=$('history');
  history.replaceChildren();
  if(!state.history.length)line(history,'还没有记录。');
  for(const item of state.history){
    const box=document.createElement('details'), summary=document.createElement('summary');
    summary.textContent=[date.format(item.started),item.name,item.boss||item.mode,clock(item.ms)].join(' · ');
    box.append(summary);
    line(box,goals(item),item.reason,item.outcome,item.reward,item.note);
    attempts(box,item);
    history.append(box);
  }
}
function transaction(edit){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('records',edit?'readwrite':'readonly');
    const records=tx.objectStore('records'), read=records.get(owner);
    let next, failure;
    read.onsuccess=()=>{
      try{
        if(user()!==owner)throw Error('登录已变更，请刷新');
        next=read.result||{revision:0,policies:[],history:[],active:null};
        if(edit){
          if(next.revision!==state.revision)throw Error('其他页面已更新，请刷新后重试');
          edit(next);
          next.revision++;
          records.put(next,owner);
        }
      }catch(e){failure=e;tx.abort();}
    };
    tx.onabort=()=>reject(failure||Error('本机存储失败，请检查浏览器空间'));
    tx.oncomplete=()=>resolve(next);
  });
}
let conflict;
async function request(method,filter,body){
  const token=await getAccessToken();
  if(!token||owner!==user())throw Error('请重新登录');
  const url=CONFIG.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/play_studio_state?select=version,payload'+filter;
  const response=await fetch(url,{method,cache:'no-store',signal:AbortSignal.timeout(12000),
    headers:{apikey:CONFIG.SUPABASE_ANON_KEY,Authorization:'Bearer '+token,
      'Content-Type':'application/json',Prefer:'return=representation'},
    body:JSON.stringify(body)});
  if(!response.ok)throw Error('同步请求失败 ('+response.status+')');
  return response.json();
}
async function sync(prefer){
  if(busy)return;
  busy=true;
  $('studio').inert=true;
  $('status').textContent='正在核对云端记录…';
  $('resolve').hidden=true;
  try{
    const current=await transaction();
    if(current.revision!==state.revision)throw Error('其他标签页已更新，请刷新');
    const result=await exchange(state,request,prefer,conflict?.version);
    conflict=result.conflict;
    if(conflict){
      $('resolve').hidden=false;
      $('compare').textContent=JSON.stringify({本机:{会话:state.active,方针:state.policies},
        云端:{会话:conflict.payload.active,方针:conflict.payload.policies}},null,2);
      $('status').textContent='两端存在不同版本，请核对后选择。已结束的历史会按编号合并。';
      return;
    }
    const changed=!equal(snapshot(state),result.payload);
    state=await transaction(next=>Object.assign(next,result.payload,{cloudVersion:result.version,dirty:false}));
    if(changed){
      $('attempt').reset();$('finish').reset();render();
    }
    $('status').textContent='已保存并核对云端记录。';
  }catch(e){
    $('status').textContent='本机记录保留，尚未确认同步。'+e.message;
  }finally{busy=false;$('studio').inert=false;}
}
$('sync').onclick=()=>sync();
for(const choice of ['local','cloud'])$(choice).onclick=()=>sync(choice);

async function save(op,data){
  if(busy)return;
  busy=true;
  $('status').textContent='正在保存到本机…';
  try{
    let current;
    if(op==='plan'){
      const key=game().game_key;
      current=(await API.listGameRegions()).find(row=>row.game_key===key);
      if(!current||key!==game().game_key||current.server_scope!==game().server_scope)
        throw Error('游戏或区服已变化，请刷新确认');
    }
    state=await transaction(next=>{
      next.dirty=true;
      if(op==='policy'){
        const key=game().game_key;
        next.policies=next.policies.filter(p=>p.key!==key).concat({...data,key});
      }else if(op==='plan'){
        if(next.active)throw Error('已有会话');
        next.active=start(current,data,Date.now(),crypto.randomUUID());
      }else{
        next.active=change(next.active,op,data,Date.now());
        if(op==='end'){next.history.unshift(next.active);next.active=null;}
      }
    });
    if(op==='attempt'||op==='end')$('attempt').reset();
    if(op==='end'){$('finish').reset();$('plan').reset();mode();}
    render();
    $('resolve').hidden=true;
    if(state.cloudVersion){
      busy=false;
      return await sync();
    }
    $('status').textContent=op==='end'?'已保存到本机，未创建重试任务。':'已保存到本机。';
  }catch(e){
    $('status').textContent='未保存。'+e.message;
    $('status').scrollIntoView();
  }finally{busy=false;}
}
function mode(){
  const challenge=$('mode').value==='高难挑战';
  $('target').hidden=$('target').disabled=!challenge;
}
$('game').onchange=policy;
$('mode').onchange=mode;
$('toggle').onclick=()=>save(state.active.state==='active'?'pause':'resume');
for(const id of ['policy','plan','attempt','finish']){
  $(id).onsubmit=e=>{e.preventDefault();save(id==='finish'?'end':id,values($(id)));};
}
window.addEventListener('storage',()=>{if(user()!==owner)location.reload();});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
async function init(){
  if(!owner)throw Error('请先登录游戏档案，再返回此页。');
  games=await API.listGameRegions();
  if(!Array.isArray(games)||!games.length||games.some(g=>!g.game_key||!['CN','GLOBAL',null].includes(g.server_scope)))
    throw Error('游戏目录不可用，请刷新重试。');
  for(const g of games)$('game').add(new Option(g.game_name+' · '+(g.server_scope||'区服未确认或不适用'),g.game_key));
  db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('gucc-play-v1',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('records');
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(Error('无法打开本机存储'));
  });
  state=await transaction();
  mode();render();
  $('studio').hidden=false;
  $('status').textContent='仅保存在本机。';
  if(state.cloudVersion)await sync();
  setInterval(tick,1000);
}
init().catch(e=>{$('status').textContent=e.message;});
