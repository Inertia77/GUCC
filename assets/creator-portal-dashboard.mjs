import {CONFIG} from "../apps/command-center/src/config.js";
import {getAccessToken,getSession} from "../apps/command-center/src/auth.js";
import {normalizeProjects,nextTask,activeTasks,activeOutcomeProgress,activeDashboardProjects,orbitModel,orbitColor} from "./creator-portal-core.mjs?v=2";

const root=document.getElementById("creatorDashboard");
const compact=root?.dataset.dashboardMode==="resume";
const API=CONFIG.SUPABASE_URL.replace(/\/+$/,"")+"/rest/v1/rpc/creator_os_portal_dashboard";
let epoch=0,items=[],orbitFocus="",orbitPage=0;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const url=id=>"./apps/video-workspace/production-system/?project="+encodeURIComponent(id);
const workspace="./apps/video-workspace/production-system/";
function date(value){
  if(!value)return"";
  const d=new Date(value);
  return Number.isNaN(d.valueOf())?"":new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Tokyo",month:"2-digit",day:"2-digit"}).format(d);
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
  const total=p.totalDeliverables,done=Math.min(total,p.confirmedDeliverables);
  const progress=total?Math.floor(done/total*100):null;
  const task=nextTask(p);
  const params=new URLSearchParams({project:p.projectId,view:"outcomes"});
  if(task?.videoId)params.set("video",task.videoId);
  if(task?.deliverable)params.set("outcome",task.deliverable);
  return '<article class="cp-project cp-active" data-orbit-project="'+esc(p.projectId)+'" style="--project-orbit:'+orbitColor(p)+'">'+
    '<div class="cp-project-main"><div class="cp-project-top"><span class="cp-life">'+esc(task?.label||"进行中")+'</span>'+
    '<small>'+esc(p.game)+(p.version?" · "+esc(p.version):"")+' · '+p.videoCount+' 条视频</small></div>'+
    '<strong>'+esc(p.name)+'</strong><span class="cp-project-next">下一步：'+esc(task?.title||"查看项目")+(task?.videoId?' · '+esc(task.reason):"")+'</span></div>'+
    '<div class="cp-project-side"><strong class="cp-project-percent">'+(progress===null?"—":progress+"%")+'</strong><span>'+(total?"正式成果 "+done+"/"+total:"待登记视频")+'</span>'+
    (total?'<div class="cp-progress"><i style="width:'+progress+'%"></i></div>':"")+
    '<small>更新 '+esc(date(p.updatedAt))+'</small></div><div class="cp-project-actions"><button type="button" class="cp-focus-project" data-orbit-focus="'+esc(p.projectId)+'" aria-pressed="'+(orbitFocus===p.projectId)+'" aria-label="聚焦 '+esc(p.name)+' 的星轨" title="聚焦星轨">◎</button><a class="cp-open-project cp-rename-project" href="'+workspace+'?project='+encodeURIComponent(p.projectId)+'&amp;view=outcomes&amp;editProject=1" aria-label="修改 '+esc(p.name)+' 的标题" title="修改项目标题">✎</a><a class="cp-open-project" href="'+workspace+'?'+esc(params.toString())+'" aria-label="打开 '+esc(p.name)+'">↗</a></div></article>';
}
function orbitDial(model){
  const {selected,activeCount,focusName,tracks,groups,page}=model;
  const {confirmed,total,unregistered,percent}=selected;
  const ticks=Array.from({length:72},(_,i)=>{
    const a=i*Math.PI/36,r=i%6===0?107:111,x=Math.sin(a),y=-Math.cos(a);
    return '<line x1="'+(120+x*r).toFixed(2)+'" y1="'+(120+y*r).toFixed(2)+'" x2="'+(120+x*115).toFixed(2)+'" y2="'+(120+y*115).toFixed(2)+'" stroke="'+(i%6===0?'#b4cbe1':'#46637d')+'" stroke-width="'+(i%6===0?'1.2':'.6')+'"/>';
  }).join("");
  const stars=Array.from({length:48},(_,i)=>'<circle cx="'+(120+Math.cos(i*2.399)*Math.sqrt(i/48)*108).toFixed(1)+'" cy="'+(120+Math.sin(i*2.399)*Math.sqrt(i/48)*108).toFixed(1)+'" r="'+(i%7===0?1:.45)+'" fill="#c9eaff" opacity=".23"/>').join("");
  const arcs=tracks.map(t=>{
    const r=t.radius,ratio=t.ratio,angle=(ratio||0)*Math.PI*2;
    return '<g class="cp-orbit-track" data-project-track="'+esc(t.projectId)+'" opacity="'+(t.focused?1:.22)+'"><circle cx="120" cy="120" r="'+r+'" stroke="'+t.color+'" stroke-width="5" opacity=".22"'+(ratio===null?' stroke-dasharray="2 5"':'')+'/>'+
    (ratio>0?'<circle cx="120" cy="120" r="'+r+'" pathLength="100" stroke-dasharray="'+(ratio*100)+' 100" transform="rotate(-90 120 120)" stroke="'+t.color+'" stroke-width="5" stroke-linecap="round" class="cp-orbit-progress"/>':'')+
    '<circle cx="'+(120+r*Math.sin(angle)).toFixed(2)+'" cy="'+(120-r*Math.cos(angle)).toFixed(2)+'" r="2.8" fill="'+t.color+'" stroke="#f1f6ff" stroke-width=".5"/></g>';
  }).join("");
  const standby=!activeCount;
  const value=standby?'待机':total?percent+'%':'—';
  const detail=standby?'STANDBY':total?confirmed+' / '+total+' 项已确认':'待登记视频';
  return '<figure class="cp-orbit" aria-label="'+esc((focusName||"进行中项目")+"："+detail)+'">'+
    '<svg viewBox="0 0 240 240" aria-hidden="true"><defs><radialGradient id="cpOrbitBg"><stop stop-color="#23374d"/><stop offset=".65" stop-color="#111e33"/><stop offset="1" stop-color="#080f20"/></radialGradient></defs>'+
    '<circle cx="120" cy="120" r="116" fill="url(#cpOrbitBg)" stroke="#7287a9" stroke-width=".65"/>'+stars+
    '<g fill="none">'+ticks+'<circle cx="120" cy="120" r="102" stroke="#7690b4" opacity=".35" stroke-dasharray="1 4"/>'+arcs+
    (standby?'<circle cx="120" cy="120" r="91" stroke="#41536b" stroke-dasharray="1 5"/><circle cx="120" cy="120" r="70" stroke="#3d526c"/>':'')+'</g><path d="M120 5 l4 6 -4 6 -4 -6Z" fill="#f4d692"/></svg>'+
    '<div class="cp-orbit-center"><small>'+esc(standby?"CREATOR":focusName?"项目确认率":"正式成果")+'</small><strong>'+value+'</strong><span>'+esc(detail)+'</span></div>'+
    '<figcaption>'+esc(standby?"星环待机 · 无进行中项目":focusName?focusName:activeCount+" 个并行项目"+(unregistered?" · "+unregistered+" 待登记":""))+'</figcaption></figure>';
}
function orbitControls(model){
  if(!model.activeCount)return "";
  return '<div class="cp-orbit-controls" aria-label="星轨视图">'+
    (model.focusId?'<button type="button" data-orbit-all>全局星环 ↺</button>':'')+
    (model.groups>1?'<button type="button" data-orbit-page="'+(model.page-1)+'" '+(model.page===0?"disabled":"")+' aria-label="上一组星轨">‹</button><span>星轨 '+(model.page+1)+' / '+model.groups+'</span><button type="button" data-orbit-page="'+(model.page+1)+'" '+(model.page+1===model.groups?"disabled":"")+' aria-label="下一组星轨">›</button>':'')+
    '</div>';
}
function render(){
  const projects=activeDashboardProjects(items),tasks=activeTasks(projects),progress=activeOutcomeProgress(projects);
  if(compact){
    root.innerHTML='<section class="aura-resume"><div class="aura-resume-head"><h2>继续创作</h2><a href="./studio.html">创作工坊 ↗</a></div>'+
      (tasks.length?taskCard(tasks[0])+'<p class="aura-resume-note">'+projects.length+' 个进行中项目 · 进入工坊查看完整星环</p>':'<p class="aura-resume-note">暂无进行中的项目。随时进入工坊开始创作。</p>')+'</section>';
    return;
  }
  const videoCount=projects.reduce((n,p)=>n+p.videoCount,0);
  const model=orbitModel(projects,orbitFocus,orbitPage);orbitFocus=model.focusId;orbitPage=model.page;
  root.innerHTML=
    '<section class="cp-today"><header class="cp-head"><div class="cp-heading"><p class="cp-overline">MISSION CONTROL</p><h2>创作星环</h2></div>'+
    '<div class="cp-head-actions"><button id="cpRefresh" class="cp-refresh" type="button" aria-label="刷新项目" title="刷新项目">↻ <span>刷新</span></button></div></header>'+
    '<div class="cp-orbit-layout"><div class="cp-orbit-column">'+orbitDial(model)+orbitControls(model)+'</div>'+
    '<div class="cp-orbit-mission"><div class="cp-section-top"><div><h3>优先推进</h3></div><span class="cp-total">'+projects.length+' 个进行中</span></div>'+
    '<div class="cp-task-list">'+(tasks.length?tasks.slice(0,1).map(taskCard).join(""):
      '<div class="cp-calm"><span class="cp-calm-icon">◇</span><span><strong>暂无进行中的项目</strong><small>建立新项目，开始下一部作品。</small></span></div>')+'</div></div></div></section>'+
    '<section class="cp-counters" aria-label="进行中项目统计">'+
    [[projects.length,"进行中项目"],[videoCount,"登记视频"],[progress.confirmed,"已确认成果"],[progress.total-progress.confirmed,"待确认成果"]]
      .map(([value,label])=>'<div class="cp-counter"><strong>'+value+'</strong><span>'+label+'</span></div>').join("")+
    '</section>'+
    '<section class="cp-library"><div class="cp-section-top"><div><p class="cp-overline">ACTIVE / PORTFOLIO</p><h3>并行制作项目</h3></div>'+
    '<div class="cp-portfolio-actions"><a class="cp-refresh" href="'+workspace+'?newProject=1">＋ 新建项目</a><a class="cp-refresh" href="'+workspace+'?view=outcomes&amp;registry=1#projectRegistryDetails">项目档案 ↗</a></div></div><div id="cpProjectList" class="cp-projects">'+
    (projects.length?projects.map(projectCard).join(""):'<div class="cp-empty">暂无进行中项目。新建项目，或在项目档案恢复历史项目。</div>')+'</div></section>';
  root.querySelector("#cpRefresh")?.addEventListener("click",()=>{void load();});
  root.querySelectorAll("[data-orbit-focus]").forEach(b=>b.addEventListener("click",()=>{orbitFocus=orbitFocus===b.dataset.orbitFocus?"":b.dataset.orbitFocus;render();root.querySelector(".cp-orbit")?.scrollIntoView({block:"nearest",behavior:"smooth"});}));
  root.querySelector("[data-orbit-all]")?.addEventListener("click",()=>{orbitFocus="";render();});
  root.querySelectorAll("[data-orbit-page]").forEach(b=>b.addEventListener("click",()=>{orbitFocus="";orbitPage=Number(b.dataset.orbitPage);render();}));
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
  if(compact){root.innerHTML='<section class="aura-resume"><div class="aura-resume-head"><h2>继续创作</h2><a href="./studio.html">打开工坊 ↗</a></div><p class="aura-resume-note">登录后显示已核实的进行中项目。</p></section>';return;}
  root.innerHTML=localResume()+'<div class="cp-connect"><p class="cp-overline">CREATOR / SIGN IN</p><h2>连接云端项目</h2>'+
    '<p>通过 GUCC 现有账户登录，读取你的 Creator OS 云端项目。</p>'+
    '<a class="cp-launch" href="./apps/command-center/">前往登录 ↗</a></div>';
}
function errorView(error){
  if(compact){root.innerHTML='<section class="aura-resume"><div class="aura-resume-head"><h2>继续创作</h2><a href="./studio.html">打开工坊 ↗</a></div><p class="aura-resume-note">暂时无法读取云端项目状态。</p><button id="cpRetry" class="cp-refresh" type="button">重试</button></section>';root.querySelector("#cpRetry")?.addEventListener("click",()=>{void load();});return;}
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
