import {CONFIG} from "../apps/command-center/src/config.js";
import {getAccessToken,getSession} from "../apps/command-center/src/auth.js";
import {normalizeProjects,countsFor,nextTask,activeTasks,activeOutcomeProgress,LABELS} from "./creator-portal-core.mjs?v=2";

const root=document.getElementById("creatorDashboard");
const API=CONFIG.SUPABASE_URL.replace(/\/+$/,"")+"/rest/v1/rpc/creator_os_portal_dashboard";
let epoch=0,items=[],selectedFilter="active";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const url=id=>"./apps/video-workspace/production-system/?project="+encodeURIComponent(id);
const filters=[["active","进行中"],["completed","已完成"],["archived","已归档"],["trash","回收站"],["all","全部"]];
function date(value){
  if(!value)return"";
  const d=new Date(value);
  return Number.isNaN(d.valueOf())?"":new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Tokyo",month:"2-digit",day:"2-digit"}).format(d);
}
function buttons(counts){
  return filters.filter(([key])=>key==="all").map(([key,label])=>'<button type="button" data-cp-filter="'+key+'" class="'+(selectedFilter===key?"is-selected":"")+'" aria-pressed="'+(selectedFilter===key)+'">'+label+' '+(key==="all"?items.length:(counts[key]||0))+'</button>').join("");
}
function taskCard({project,task}){
  const params=new URLSearchParams({project:project.projectId,view:task.view||"outcomes"});
  if(task.videoId)params.set("video",task.videoId);
  if(task.deliverable)params.set("outcome",task.deliverable);
  return '<a class="cp-task" href="./apps/video-workspace/production-system/?'+esc(params.toString())+'">'+
  '<span class="cp-task-mark" aria-hidden="true">✦</span><span class="cp-task-copy"><small>'+esc(project.name)+'</small>'+
  '<strong>'+esc(task.title)+'</strong><span class="cp-task-detail">'+esc(task.label)+' · '+esc(task.reason)+'</span></span>'+
  '<span class="cp-task-go">打开 ↗</span></a>';
}
function projectCard(p){
  const progress=p.totalDeliverables?Math.min(100,Math.max(0,Math.round(p.confirmedDeliverables/p.totalDeliverables*100))):0;
  const label=LABELS[p.lifecycle]||"待接入";
  const task=nextTask(p);
  const desc=p.lifecycle==="active"?(task?.title||"查看项目")
    :p.lifecycle==="completed"?"项目已标记完成"
    :p.lifecycle==="archived"?"长期归档 · 可恢复"
    :p.lifecycle==="trash"?"回收站 · 可恢复":"旧项目 · 等待接入 Creator OS";
  return '<a class="cp-project cp-'+esc(p.lifecycle)+'" href="'+url(p.projectId)+'">'+
    '<div class="cp-project-main"><div class="cp-project-top"><span class="cp-life">'+esc(label)+'</span>'+
    '<small>'+esc(p.game)+(p.version?" · "+esc(p.version):"")+'</small></div>'+
    '<strong>'+esc(p.name)+'</strong><span>'+esc(desc)+'</span></div>'+
    '<div class="cp-project-side"><span>'+(p.totalDeliverables?"正式成果 "+p.confirmedDeliverables+"/"+p.totalDeliverables:"待登记视频")+'</span>'+
    (p.totalDeliverables?'<div class="cp-progress"><i style="width:'+progress+'%"></i></div>':"")+
    '<small>更新 '+esc(date(p.updatedAt))+'</small></div><span class="cp-chevron">↗</span></a>';
}
function renderProjects(){
  const el=document.getElementById("cpProjectList");if(!el)return;
  const subset=selectedFilter==="all"?items:items.filter(p=>p.lifecycle===selectedFilter);
  const empty={
    active:"目前没有进行中的项目。可以新建视频，或从其他分类恢复。",
    completed:"暂无标记完成的项目。",archived:"暂无归档项目。",
    trash:"回收站为空。",all:"暂无项目。"
  };
  el.innerHTML=subset.length?subset.map(projectCard).join("")
    :'<div class="cp-empty">'+esc(empty[selectedFilter]||"暂无项目")+'</div>';
}
function orbitDial({confirmed,total,unregistered,percent}){
  const ticks=Array.from({length:72},(_,i)=>{
    const a=i*Math.PI/36,r=i%6===0?107:111,x=Math.sin(a),y=-Math.cos(a);
    return '<line x1="'+(120+x*r).toFixed(2)+'" y1="'+(120+y*r).toFixed(2)+'" x2="'+(120+x*115).toFixed(2)+'" y2="'+(120+y*115).toFixed(2)+'" stroke="'+(i%6===0?'#b4cbe1':'#46637d')+'" stroke-width="'+(i%6===0?'1.2':'.6')+'"/>';
  }).join("");
  const stars=Array.from({length:29},(_,i)=>'<circle cx="'+(10+(i*37.71)%220).toFixed(1)+'" cy="'+(10+(i*i*19.17)%220).toFixed(1)+'" r="'+(i%7===0?1:.45)+'" fill="#c9eaff" opacity=".26"/>').join("");
  const dash=total?confirmed/total*100:0;
  const arc=dash>0?'<circle cx="120" cy="120" r="93" pathLength="100" stroke-dasharray="'+dash+' 100" transform="rotate(-90 120 120)" stroke="url(#cpOrbitLight)" stroke-width="4" stroke-linecap="round" class="cp-orbit-progress"/>':'';
  const value=total?percent+'%':'—';
  const detail=total?confirmed+' / '+total+' 项已确认':'暂无已登记成果';
  return '<figure class="cp-orbit" aria-label="进行中项目正式成果：'+esc(detail)+'">'+
    '<svg viewBox="0 0 240 240" aria-hidden="true"><defs>'+
    '<radialGradient id="cpOrbitBg"><stop stop-color="#23374d"/><stop offset=".6" stop-color="#111e33"/><stop offset="1" stop-color="#080f20"/></radialGradient>'+
    '<linearGradient id="cpOrbitLight"><stop stop-color="#78dce7"/><stop offset=".6" stop-color="#b6b8fb"/><stop offset="1" stop-color="#f5d38b"/></linearGradient></defs>'+
    '<circle cx="120" cy="120" r="116" fill="url(#cpOrbitBg)" stroke="#7287a9" stroke-width=".65"/>'+stars+
    '<g fill="none">'+ticks+'<circle cx="120" cy="120" r="101" stroke="#7690b4" opacity=".45" stroke-dasharray="1 4"/><circle cx="120" cy="120" r="93" stroke="#4b6888" stroke-width="4" opacity=".45"/>'+
    '<circle cx="120" cy="120" r="86" stroke="#8293af" stroke-width=".6" opacity=".55"/><circle cx="120" cy="120" r="70" stroke="#bfab76" stroke-dasharray="2 8" opacity=".5"/>'+arc+'</g><path d="M120 5 l4 6 -4 6 -4 -6Z" fill="#f4d692"/></svg>'+
    '<div class="cp-orbit-center"><small>正式成果</small><strong>'+value+'</strong><span>'+esc(detail)+'</span></div>'+
    '<figcaption>仅统计进行中项目'+(unregistered?' · '+unregistered+' 项目待登记成果':'')+'</figcaption></figure>';
}
function render(){
  const counts=countsFor(items),tasks=activeTasks(items),progress=activeOutcomeProgress(items);
  root.innerHTML=
    '<section class="cp-today"><header class="cp-head"><div class="cp-heading"><p class="cp-overline">MISSION CONTROL</p><h2>创作星环</h2></div>'+
    '<div class="cp-head-actions"><button id="cpRefresh" class="cp-refresh" type="button" aria-label="刷新项目" title="刷新项目">↻ <span>刷新</span></button></div></header>'+
    '<div class="cp-orbit-layout">'+orbitDial(progress)+
    '<div class="cp-orbit-mission"><div class="cp-section-top"><div><h3>当前制作任务</h3></div><span class="cp-total">'+tasks.length+' 项进行中</span></div>'+
    '<div class="cp-task-list">'+(tasks.length?tasks.slice(0,3).map(taskCard).join(""):
      '<div class="cp-calm"><span class="cp-calm-icon">◇</span><span><strong>暂无进行中的视频项目</strong><small>从创作中枢开始新作品。</small></span></div>')+'</div>'+
    (tasks.length>3?'<a class="cp-more-task" href="./apps/video-workspace/production-system/?view=outcomes">其余 '+(tasks.length-3)+' 个进行中项目 ↗</a>':'')+'</div></div></section>'+
    '<section class="cp-counters" aria-label="项目状态筛选">'+
    [["active","进行中"],["completed","已完成"],["archived","已归档"],["trash","回收站"]]
      .map(([key,label])=>'<button type="button" class="cp-counter'+(selectedFilter===key?' is-selected':'')+'" aria-pressed="'+(selectedFilter===key)+'" data-cp-filter="'+key+'"><strong>'+counts[key]+'</strong><span>'+label+'</span></button>').join("")+
    '</section>'+
    '<section class="cp-library"><div class="cp-section-top"><div><p class="cp-overline">PROJECT / REGISTRY</p><h3>项目档案 · <span id="cpFilterLabel">'+esc(selectedFilter==="all"?"全部":LABELS[selectedFilter])+'</span></h3></div>'+
    '<div class="cp-filters" role="group" aria-label="全部项目">'+buttons(counts)+'</div></div><div id="cpProjectList" class="cp-projects"></div></section>';
  root.querySelector("#cpRefresh")?.addEventListener("click",()=>{void load();});
  root.querySelectorAll("[data-cp-filter]").forEach(button=>button.addEventListener("click",()=>{
    selectedFilter=button.dataset.cpFilter;
    root.querySelectorAll("[data-cp-filter]").forEach(b=>{const active=b.dataset.cpFilter===selectedFilter;b.classList.toggle("is-selected",active);b.setAttribute("aria-pressed",String(active));});
    root.querySelector("#cpFilterLabel").textContent=selectedFilter==="all"?"全部":LABELS[selectedFilter];
    renderProjects();
    root.querySelector(".cp-library")?.scrollIntoView?.({behavior:"smooth",block:"nearest"});
  }));
  renderProjects();
}
function localResume(){
  try{
    const saved=JSON.parse(localStorage.getItem("gucc_creator_os_v2")||"null");
    const project=saved?.projects?.find(p=>p.projectId===saved.selectedProjectId&&!p.deletedAt&&!p.archivedAt&&!p.completedAt&&p.status!=="TEST_FIXTURE");
    if(!project)return "";
    return '<a class="cp-task" href="'+url(project.projectId)+'"><span class="cp-task-copy"><small>继续上次工作 · 本浏览器记录，尚未核对云端</small><strong>'+esc(project.name)+'</strong><span>打开创作中枢后核对最新任务与同步状态。</span></span><span class="cp-task-go">继续 ↗</span></a>';
  }catch{return "";}
}
function login(){
  root.innerHTML=localResume()+'<div class="cp-connect"><p class="cp-overline">CREATOR / SIGN IN</p><h2>连接云端项目</h2>'+
    '<p>通过 GUCC 现有账户登录，读取你的 Creator OS 云端项目。</p>'+
    '<a class="cp-launch" href="./apps/command-center/">前往登录 ↗</a></div>';
}
function errorView(error){
  root.innerHTML='<div class="cp-connect cp-error"><p class="cp-overline">CLOUD / UNAVAILABLE</p>'+
    '<h2>暂时无法读取项目状态</h2><p>'+esc(error.message||"未知错误")+'</p>'+
    '<p>为避免误导，不会退回旧版 Production 待办。</p>'+
    '<button id="cpRetry" class="cp-refresh" type="button">重试</button></div>'+localResume();
  root.querySelector("#cpRetry")?.addEventListener("click",()=>{void load();});
}
async function load(){
  if(!root)return;
  const run=++epoch,session=getSession();
  if(!session?.access_token&&!session?.refresh_token){login();return;}
  if(!items.length)root.innerHTML='<div class="cp-loading">正在从 Supabase 核对项目状态…</div>';
  else root.setAttribute("aria-busy","true");
  try{
    const token=await getAccessToken();
    const response=await fetch(API,{method:"POST",headers:{
      apikey:CONFIG.SUPABASE_ANON_KEY,Authorization:"Bearer "+token,
      "Content-Type":"application/json"},body:"{}"});
    const result=await response.json().catch(()=>null);
    if(!response.ok)throw Error(result?.message||result?.error||"HTTP "+response.status);
    const fresh=normalizeProjects(result);
    if(run!==epoch)return;
    items=fresh;render();
  }catch(err){if(run===epoch)errorView(err);}
  finally{if(run===epoch)root.removeAttribute("aria-busy");}
}
window.addEventListener("storage",e=>{
  if(["gameup_session_v5","gucc_creator_os_v2"].includes(e.key))void load();
});
window.addEventListener("focus",()=>{if(!document.hidden)void load();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void load();});
void load();
