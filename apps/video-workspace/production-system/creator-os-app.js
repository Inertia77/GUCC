(function(){
"use strict";
const Core=window.GuccCreatorCoreRules;
const Caps=window.GuccCreatorCapabilities;
const Fail=window.GuccCreatorFailurePrevention;
const O=window.GuccCreatorOrchestrator;
const Steps=window.GuccCreatorStepHistory;
const Storage=window.GuccCreatorStorage;
const Validation=window.GuccCreatorValidation;
const Outcomes=window.GuccCreatorOutcomes;
const Six=window.GuccCreatorSix;
const $=(id)=>document.getElementById(id);
const esc=(v)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let migration=[];
let officialProjectRecords=new Map();
let storageCorrupt=false;
let store=load();
let linkedProjectId=new URLSearchParams(window.location.search).get("project")||"";
if(linkedProjectId&&store.projects.some(p=>p.projectId===linkedProjectId)){
  store.selectedProjectId=linkedProjectId;
  // A resolved entry link is not an instruction to reselect on every cloud refresh.
  linkedProjectId="";
}
const entryParams=new URLSearchParams(window.location.search);
let activeView=["outcomes","creation","release","knowledge"].includes(entryParams.get("view"))?entryParams.get("view"):"outcomes";
let creationMode=entryParams.get("mode")==="dynamic"?"dynamic":"fixed";
let referenceTab=["core","capabilities","libraries"].includes(entryParams.get("ref"))?entryParams.get("ref"):"core";
let selectedOutcomeVideoKey=entryParams.get("video")||"";
let pendingStudioTask=null;
let pendingOutcomeLink=entryParams.get("project")&&Outcomes.IDS.includes(entryParams.get("outcome"))&&entryParams.get("video")?{project:entryParams.get("project"),video:entryParams.get("video"),key:entryParams.get("outcome")}:null;
let outcomePendingOnly=false;

let toastTimer;
let flowExpanded=false;
let selectedBranch="";
let selectedNodePrompt="";
let editInitialFields=null;
let pendingRenameLink=entryParams.get("editProject")==="1"?entryParams.get("project")||"":"";
const POSITION_KEY="gucc_creator_project_positions_v1";
function positions(){try{return JSON.parse(localStorage.getItem(POSITION_KEY)||"{}")||{};}catch{return {};}}
function positionFor(id){return positions()[id]||{};}
function rememberPosition(){const p=current();if(!p||projectLife(p)!=="active")return;try{const all=positions();const ctx=window.GuccCreatorContext?.read?.();all[p.projectId]={...all[p.projectId],videoId:selectedOutcomeVideoKey||(ctx?.projectId===p.projectId?ctx.videoId:"")||all[p.projectId]?.videoId||"",branch:selectedBranch,view:activeView,mode:creationMode,reference:referenceTab};localStorage.setItem(POSITION_KEY,JSON.stringify(all));}catch{}}
function rememberOutcome(key){const p=current();if(!p)return;rememberPosition();try{const all=positions();all[p.projectId]={...all[p.projectId],outcome:key};localStorage.setItem(POSITION_KEY,JSON.stringify(all));}catch{}}
function switchProject(id,{resume=true}={}){const p=store.projects.find(x=>x.projectId===id&&x.status!=="TEST_FIXTURE");if(!p)return false;if(id===store.selectedProjectId)return true;linkedProjectId="";pendingRenameLink="";rememberPosition();pendingOutcomeLink=null;pendingStudioTask=null;store.selectedProjectId=id;const pos=positionFor(id),videos=projectVideos(p);const v=videos.find(v=>!v.inferred&&v.key===pos.videoId)||videos.find(v=>!v.inferred);selectedOutcomeVideoKey=v?.key||"";selectedBranch=v?.branch||"";flowExpanded=false;outcomePendingOnly=false;if(resume&&projectLife(p)==="active"&&["outcomes","creation","release","knowledge"].includes(pos.view)){activeView=pos.view;creationMode=pos.mode==="dynamic"?"dynamic":"fixed";referenceTab=["core","capabilities","libraries"].includes(pos.reference)?pos.reference:"core";}if(resume&&activeView==="outcomes"&&v&&Outcomes.IDS.includes(pos.outcome))pendingOutcomeLink={project:id,video:v.key,key:pos.outcome};$("artifactPreview").textContent="";save(false);window.GuccCreatorContext?.set({projectId:id,videoId:v?.key||""});const u=new URL(location.href);u.searchParams.set("project",id);if(v)u.searchParams.set("video",v.key);else u.searchParams.delete("video");u.searchParams.set("view",activeView);if(activeView==="creation")u.searchParams.set("mode",creationMode);else u.searchParams.delete("mode");u.searchParams.delete("outcome");window.history.replaceState(window.history.state,"",u.pathname+u.search+u.hash);render();return true;}
function maybeOpenRename(){if(pendingRenameLink&&current()?.projectId===pendingRenameLink){pendingRenameLink="";const u=new URL(location.href);u.searchParams.delete("editProject");window.history.replaceState(window.history.state,"",u.pathname+u.search+u.hash);openProjectEditor();}}

function provisionalProjectName(data){
  const meta=[data.game,data.version].map(x=>String(x||"").trim()).filter(Boolean).join(" ");
  return meta?meta+" · 待 AI 定名":"待 AI 定名的项目";
}

function load(){
  try{
    const raw=JSON.parse(localStorage.getItem(O.STORAGE_KEY)||"null");
    if(raw&&Array.isArray(raw.projects)){
      // TEST_FIXTURE is an internal QA scenario, never a published Creator Project.
      const projects=raw.projects.filter(p=>p&&p.status!=="TEST_FIXTURE").map(p=>Storage?Storage.unpackProject(p):p).map(p=>
        p.status==="DRAFT"&&p.idea&&p.name===p.idea
          ? {...p,name:provisionalProjectName(p)} : p);
      const selected=projects.find(p=>p.projectId===raw.selectedProjectId&&projectLife(p)==="active");
      return {projects,selectedProjectId:selected?.projectId||projects.find(p=>projectLife(p)==="active")?.projectId||""};
    }
  }catch(e){storageCorrupt=true;console.warn("Creator OS store requires recovery",e);}
  return {projects:[],selectedProjectId:""};
}
function save(broadcast=true){
  try{
    if(storageCorrupt)throw Error("原有浏览器记录无法解析，禁止覆盖");
    localStorage.setItem(O.STORAGE_KEY,JSON.stringify({...store,projects:store.projects.map(p=>Storage?Storage.packProject(p):p)}));
    $("localSaveNotice")?.setAttribute("hidden","");
  }catch(error){
    const notice=$("localSaveNotice");
    if(notice){notice.hidden=false;notice.textContent="浏览器保存失败。最新修改仍在当前页面内存中，请立即用「备份」导出，关闭页面前勿丢失这些修改。";}
    window.dispatchEvent(new CustomEvent("gucc:creator-os:storage-error"));
    if(broadcast)window.dispatchEvent(new CustomEvent("gucc:creator-os:saved",{detail:{projectId:store.selectedProjectId,localSaveFailed:true}}));
    return false;
  }
  if(broadcast)window.dispatchEvent(new CustomEvent("gucc:creator-os:saved",{detail:{projectId:store.selectedProjectId}}));
  return true;
}
function current(){return store.projects.find(p=>p.projectId===store.selectedProjectId&&p.status!=="TEST_FIXTURE")||null;}
function notify(msg){if(!$("localSaveNotice")?.hidden)msg+=" · 浏览器未保存，请备份";$("toast").textContent=msg;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,2600);}
async function copy(text){try{await navigator.clipboard.writeText(text);notify("已复制");return true;}catch{notify("复制失败，请手动选择");return false;}}
function listText(arr){return (arr||[]).length?(arr||[]).map(x=>"• "+x).join("\n"):"—";}
function download(name,text,type="application/json"){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},0);}

function currentTaskFor(p){
  if(!p)return {promptId:"—",name:"目前没有进行中的视频项目",executor:"—",reason:"正式项目都已完成、归档或弃置。可新建项目，或在「项目档案」中打开并恢复已有项目。",requiredInput:[],expectedOutput:[],qcLevel:"—",reviewMode:"REVIEW_OPTIONAL",prompt:"",status:"INACTIVE"};
  const life=projectLife(p);
  if(life!=="active"){
    const labels={completed:"项目已完成",archived:"项目已归档",trash:"项目已弃置"};
    return {promptId:"—",name:labels[life],executor:"—",reason:"正式成果与历史仍可查看，也可以在其他工具中继续使用。需要恢复制作队列时，在「项目档案」调整状态。",requiredInput:[],expectedOutput:[],qcLevel:"—",reviewMode:"REVIEW_OPTIONAL",prompt:"",status:"INACTIVE"};
  }
  // Project definition must always precede workflow execution, even if an earlier UI action generated a generic template.
  if(p.status==="DRAFT"||p.status==="IMPORTED_LEGACY"){
    return {promptId:"PROJECT_BUILDER",name:"建立项目事实与制作方向",executor:"Work / Chat",reason:"当前仍是原始想法草稿。先让 AI 研究并输出 VIDEO_CONTRACT，之后才能编排制作任务。",requiredInput:[p.idea||p.name],expectedOutput:["PROJECT_BRIEF.md","VIDEO_CONTRACT.md","VIDEO_CONTRACT JSON"],qcLevel:"Q2",reviewMode:"REVIEW_OPTIONAL",prompt:O.buildCreateProjectPrompt(p),status:"PENDING"};
  }
  if(p.status==="BRIEF_READY"||p.status==="BRIEF_REVIEW"){
    return p.status==="BRIEF_READY"
      ? {promptId:"PROMPT_FLOW_COMPILER",name:"编译项目专属 Prompt Flow",executor:"Chat / Work",reason:"立项结果已导入。请先编排项目专属制作路线。",requiredInput:["PROJECT_BRIEF.md","VIDEO_CONTRACT.md"],expectedOutput:["PROJECT_WORKFLOW.md","PROJECT_PROMPT_FLOW.md","GUCC_FLOW_RESULT JSON"],qcLevel:"Q2",reviewMode:"REVIEW_OPTIONAL",prompt:O.buildFlowCompilerPrompt(p),status:"PENDING"}
      : {promptId:"PROJECT_BRIEF_APPROVAL",name:"确认项目方向",executor:"Human",reason:"请核对项目方向和事实边界。",requiredInput:["PROJECT_BRIEF.md","VIDEO_CONTRACT.md"],expectedOutput:["已批准的立项方向"],qcLevel:"Q3",reviewMode:"APPROVAL_REQUIRED",prompt:O.videoContractMd(p),status:"WAITING"};
  }
  if(!p.promptFlow?.length){
    if(p.status==="BRIEF_REVIEW"){
      return {promptId:"PROJECT_BRIEF_APPROVAL",name:"确认项目方向",executor:"Human",reason:"AI 的立项结果已导入。请只审查 GO/SHORT/HOLD 方向、核心命题和事实边界；其他普通字段由系统处理。",requiredInput:["PROJECT_BRIEF","VIDEO_CONTRACT"],expectedOutput:["已确认的立项方向"],qcLevel:"Q3",reviewMode:"APPROVAL_REQUIRED",prompt:O.videoContractMd(p),status:"WAITING"};
    }
    if(p.status==="BRIEF_READY"){
      return {promptId:"PROMPT_FLOW_COMPILER",name:"编译项目专属 Prompt Flow",executor:"Chat / Work",reason:"已导入立项结果。现在根据成熟 Capability、事实边界与项目目标编排执行顺序。",requiredInput:["PROJECT_BRIEF.md","VIDEO_CONTRACT.md"],expectedOutput:["PROJECT_WORKFLOW.md","PROJECT_PROMPT_FLOW.md","GUCC_FLOW_RESULT JSON"],qualityGate:["Q2：完整 Prompt/Guardrail/依赖"],reviewMode:"REVIEW_OPTIONAL",prompt:O.buildFlowCompilerPrompt(p),status:"PENDING"};
    }
    return {promptId:"PROJECT_BUILDER",name:"建立项目事实与制作方向",executor:"Work / Chat",reason:"输入自然语言想法，让 AI 研究需求、定义项目并返回 VIDEO_CONTRACT。",requiredInput:[p.idea||p.name],expectedOutput:["PROJECT_BRIEF.md","VIDEO_CONTRACT.md"],qualityGate:["Q2：立项与事实边界"],reviewMode:"APPROVAL_REQUIRED",prompt:O.buildCreateProjectPrompt(p),status:"PENDING"};
  }
  const task=O.currentTask(p,{branch:selectedBranch});
  if(task.promptId!=="COMPLETE"&&task.prompt){
    const video=Validation?.tracks(p).find(v=>v.branch===task.branch);
    task.prompt+="\n\n【GUCC 结果交接校验】\n保持上述完整任务方法。回执必须包含 projectId: "+p.projectId+"、promptId: "+task.promptId+(video?"、videoId: "+video.videoId:"")+"。status 必须明确选 DONE、WAITING 或 NEED_INPUT。DONE 只表示 AI 执行回执，不表示文件已经核验或人工已批准。路线变化另交 GUCC_FLOW_DIFF，不能夹带在节点回执中。";
  }
  return task;
}

function render(){
  renderNav();
  renderProjectBar();
  renderActiveProjectTabs();
  renderSystem();
  if(activeView==="outcomes"){renderProjectPortfolio();renderOutcomeBoard();renderProjects();}
  if(activeView==="knowledge"){
    if(referenceTab==="core")renderCore();
    if(referenceTab==="capabilities")renderCapabilities();
  }
  window.dispatchEvent(new CustomEvent("gucc:creator-os:rendered"));
  maybeOpenRename();
}
function renderNav(){
  document.querySelectorAll(".os-nav button[data-view]").forEach(b=>{
    const active=b.dataset.view===activeView;
    b.classList.toggle("active",active);
    if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
  });
  document.querySelectorAll("main.os-main > section.view").forEach(v=>v.classList.toggle("active",v.id==="view-"+activeView));
  document.querySelectorAll("[data-creation-mode]").forEach(b=>{
    const active=b.dataset.creationMode===creationMode;
    b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
  });
  document.querySelectorAll("[data-creation-pane]").forEach(p=>p.classList.toggle("active",p.dataset.creationPane===creationMode));
document.querySelectorAll("[data-reference]").forEach(b=>{
    const active=b.dataset.reference===referenceTab;
    b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
  });
  document.querySelectorAll(".reference-pane").forEach(v=>v.classList.toggle("active",v.id==="view-"+referenceTab));
}
function navigateTo(view,mode){
  if(!["outcomes","creation","release","knowledge"].includes(view))return;
  activeView=view;
  if(["fixed","dynamic"].includes(mode))creationMode=mode;
  rememberPosition();
  const url=new URL(window.location.href);
  url.searchParams.set("view",view);
  if(view==="creation")url.searchParams.set("mode",creationMode);else url.searchParams.delete("mode");
  const destination=url.pathname+url.search+url.hash;
  if(destination!==window.location.pathname+window.location.search+window.location.hash)
    window.history.pushState(window.history.state,"",destination);
  render();
  window.scrollTo({top:0,behavior:"instant"});
}

function projectLife(p){
  if(p?.deletedAt)return "trash";
  if(p?.archivedAt)return "archived";
  if(p?.completedAt)return "completed";
  return "active";
}
function lifeName(p){
  return ({active:"进行中",completed:"已完成",archived:"已归档",trash:"已弃置"})[projectLife(p)];
}
function selectActiveAfterMove(id){
  if(store.selectedProjectId!==id)return;
  store.selectedProjectId=store.projects.find(p=>p.projectId!==id&&projectLife(p)==="active"&&p.status!=="TEST_FIXTURE")?.projectId||"";
  selectedOutcomeVideoKey="";selectedBranch="";
  window.GuccCreatorContext?.set({projectId:store.selectedProjectId,videoId:projectVideos(current()).find(v=>!v.inferred)?.key||""});
}
function renderProjectBar(){
  const sel=$("projectSelect");sel.replaceChildren();
  const visible=store.projects.filter(p=>p.status!=="TEST_FIXTURE"&&
    (projectLife(p)==="active"||p.projectId===store.selectedProjectId));
  if(!visible.length){
    const option=document.createElement("option");
    option.value="";option.textContent="暂无进行中的项目 · 请新建或恢复";
    sel.append(option);sel.disabled=true;sel.value="";
    return;
  }
  sel.disabled=false;
  for(const p of visible){
    const option=document.createElement("option");
    option.value=p.projectId;
    option.textContent=`${projectLife(p)!=="active"?"["+lifeName(p)+"] ":p.status==="DRAFT"?"[待立项] ":""}${p.name}`;
    sel.append(option);
  }
  sel.value=store.selectedProjectId;
}

function renderSystem(){
  const p=current();
  const canEdit=Boolean(p&&p.status!=="TEST_FIXTURE"&&!p.deletedAt);
  $("editProjectTopBtn").disabled=!canEdit;
  $("editProjectBtn").disabled=!canEdit;
  $("projectName").textContent=p?.name||"尚未选择项目";
  const researchLink=$("projectResearchReferences");if(researchLink){researchLink.hidden=!p||p.status==="TEST_FIXTURE";if(p)researchLink.href="../../research-reference/?"+new URLSearchParams({project:p.projectId});}
  $("projectName").closest(".project-summary")?.classList.toggle("is-empty",!p);
  const ideaPreview=$("projectIdeaPreview");
  ideaPreview.hidden=!(p?.status==="DRAFT"&&p.idea);
  ideaPreview.textContent=p?.status==="DRAFT"&&p.idea?"原始想法："+p.idea:"";
  $("projectMeta").innerHTML=p?[
    ["项目编号",p.projectCode||(p.status==="DRAFT"?"草稿 · 等待 AI 定名":p.projectId)],["游戏",p.game||"未设置"],["版本",p.version||"未设置"],
    ["区服",p.server||"未设置"],["AI 自主级别",p.autonomyLevel||"L2"],["路线版本",`R${p.flowRevision||0}`],["项目状态",lifeName(p)]
  ].map(([k,v])=>`<div><b>${esc(k)}</b>${esc(v)}</div>`).join(""):"<p class='subtitle'>当前没有进行中项目。请打开「项目档案」恢复已有项目，或新建项目。</p>";
  $("addVideoBtn").disabled=!p||Boolean(p.deletedAt||p.archivedAt);
  const videos=p&&Validation?Validation.tracks(p):(Array.isArray(p?.videos)?p.videos:[]);
  if(selectedBranch&&!videos.some(v=>v.branch===selectedBranch))selectedBranch="";
  $("clearBranchFilter").hidden=!selectedBranch;
  $("videoBranches").innerHTML=videos.length?videos.map(v=>{
    const nodes=(p.promptFlow||[]).filter(n=>n.branch===v.branch);
    const done=nodes.filter(n=>["DONE","SKIPPED"].includes(n.status)).length;
    const outputs=officialProjectRecords.get(p.projectId);
    const confirmed=outputs?.filter(r=>r.video_id===v.videoId&&r.status==="confirmed").length;
    const outputLabel=outputs?" · 六项成果 "+confirmed+"/6 已确认":" · 六项成果待核对云端";
    const locks=Object.entries(p.videoLocks?.[v.branch]||{}).filter(([,value])=>value?.approvedLocallyAt).map(([key])=>({script:"文案",audio:"音频",final:"成片",publish:"发布包"})[key]||key);
    return `<div class="branch-row"><div><strong>${esc(v.name||v.videoId)}</strong><small>${esc(v.videoId)}</small><span>${done} / ${nodes.length} 个任务已回执${esc(outputLabel)}${locks.length?" · 本地批准："+esc(locks.join("、")):" · 尚无本地批准"}</span></div><progress value="${done}" max="${nodes.length||1}" aria-label="${esc(v.name)}任务进度"></progress><button class="text-action" type="button" data-branch="${esc(v.branch)}">查看分支 ↗</button><button type="button" class="text-action" data-handoff="${esc(v.videoId)}">导出资料交接包 ↗</button></div>`;
  }).join(""):"";
  $("videoBranches").querySelectorAll("[data-branch]").forEach(button=>button.addEventListener("click",()=>{selectedBranch=button.dataset.branch;window.GuccCreatorContext?.set({projectId:p.projectId,videoId:videos.find(v=>v.branch===selectedBranch)?.videoId||""});$("clearBranchFilter").hidden=false;flowExpanded=true;render();document.querySelector("[data-creator-outcomes]")?.scrollIntoView({block:"nearest",behavior:"smooth"});}));
  $("videoBranches").querySelectorAll("[data-handoff]").forEach(button=>button.addEventListener("click",()=>{
    const video=videos.find(v=>v.videoId===button.dataset.handoff);
    download(slugFile(video.videoId)+".handoff.json",JSON.stringify(window.GuccCreatorHandoff.build(p,video),null,2));
    notify("已导出资料交接包；可显式导入固定 Studio 或发布控制台，素材文件需另行选择");
  }));
  const t=currentTaskFor(p);
  $("currentTaskId").textContent=t.promptId||"—";
  $("currentTaskName").textContent=t.name||"—";
  $("currentExecutor").textContent=t.executor||"—";
  $("currentTaskReason").textContent=t.reason||t.purpose||"";
  $("currentInputs").textContent=listText(t.requiredInput);
  $("currentOutputs").textContent=listText(t.expectedOutput||t.saveAs);
  const evidence=t.receiptEvidence;
  $("currentEvidence").textContent=evidence?`AI 回执：${evidence.aiReportedStatus} · 文件：${evidence.fileVerified?"人工已核对":"未核验"} · 质量：${evidence.qualityVerified?"人工已检查":"未核验"} · 批准：${evidence.humanApproved?"已批准":"未批准"}`:"回执、真实文件、质量检查与人工批准分别记录。";
  $("fileEvidenceCheck").checked=false;$("qualityEvidenceCheck").checked=false;
  $("currentQc").textContent=t.qcLevel?`${t.qcLevel} · 待核验`:"未核验";
  $("currentReview").textContent=t.status==="INACTIVE"?"未安排":t.reviewMode==="APPROVAL_REQUIRED"?"需要人工批准":"回执后继续";
  $("currentPrompt").textContent=t.prompt||"";
  $("dynamicCoverAssist").dataset.visible=t.sixOutcomeId==="cover"||/COVER_DESIGN/.test(t.capabilityUsed||"")?"true":"false";
  const canExecute=Boolean(p&&projectLife(p)==="active");
  const hasApprovedBrief=canExecute&&!["DRAFT","IMPORTED_LEGACY"].includes(p.status);
  $("copyBuildFlowPrompt").disabled=!hasApprovedBrief;
  $("buildFlowBtn").disabled=!hasApprovedBrief;
  $("copyUpdateFlowPrompt").disabled=!canExecute||!p?.promptFlow?.length;
  $("copyWorkflowBtn").disabled=!p?.promptFlow?.length;
  $("copyContractBtn").disabled=!p;
  $("copyCurrentPrompt").disabled=!canExecute||!t.prompt;
  const awaiting=canExecute&&(Boolean(p.promptFlow?.length)||t.promptId==="PROJECT_BRIEF_APPROVAL")&&t.status==="WAITING"&&t.promptId!=="COMPLETE";
  $("markDoneBtn").disabled=!awaiting||Boolean(t.receiptEvidence?.blocked);
  $("markDoneBtn").textContent=t.promptId==="PROJECT_BRIEF_APPROVAL"?"批准立项方向":
    t.capabilityUsed==="OFFICIAL_SOURCE_RESEARCH"&&t.executor==="System"?"确认官方节目已发布":"已审核 · 确认通过";
  $("skipTaskBtn").disabled=!canExecute||!p?.promptFlow?.length||t.status!=="CONDITIONAL";
  $("applyResultBtn").disabled=!canExecute||t.promptId==="COMPLETE";
  const rewind=Steps.describe(p);
  $("rewindTaskBtn").disabled=!rewind.allowed;
  $("rewindTaskBtn").title=rewind.allowed?rewind.label:rewind.reason;
  $("flowRevision").textContent=`REV ${p?.flowRevision||0}`;
  const taskPanel=$("currentTaskName").closest(".current-task-panel"),inactive=t.status==="INACTIVE";
  taskPanel?.classList.toggle("is-empty",inactive);
  for(const e of taskPanel?.querySelectorAll?.('.task-runtime,.evidence-line,.prompt-actions,.task-details,.task-advanced,.mission-line,.task-eyebrow')||[])e.hidden=inactive;
  renderFlow(p);
  $("productionMap").innerHTML=Core.HUMAN_PRODUCTION_MAP.map(s=>`<div class="map-step"><b>${s.id}</b><strong>${esc(s.name)}</strong><small>${esc(s.meaning)}</small></div>`).join("");
}
function renderFlow(p){
  const box=$("flowList");box.replaceChildren();
  const nodes=!p||["DRAFT","IMPORTED_LEGACY","BRIEF_READY","BRIEF_REVIEW"].includes(p.status)?[]:(p.promptFlow||[]);
  const total=nodes.length;
  const done=nodes.filter(n=>["DONE","SKIPPED"].includes(n.status)).length;
  $("flowNodeCount").textContent=total?`— ${done} / ${total}`:"";
  const toggle=$("toggleFlowBtn");
  toggle.disabled=total<7;
  toggle.setAttribute("aria-expanded",String(flowExpanded));
  toggle.innerHTML=flowExpanded?'收起路线 <span aria-hidden="true">⌃</span>':'查看完整路线 <span aria-hidden="true">⌄</span>';
  if(!total){
    const empty=document.createElement("p");empty.className="flow-empty";
    empty.textContent=!p?"当前没有进行中项目。可在项目档案恢复已有项目，或新建项目。":projectLife(p)!=="active"?"此项目目前未处于进行中，制作任务暂停。":["DRAFT","IMPORTED_LEGACY"].includes(p.status)?"目前还是项目想法草稿。请先复制 Project Builder Prompt，完成 AI 立项后再生成制作路线。":"尚未导入项目专属执行流。请先让 AI 编排，再导入 GUCC_FLOW_RESULT。";
    box.append(empty);return;
  }
  const currentTask=currentTaskFor(p);
  const activeIndex=Math.max(0,nodes.findIndex(n=>n.promptId===currentTask.promptId));
  const start=Math.max(0,activeIndex-1);
  const branchNodes=selectedBranch?nodes.filter(n=>n.branch===selectedBranch||n.branch==="SHARED"):nodes;
  const visible=flowExpanded?branchNodes:nodes.slice(start,Math.min(nodes.length,start+6));
  const statusName={DONE:"已回执",SKIPPED:"已跳过",PENDING:"待执行",CONDITIONAL:"条件任务",WAITING:"待检查",NEED_INPUT:"需要输入"};
  for(const n of visible){
    const row=document.createElement("div");
    row.className="flow-node"+(n.promptId===currentTask.promptId?" current":"");
    row.tabIndex=0;row.setAttribute("role","button");
    row.setAttribute("aria-label",`查看 ${n.promptId} ${n.name} 的完整 Prompt`);
    row.dataset.id=n.promptId;
    row.innerHTML=`<span class="id">${esc(n.promptId)}</span><div><strong>${esc(n.name)}</strong><br><small>${esc(n.capabilityUsed)}</small></div><span class="executor">${esc(n.executor)}</span><span class="status ${esc(n.status)}">${esc(statusName[n.status]||n.status)}</span><span class="branch">${esc(n.branch||"")}</span>`;
    const open=()=>{
      selectedNodePrompt=n.prompt||O.capabilityPrompt(p,n);
      $("nodePreviewTitle").textContent=n.name;
      $("nodePreviewMeta").textContent=`${n.promptId} · ${n.executor} · ${n.qcLevel||"Q1"} · ${n.reviewMode||"REVIEW_OPTIONAL"}`;
      $("nodePreview").textContent=selectedNodePrompt;
      $("nodeDialog").showModal();
    };
    row.addEventListener("click",open);
    row.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
    box.append(row);
  }
  if(!flowExpanded&&start+visible.length<total){
    const more=document.createElement("p");more.className="flow-empty";
    more.textContent=`另有 ${total-start-visible.length} 个后续节点；任务完成后自动展示接下来的内容。`;
    box.append(more);
  }
}


/* Portfolio uses formal cloud records; workflow node progress is intentionally excluded. */
let portfolioFetching=false,portfolioLoaded=false,portfolioError="",portfolioEpoch=0;
const portfolioVideos=new Map();
function portfolioTargets(){
  return store.projects.filter(p=>p.status!=="TEST_FIXTURE"&&(projectLife(p)==="active"||p.projectId===store.selectedProjectId));
}
function projectVideos(p){
  const videos=Outcomes.videos(p);
  for(const row of portfolioVideos.get(p?.projectId)||[]){
    const found=videos.find(v=>v.key===row.video_id||v.branch===row.legacy_branch);
    if(found){const explicit=(p?.videos||[]).find(v=>v.videoId===row.video_id);const renamed=(p?.history||[]).some(h=>h.action==="VIDEO_TITLE_EDITED"&&h.videoId===row.video_id&&h.name===explicit?.name);found.key=row.video_id;found.inferred=false;found.name=(renamed?explicit?.name:row.title)||found.name;}
    else videos.push({key:row.video_id,branch:row.legacy_branch||row.video_id,name:row.title||row.video_id});
  }
  return videos;
}
async function portfolioRows(request,table,id,order){
  const all=[];
  for(let offset=0;;offset+=200){
    const page=await request(table+"?select=*&project_id=eq."+encodeURIComponent(id)+"&order="+order+"&limit=200&offset="+offset);
    if(!Array.isArray(page))throw Error("正式资料返回格式不正确");
    all.push(...page);
    if(page.length<200)return all;
  }
}
async function loadPortfolioOutcomes(){
  if(portfolioFetching||portfolioLoaded)return;
  const request=window.GuccCreatorWorkspace?.request;
  if(!request)return;
  portfolioFetching=true;portfolioError="";
  const run=portfolioEpoch;
  try{
    // Active work and the explicitly selected historical project are loaded first.
    // Bounded batches avoid firing 2*N database queries at once as the archive grows.
    const pending=portfolioTargets().filter(p=>!portfolioVideos.has(p.projectId)||!officialProjectRecords.has(p.projectId));
    for(let i=0;i<pending.length;i+=3){
      await Promise.all(pending.slice(i,i+3).map(async p=>{
        const [rows,videos]=await Promise.all([
          portfolioRows(request,"creator_deliverable_records",p.projectId,"video_id.asc,deliverable_key.asc"),
          portfolioRows(request,"creator_video_workspaces",p.projectId,"video_id.asc")
        ]);
        if(run!==portfolioEpoch)return;
        const recent=officialProjectRecords.get(p.projectId)||[];
        officialProjectRecords.set(p.projectId,rows.map(row=>{
          const newer=recent.find(r=>r.video_id===row.video_id&&r.deliverable_key===row.deliverable_key&&r.revision>row.revision);
          return newer||row;
        }));
        outcomeErrors.delete(p.projectId);
        portfolioVideos.set(p.projectId,videos);
      }));
      if(run!==portfolioEpoch)return;
    }
    portfolioLoaded=portfolioTargets().every(p=>portfolioVideos.has(p.projectId)&&officialProjectRecords.has(p.projectId));
  }catch(error){if(run===portfolioEpoch)portfolioError=String(error?.message||"读取失败");}
  finally{
    portfolioFetching=false;
    if(activeView==="outcomes"){renderProjectPortfolio();renderOutcomeBoard();}
  }
}
function renderProjectPortfolio(){
  const box=$("projectPortfolio");if(!box)return;
  if(portfolioLoaded&&portfolioTargets().some(p=>!portfolioVideos.has(p.projectId)||!officialProjectRecords.has(p.projectId)))portfolioLoaded=false;
  const projects=portfolioTargets().filter(p=>projectLife(p)==="active"&&p.projectId!==store.selectedProjectId);
  $("portfolioStatus").textContent=portfolioError?"云端读取失败 · 请刷新成果":portfolioLoaded?"正式成果已核对":"正式成果读取中";
  if(!projects.length){
    box.innerHTML='<div class="portfolio-empty">暂无其他进行中的项目。当前项目的成果显示在上方；已完成与归档项目可在「项目档案」中查看。</div>';if(!portfolioLoaded&&!portfolioFetching&&!portfolioError)void loadPortfolioOutcomes();return;
  }
  box.innerHTML=projects.map(p=>{
    const videos=projectVideos(p),rows=officialProjectRecords.get(p.projectId);
    const formal=videos.filter(v=>!v.inferred),legacyCount=videos.length-formal.length;
    const verified=Array.isArray(rows)&&formal.length>0;
    const complete=verified?formal.reduce((sum,v)=>sum+Outcomes.summary(rows,v).done,0):0;
    const total=formal.length*6;
    const percent=verified&&total?Math.round(complete/total*100):0;
    const videoMeta=formal.length?formal.length+" 条正式视频":"待登记正式视频";
    const meta=[p.game||"游戏待设",p.version||"版本待设",videoMeta,legacyCount?legacyCount+" 个旧分支待登记":""].filter(Boolean).join(" · ");
    return '<button type="button" class="portfolio-card '+(p.projectId===store.selectedProjectId?'active':'')+'" data-portfolio-project="'+esc(p.projectId)+'">'+
      '<span class="portfolio-top"><span class="portfolio-code">'+esc(p.projectCode||p.projectId)+'</span><span class="portfolio-life">'+esc(lifeName(p))+'</span></span>'+
      '<strong>'+esc(p.name)+'</strong><span class="portfolio-metadata">'+esc(meta)+'</span>'+
      '<span class="portfolio-progress"><span>'+esc(verified?"六项成果验收":"正式进度")+'</span><span>'+esc(verified?complete+" / "+total:"待核对")+'</span></span>'+
       '<span class="portfolio-meter" aria-hidden="true"><span style="width:'+percent+'%"></span></span>'+
      '<span class="portfolio-videos">'+videos.map(v=>{
        if(v.inferred)return '<span class="portfolio-video"><span>'+esc(v.name)+'</span><span>待登记</span></span>'+
          '<span class="portfolio-next">需建立正式视频身份后才统计成果</span>';
        const summary=Outcomes.summary(rows,v);
        const next=Outcomes.nextAction(summary);
        const label=next?Six.ITEMS.find(item=>item.id===next.id)?.name:"六项已确认";
        return '<span class="portfolio-video"><span>'+esc(v.name)+'</span><span>'+esc(verified?summary.done+" / 6":"待核对")+'</span></span>'+
          '<span class="portfolio-next">'+esc(verified?(next?"下一项 · ":"")+label:"等待正式成果核对")+'</span>';
      }).join("")+'</span></button>';
  }).join("");
  box.querySelectorAll("[data-portfolio-project]").forEach(b=>b.addEventListener("click",()=>{
    if(store.selectedProjectId===b.dataset.portfolioProject)return;
    switchProject(b.dataset.portfolioProject);
  }));
  if(!portfolioLoaded&&!portfolioFetching&&!portfolioError)void loadPortfolioOutcomes();
}

/* OUTCOME BOARD: view and edit the SAME canonical deliverables used by all GUCC tools. */
// Each project owns its own request and error. A late response cannot update a newer context.
function outcomeVideo(p){
  const videos=projectVideos(p);
  if(!videos.length)return null;
  const ctx=window.GuccCreatorContext?.read?.();
  return (pendingOutcomeLink?.project===p?.projectId?videos.find(v=>!v.inferred&&v.key===pendingOutcomeLink.video):null)||
    videos.find(v=>v.key===selectedOutcomeVideoKey)||
    videos.find(v=>v.key===ctx?.videoId&&p?.projectId===ctx?.projectId)||
    videos.find(v=>v.key===positionFor(p?.projectId).videoId)||
    videos.find(v=>v.branch===selectedBranch||v.key===selectedBranch)||videos[0];
}
const outcomeRequests=new Map();
const outcomeErrors=new Map();
async function loadCanonicalOutcomes(p){
  if(!p||officialProjectRecords.has(p.projectId))return;
  const request=window.GuccCreatorWorkspace?.request;
  if(!request)return;
  const id=p.projectId,run=portfolioEpoch;
  if(outcomeRequests.get(id)?.epoch===run)return;
  const token={epoch:run};
  outcomeRequests.set(id,token);
  outcomeErrors.delete(id);
  try{
    // Pagination is essential when one project contains several videos and revisions.
    const result=await portfolioRows(request,"creator_deliverable_records",id,"video_id.asc,deliverable_key.asc");
    if(run===portfolioEpoch&&outcomeRequests.get(id)===token&&!officialProjectRecords.has(id)){
      officialProjectRecords.set(id,result);
      outcomeErrors.delete(id);
    }
  }catch(error){
    if(run===portfolioEpoch&&outcomeRequests.get(id)===token&&!officialProjectRecords.has(id))
      outcomeErrors.set(id,String(error?.message||"云端读取失败"));
  }finally{
    if(outcomeRequests.get(id)===token)outcomeRequests.delete(id);
    if(activeView==="outcomes"&&current()?.projectId===id)renderOutcomeBoard();
  }
}
function renderNextOutcome(p,video,summary,error){
  const host=$("outcomeNextAction");
  if(!host)return;
  let title="等待项目",description="选择一个项目与视频，开始跟踪正式成果。",kind="idle",action="";
  if(p&&(p.archivedAt||p.deletedAt)){
    title=p.deletedAt?"项目已弃置":"项目已归档";
    description="目前只展示历史成果，不在归档项目上直接启动新的制作操作。如需继续制作，可在项目档案中恢复项目。";
    kind="readonly";
    action='<button type="button" class="button secondary" data-next-project-registry>打开项目档案</button>';
  }else if(p&&!video){
    title="先登记这期视频";
    description="项目是内容集合，每期视频分别保存六项成果，避免同一项目的多个视频互相覆盖。";
    kind="start";action='<button type="button" class="button primary" data-next-register>登记视频</button>';
  }else if(video?.inferred){
    title="先登记正式视频";
    description="这是从旧制作分支推导的名称，尚未取得正式视频身份。请先登记视频，再核对六项正式成果。";
    kind="start";action='<button type="button" class="button primary" data-next-register>登记正式视频</button>';
  }else if(video&&!summary?.loaded){
    title=error?"成果读取未完成":"正在核对正式成果";
    description=error?"云端数据未核实，暂不提供可能误导你的进度建议。":"读取该视频的正式成果记录，完成后才推荐下一步。";
    kind=error?"warning":"loading";
  }else if(summary?.done===6){
    title="六项成果已确认";
    description="这期视频的六项正式成果均已确认。可以检查六平台发布单和真实发布数据；此处不会自动投稿。";
    kind="done";action='<button type="button" class="button primary" data-next-view="release">前往发布与复盘 ↗</button>';
  }else if(summary?.loaded){
    const next=Outcomes.nextAction(summary);
    const item=Six.ITEMS.find(x=>x.id===next?.id);
    title=item?.name||"继续当前视频";
    const state=Outcomes.LABELS[next?.status]||"未开始";
    const instructions={review:"正式成果已提交，优先检查证据并完成必要的人工审核。",blocked:"该成果存在待处理问题，先核对阻断原因与所需资料。",in_progress:"该成果正在制作，先核对当前记录与剩余工作。",not_started:"该成果尚未开始，可打开创作工作台制作对应内容。"};
    description=state+" · "+(instructions[next?.status]||"请查看正式成果记录中的具体情况。")+" 状态不会因打开页面或执行 Prompt 而自动变更。";
    kind=["blocked","review"].includes(next?.status)?"warning":"pending";
    action='<button type="button" class="button primary" data-next-outcome="'+esc(next.id)+'">查看并管理成果 ↗</button><button type="button" class="button secondary" data-next-produce="'+esc(next.id)+'">直接制作 ↗</button>';
  }
  host.dataset.state=kind;
  host.innerHTML='<div class="creator-next-icon" aria-hidden="true">'+(kind==="done"?"✓":kind==="warning"?"!":"↗")+'</div>'+
    '<div class="creator-next-copy"><span class="micro">NEXT / CURRENT VIDEO</span><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p></div>'+
    (action?'<div class="creator-next-actions">'+action+'</div>':"");
}
function renderActiveProjectTabs(){const host=$("activeProjectTabs");if(!host)return;const projects=store.projects.filter(p=>projectLife(p)==="active"&&p.status!=="TEST_FIXTURE");host.hidden=projects.length<2;host.innerHTML=projects.map(p=>{const videos=projectVideos(p).filter(v=>!v.inferred),rows=officialProjectRecords.get(p.projectId);const done=Array.isArray(rows)?videos.reduce((n,v)=>n+Outcomes.summary(rows,v).done,0):null;return '<button type="button" data-active-project="'+esc(p.projectId)+'" aria-pressed="'+(p.projectId===store.selectedProjectId)+'"><strong>'+esc(p.name)+'</strong><small>'+esc(p.game||"创作项目")+' · '+(done===null?"待核对":videos.length?done+"/"+videos.length*6:"待登记")+'</small></button>';}).join("");host.querySelectorAll("[data-active-project]").forEach(b=>b.addEventListener("click",()=>switchProject(b.dataset.activeProject)));}
function renderOutcomeBoard(){
  const selectedProject=current();
  $("outcomePendingToggle").disabled=true;
  $("outcomeRenameProject").disabled=!selectedProject||Boolean(selectedProject.deletedAt);
  $("outcomeRenameVideo").disabled=true;
  renderActiveProjectTabs();
  $("outcomeFoldersBtn").disabled=!selectedProject||selectedProject.status==="TEST_FIXTURE"||Boolean(selectedProject.deletedAt);
  const name=$("outcomeProjectName");
  const list=store.projects.filter(p=>p.status!=="TEST_FIXTURE"&&(projectLife(p)==="active"||p.projectId===store.selectedProjectId));
  if(!list.length){
    name.textContent="暂无项目，请先新建";
    $("outcomeProjectMeta").textContent="项目可以在 GUCC 共享项目选择器中建立。";
    $("outcomeVideoTabs").replaceChildren();
    $("outcomeCards").innerHTML='<p class="outcomes-empty">尚无创作项目。可以新建项目并登记视频，再独立管理六项正式成果。</p>';
    renderNextOutcome(null,null,null,"");
    $("outcomeStatusBreakdown").textContent="尚无项目记录";
    $("outcomeProgressText").textContent="尚无项目";
    $("outcomeProgressFill").style.width="0%";
    $("outcomeProgressMeter").setAttribute("aria-valuenow","0");
    $("outcomeAddVideo").disabled=true;$("outcomeVideoStyleBtn").disabled=true;
    return;
  }
  const p=current();
  if(!p){name.textContent="请先选择项目";$("outcomeProjectMeta").textContent="请选择正式项目";$("outcomeCards").innerHTML='<p class="outcomes-empty">请先选择项目。</p>';$("outcomeStatusBreakdown").textContent="尚未选择项目";renderNextOutcome(null,null,null,"");return;}
  name.textContent=p.name;
  $("outcomeProjectMeta").textContent=[p.game||"未设置游戏",p.version||"未设置版本",lifeName(p)].join(" · ");
  const videos=projectVideos(p),video=outcomeVideo(p);
  selectedOutcomeVideoKey=video?.key||"";
  $("outcomeVideoTabs").innerHTML=videos.map(v=>
    '<button type="button" data-outcome-video="'+esc(v.key)+'" class="'+(v.key===selectedOutcomeVideoKey?"active":"")+'">'+esc(v.name)+'</button>'
  ).join("");
  $("outcomeVideoTabs").querySelectorAll("button").forEach(button=>button.addEventListener("click",()=>{
    pendingOutcomeLink=null;
    selectedOutcomeVideoKey=button.dataset.outcomeVideo;
    const v=projectVideos(current()).find(x=>x.key===selectedOutcomeVideoKey);
    selectedBranch=v?.branch||"";
    window.GuccCreatorContext?.set({projectId:p.projectId,videoId:v?.inferred?"":v?.key||""});
    rememberPosition();renderOutcomeBoard();
  }));
  $("outcomeRenameVideo").disabled=!video||Boolean(video.inferred||p.deletedAt||p.archivedAt)||!(p.videos||[]).some(v=>v.videoId===video.key);
  $("outcomeAddVideo").disabled=Boolean(p.deletedAt||p.archivedAt);
  $("outcomeVideoStyleBtn").disabled=!video||Boolean(p.deletedAt||p.archivedAt);
  if(!video){
    renderNextOutcome(p,null,null,"");
    $("outcomeStatusBreakdown").textContent="尚无视频成果记录";
    $("outcomeProgressText").textContent="待登记视频";
    $("outcomeCards").innerHTML='<p class="outcomes-empty">该项目尚未登记视频。使用「＋ 登记视频」建立正式视频身份，六项成果将分别记录到该视频。</p>';
    $("outcomeProgressFill").style.width="0%";
    $("outcomeProgressMeter").setAttribute("aria-valuenow","0");
    return;
  }
  if(video.inferred){
    renderNextOutcome(p,video,null,"");
    $("outcomePendingToggle").disabled=true;
    $("outcomeProgressText").textContent="待登记视频";
    $("outcomeProgressHint").textContent="旧制作分支尚无正式视频身份，不能按未开始或已确认的正式成果计算。";
    $("outcomeStatusBreakdown").textContent="先登记正式视频，再核对成果";
    $("outcomeProgressFill").style.width="0%";
    $("outcomeProgressMeter").setAttribute("aria-valuenow","0");
    $("outcomeCards").innerHTML='<p class="outcomes-empty">当前选择的是旧版视频分支。请先使用「登记正式视频」建立视频身份，避免将旧分支误记为独立正式成果。</p>';
    return;
  }
  const error=outcomeErrors.get(p.projectId)||"";
  if(!officialProjectRecords.has(p.projectId)&&!outcomeRequests.has(p.projectId)&&!error)
    void loadCanonicalOutcomes(p);
  const remote=officialProjectRecords.get(p.projectId);
  const total=Outcomes.summary(remote,video);
  renderNextOutcome(p,video,total,error);
  const pendingButton=$("outcomePendingToggle");
  pendingButton.disabled=!total.loaded;
  pendingButton.setAttribute("aria-pressed",String(outcomePendingOnly));
  pendingButton.textContent=outcomePendingOnly?"显示全部成果":"只看未完成";
  $("outcomeProgressText").innerHTML=total.loaded?total.done+' / 6 <small>已确认</small>':
    (error?"读取失败":"云端核对中");
  $("outcomeProgressHint").textContent=error
    ?"无法核对正式成果："+error+"。连接恢复前不显示推测的完成状态."
    :"完成数量只取正式成果表的已确认状态；动态 Prompt 执行结果不会直接改变它。";
  const breakdown=$("outcomeStatusBreakdown");
  if(total.loaded){
    const order=["confirmed","review","blocked","in_progress","not_started"];
    breakdown.innerHTML=order.map(status=>{
      const n=total.items.filter(item=>item.status===status).length;
      return n?'<span class="outcome-stat" data-state="'+status+'"><b>'+n+'</b>'+esc(Outcomes.LABELS[status])+'</span>':"";
    }).join("");
  }else breakdown.textContent="正式状态核对中";
  $("outcomeProgressFill").style.width=total.percent+"%";
  $("outcomeProgressMeter").setAttribute("aria-valuenow",String(total.percent));
  const writable=!p.deletedAt&&!p.archivedAt&&Boolean(window.GuccCreatorContextUI);
  const filteredItems=outcomePendingOnly&&total.loaded?Six.ITEMS.filter(item=>Outcomes.record(remote,video,item.id)?.status!=="confirmed"):Six.ITEMS;
  $("outcomeCards").innerHTML=(!filteredItems.length&&total.loaded?
    '<div class="outcomes-empty outcome-all-clear"><strong>全部成果已确认</strong><p>当前视频没有待处理项。可以显示全部成果查看资料，或前往发布与复盘。</p><button type="button" class="button secondary" data-show-all-outcomes>显示全部成果</button></div>':
    filteredItems.map(item=>{
    const rec=Outcomes.record(remote,video,item.id);
    const status=total.loaded?rec?.status||"not_started":"";
    const label=total.loaded?Outcomes.LABELS[status]||"待核对":error?"暂不可读":"正在读取";
    const file=Outcomes.evidenceLabel(rec);
    const note=rec?.review_note||"";
    return '<article class="outcome-card" data-deliverable-key="'+esc(item.id)+'" data-status="'+esc(status||"loading")+'">'+
      '<div class="outcome-card-head"><span class="outcome-card-id">OUTCOME / '+esc(item.no)+'</span>'+
      '<span class="outcome-status" data-status="'+esc(status||"loading")+'">'+esc(label)+'</span></div>'+
      '<h3>'+esc(item.name)+'</h3><p>'+esc(item.output)+'</p>'+
      (file?'<p class="outcome-card-ref">已登记：'+esc(file)+'</p>':"")+
      (note?'<p class="outcome-card-ref">'+esc(note)+'</p>':"")+
      '<div class="outcome-card-foot"><span class="outcome-card-source">'+
      esc(total.loaded?(rec?(rec.status==="confirmed"?Outcomes.confirmationLabel(rec)+" · ":"")+"正式记录 · R"+rec.revision:"尚未提交正式记录"):"云端资料尚未核验")+
      '</span><button class="button secondary" type="button" data-outcome-edit="'+esc(item.id)+'" '+
      (!writable||!total.loaded?"disabled":"")+'>查看 / 管理 ↗</button>'+
      (writable&&total.loaded&&status!=="confirmed"?'<button type="button" class="button secondary" data-produce-outcome="'+esc(item.id)+'">制作 Prompt ↗</button>':"")+'</div></article>';
  }).join(""));
  $("outcomeCards").querySelector("[data-show-all-outcomes]")?.addEventListener("click",()=>{outcomePendingOnly=false;renderOutcomeBoard();});
  $("outcomeCards").querySelectorAll("[data-outcome-edit]").forEach(button=>
    button.addEventListener("click",()=>void openCanonicalOutcomeEditor(button.dataset.outcomeEdit)));
  $("outcomeCards").querySelectorAll("[data-produce-outcome]").forEach(button=>button.addEventListener("click",()=>void produceOutcome(button.dataset.produceOutcome)));
  if(total.loaded&&pendingOutcomeLink?.project===p.projectId&&pendingOutcomeLink.video===video.key){
    const target=Array.from($("outcomeCards").querySelectorAll("[data-deliverable-key]")).find(card=>card.dataset.deliverableKey===pendingOutcomeLink.key);
    pendingOutcomeLink=null;
    if(target){target.classList.add("outcome-deep-target");requestAnimationFrame(()=>{if(target.isConnected)target.scrollIntoView({block:"nearest",behavior:"auto"});});}
  }
}
// Select the existing fixed Prompt for the exact canonical video and outcome.
async function produceOutcome(key){
  const p=current(),v=outcomeVideo(p),ui=window.GuccCreatorContextUI;
  if(!p||!v||v.inferred||p.archivedAt||p.deletedAt||!Outcomes.IDS.includes(key)||!ui||!officialProjectRecords.has(p.projectId))return;
  const expected={projectId:p.projectId,videoId:v.key};
  try{
    let active=window.GuccCreatorWorkspace?.context?.();
    if(active?.projectId!==expected.projectId||active?.videoId!==expected.videoId)await ui.reload(expected);
    active=window.GuccCreatorWorkspace?.context?.();
    if(active?.projectId!==expected.projectId||active?.videoId!==expected.videoId||current()?.projectId!==expected.projectId||outcomeVideo(current())?.key!==expected.videoId){
      notify("请确认正式视频身份，再打开制作 Prompt");return;
    }
    rememberOutcome(key);pendingStudioTask={...expected,key};
    navigateTo("creation","fixed");syncEmbeddedContext();
  }catch(e){notify("打开制作 Prompt 失败："+(e.message||e));}
}
async function openCanonicalOutcomeEditor(id){
  const p=current(),v=outcomeVideo(p),ui=window.GuccCreatorContextUI;
  if(!p||!v||!ui||!officialProjectRecords.has(p.projectId))return;
  if(v.inferred){
    notify("这是旧视频分支，请先登记为正式视频身份");
    ui.openSwitcher();return;
  }
  try{
    const ctx=window.GuccCreatorWorkspace?.context?.();
    if(ctx?.projectId!==p.projectId||ctx?.videoId!==v.key){
      await ui.reload({projectId:p.projectId,videoId:v.key});
    }
    const ready=window.GuccCreatorWorkspace?.context?.();
    if(ready?.projectId!==p.projectId||ready?.videoId!==v.key){
      notify("请先在共享项目选择器中确认正式视频身份");ui.openSwitcher();return;
    }
    rememberOutcome(id);ui.openOutcome(id);
  }catch(error){notify("无法打开成果档案："+(error?.message||"请检查连接"));}
}

function renderCore(){
  $("autonomyGrid").innerHTML=Object.entries(Core.AUTONOMY_LEVELS).map(([k,v])=>`<article class="panel"><span class="micro">${k}</span><h3>${esc(v.label)}</h3><p class="subtitle">${esc(v.summary)}</p></article>`).join("");
  $("coreRuleGrid").innerHTML=Object.values(Core.CORE_RULES).map(s=>`<article class="panel rule-card"><h3>${esc(s.title)}</h3><h4 class="hard">长期硬规则</h4><ul>${s.hard.map(x=>`<li>${esc(x)}</li>`).join("")}</ul><h4 class="best">可调整建议</h4><ul>${s.best.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></article>`).join("");
  $("hardStopList").innerHTML=Core.HARD_STOP_RULES.map(x=>`<div class="failure-item"><code>${esc(x.id)}</code> · <strong>${esc(x.action)}</strong> · ${esc(x.when)}<br><span class="subtitle">${esc(x.reason)}</span></div>`).join("");
  $("failureList").innerHTML=Object.entries(Fail.LIBRARY).map(([cat,items])=>`<div class="failure-block"><h4>${esc(cat)}</h4>${items.map(x=>`<div class="failure-item"><code>${esc(x.id)}</code> <span class="status ${x.level==="HARD_CONSTRAINT"?"WAITING":"PENDING"}">${esc(x.level)}</span><br>${esc(x.rule)}</div>`).join("")}</div>`).join("");
}
function renderCapabilities(){
  const domain=$("capDomain"),currentValue=domain.value;
  if(!domain.options.length){domain.add(new Option("全部 Domain",""));for(const d of Caps.DOMAINS)domain.add(new Option(d,d));}
  if(currentValue)domain.value=currentValue;
  const q=$("capSearch").value.trim().toLowerCase(),d=domain.value;
  const list=Caps.list(d).filter(c=>!q||[c.id,c.name,c.domain,c.purpose,...c.legacyPromptIds].join(" ").toLowerCase().includes(q));
  const bullets=(items,fallback="无额外要求")=>{
    const rows=Array.isArray(items)?items:items?[items]:[];
    return rows.length?rows.map(x=>'<li>'+esc(x)+'</li>').join(""):'<li>'+esc(fallback)+'</li>';
  };
  const group=(label,values,none)=>'<h4>'+label+'</h4><ul>'+bullets(values,none)+'</ul>';
  $("capabilityGrid").innerHTML=list.map(c=>'<details class="cap-card"><summary>'+
    '<span class="cap-id">'+esc(c.id)+'</span><strong>'+esc(c.name)+'</strong>'+
    '<span>'+esc(c.defaultExecutor)+'</span><span class="qc">'+esc(c.qcLevel)+'</span></summary>'+
    '<div class="cap-body">'+
      '<section><h4>PURPOSE</h4><p>'+esc(c.purpose)+'</p>'+
        group("WHEN TO USE",c.whenToUse,"按项目判断")+
        group("WHEN NOT TO USE",c.whenNotToUse,"无固定禁止")+
        group("PROJECT INJECTION",c.projectInjection,"无额外项目参数")+'</section>'+
      '<section>'+group("CORE METHOD",c.coreMethod)+
        group("MANDATORY GUARDRAILS",c.mandatoryGuardrails,"以统一总规范的硬规则为准")+
        group("QUALITY GATE",c.qualityGate)+'</section>'+
      '<section>'+group("REQUIRED INPUT",c.requiredInput,"按任务确定")+
        group("OPTIONAL INPUT",c.optionalInput,"无")+
        group("OUTPUT",c.outputSchema)+'</section>'+
      '<section>'+group("HARD STOP",c.hardStopCondition,"无该能力专属阻断条件")+
        group("SKIP CONDITION",c.skipCondition,"按当前任务判断")+
        group("FAILURE PREVENTION IDS",c.failureRefs,"无额外引用")+'</section>'+
      '<section>'+group("BEST PRACTICES",c.bestPractices,"按当前任务判断")+
        group("KNOWN FAILURE MODES",c.knownFailureModes,"无额外已知失败模式")+'</section>'+
      '<section><h4>EXECUTION</h4><p>Default: <strong>'+esc(c.defaultExecutor)+'</strong><br>Alternative: '+esc(c.alternativeExecutor.join(" / ")||"—")+
        '<br>Review: '+esc(c.reviewMode)+'</p><h4>CHAT FALLBACK</h4><p>'+esc(c.chatFallback||"同一 Chat 按成熟方法执行；无法访问真实输入时不冒充完成。")+
        '</p><h4>LEGACY</h4><p>'+esc(c.legacyPromptIds.join(", ")||"—")+'</p></section>'+
    '</div></details>').join("");
}
function renderProjects(){
  const selected=current();
  const q=($("projectSearch")?.value||"").trim().toLowerCase();
  const filter=$("projectArchiveFilter")?.value||"active";
  const counts={active:0,completed:0,archived:0,trash:0};
  store.projects.filter(p=>p.status!=="TEST_FIXTURE").forEach(p=>counts[projectLife(p)]++);
  const matching=store.projects.filter(p=>p.status!=="TEST_FIXTURE"
    &&(!q||[p.name,p.game,p.version,p.projectId,p.projectCode].join(" ").toLowerCase().includes(q))
    &&(filter==="history"?projectLife(p)!=="active":filter==="all"?projectLife(p)!=="trash":projectLife(p)===filter));
  $("projectCounts").textContent=`进行中 ${counts.active} · 已完成 ${counts.completed} · 归档 ${counts.archived} · 已弃置 ${counts.trash}`;
  $("projectCards").innerHTML=matching.map(p=>{
    const videos=projectVideos(p),formal=videos.filter(v=>!v.inferred), rows=officialProjectRecords.get(p.projectId);
    const progress=Array.isArray(rows)?formal.reduce((n,v)=>n+Outcomes.summary(rows,v).done,0):null;
    const total=formal.length*6;
    return `<button type="button" class="panel project-card ${p.projectId===store.selectedProjectId?"active":""}" data-project="${esc(p.projectId)}" aria-pressed="${p.projectId===store.selectedProjectId}">
      <span class="micro">${esc(p.projectCode||p.projectId)}</span>
      <span class="project-card-title">${esc(p.name)}</span>
      <span class="project-card-meta">${esc(p.game||"未设定游戏")} · ${esc(p.version||"未设定版本")} · ${lifeName(p)} · 正式成果 ${progress===null?"待核对":progress+"/"+total}</span>
    </button>`;
  }).join("")||'<p class="flow-empty">此筛选下暂无项目。</p>';
  document.querySelectorAll(".project-card").forEach(card=>card.addEventListener("click",()=>{
    switchProject(card.dataset.project,{resume:false});
  }));
  const enabled=Boolean(selected&&selected.status!=="TEST_FIXTURE");
  $("archiveProjectFoldersBtn").disabled=!enabled||Boolean(selected?.deletedAt);
  $("completeCurrentProject").disabled=!enabled||Boolean(selected?.deletedAt);
  $("completeCurrentProject").textContent=selected?.completedAt?"重新设为进行中":"标记已完成";
  $("archiveCurrentProject").disabled=!enabled||Boolean(selected?.deletedAt);
  $("archiveCurrentProject").textContent=selected?.archivedAt?"取消归档":"归档项目";
  $("deleteCurrentProject").disabled=!enabled;
  $("deleteCurrentProject").textContent=selected?.deletedAt?"恢复已弃置项目":"弃置项目";
  $("editProjectArchiveBtn").disabled=!enabled||Boolean(selected?.deletedAt);
  if(!$("artifactPreview").textContent&&selected)
    $("artifactPreview").textContent=localCurrentTaskMd(selected);
  if($("migrationTable"))$("migrationTable").innerHTML=migration.length
    ?migration.map(m=>`<div class="migration-row"><code>${esc(m.legacyPromptId)}</code><strong>${esc(m.disposition)}</strong><span>${esc((m.capabilities||[]).join(" + "))}</span></div>`).join("")
    :"";
}

function localCurrentTaskMd(p){
  const t=currentTaskFor(p);
  return `# CURRENT_TASK\n\n- PROMPT_ID: ${t.promptId}\n- NAME: ${t.name}\n- EXECUTOR: ${t.executor}\n- STATUS: ${t.status||"PENDING"}\n\n## PROMPT\n\n${t.prompt||""}\n`;
}
function showArtifact(kind){
  const p=current();if(!p)return;
  if(["workflow","flow"].includes(kind)&&!p.promptFlow?.length){
    $("artifactPreview").textContent="尚未完成项目专属流程编排。请先导入 AI 立项结果，再生成 GUCC_FLOW_RESULT。";
    return;
  }
  const map={brief:O.projectBriefMd,contract:O.videoContractMd,workflow:O.workflowMd,flow:O.promptFlowMd,task:localCurrentTaskMd};
  $("artifactPreview").textContent=(map[kind]||localCurrentTaskMd)(p);
}
function newDraftId(){
  const base="DRAFT-"+Date.now();
  let id=base,serial=1;
  while(store.projects.some(p=>p.projectId===id))id=base+"-"+(++serial);
  return id;
}
async function createDraft(data){
  const p=O.createProject({
    ...data,
    projectId:newDraftId(),
    name:String(data.name||"").trim()||(data.workflowMode==="six"?[data.game,data.version,String(data.idea||"").replace(/\s+/g," ").trim().slice(0,32)].filter(Boolean).join(" · "):provisionalProjectName(data)),
    productType:data.productType||"UNKNOWN"
  });
  if(p.workflowMode==="six"){
    p.videos=[{videoId:"MAIN",branch:"MAIN",name:p.name}];
    O.buildWorkflow(p);O.compilePromptFlow(p);
    p.status="FLOW_READY"; // A six-outcome project needs no separate planning/flow compilation step.
  }
  rememberPosition();store.projects.unshift(p);
  store.selectedProjectId=p.projectId;selectedOutcomeVideoKey=p.videos?.[0]?.videoId||"";selectedBranch=p.videos?.[0]?.branch||"";
  save();render();
  window.GuccCreatorContext?.set({projectId:p.projectId,videoId:p.videos?.[0]?.videoId||""});
  const prompt=p.workflowMode==="six"?O.currentTask(p).prompt:O.buildCreateProjectPrompt(p);
  $("currentPrompt").textContent=prompt;
  const copied=await copy(prompt);
  notify(p.workflowMode==="six"?(copied?"六项成果路线已创建，已复制第一项「文案」Prompt":"六项成果路线已创建，请复制第一项文案 Prompt"):(copied?"想法已保存，立项 Prompt 已复制":"想法已保存；请复制立项 Prompt"));
}
function editFields(p){
  return {
    name:String(p?.name||""),
    idea:String(p?.idea||""),
    game:String(p?.game||""),
    server:String(p?.server||""),
    version:String(p?.version||""),
    productType:String(p?.productType||"UNKNOWN")
  };
}
function openProjectEditor(){
  const p=current();
  if(!p||p.status==="TEST_FIXTURE")return notify("请先选择正式项目");
  if(p.deletedAt)return notify("项目已弃置，请先恢复后再编辑");
  const dialog=$("editProjectDialog"),form=$("editProjectForm"),fields=editFields(p);
  form.reset();
  const choices=form.elements.namedItem("productType");
  for(const opt of [...choices.options])if(opt.dataset.temporary==="true")opt.remove();
  for(const [key,value] of Object.entries(fields)){
    const input=form.elements.namedItem(key);
    if(!input)continue;
    if(key==="productType"&&![...choices.options].some(option=>option.value===value)){
      const option=new Option("当前类型："+value,value);
      option.dataset.temporary="true";
      choices.add(option);
    }
    input.value=value;
  }
  dialog.dataset.projectId=p.projectId;
  editInitialFields=fields;
  $("editProjectNotice").textContent=["DRAFT","IMPORTED_LEGACY"].includes(p.status)
    ?"仍处于立项阶段。修改想法后，下一次复制 Project Builder Prompt 将使用最新资料。"
    :"项目已有立项或制作进度。修改基础资料不会自动改写 VIDEO_CONTRACT、已有 Prompt、字幕、音频或 LOCK；如涉及机制结论或重大方向变化，后续应重新核验受影响内容。";
  dialog.showModal();
}
function saveProjectEditor(e){
  e.preventDefault();
  const dialog=$("editProjectDialog");
  const p=current();
  if(!p||p.projectId!==dialog.dataset.projectId||p.deletedAt){
    return notify("当前项目已变化，请重新打开编辑窗口");
  }
  if(!editInitialFields||JSON.stringify(editFields(p))!==JSON.stringify(editInitialFields)){
    $("editProjectNotice").textContent="项目资料在编辑期间发生了变化，请取消并重新打开编辑窗口以避免覆盖。";
    return;
  }
  const form=$("editProjectForm"),data=new FormData(form);
  const next={};
  for(const key of ["name","idea","game","server","version","productType"])
    next[key]=String(data.get(key)||"").trim();
  next.productType ||= "UNKNOWN";
  if(!next.name){form.elements.namedItem("name").focus();return;}
  if(p.status==="DRAFT"&&!next.idea){
    $("editProjectNotice").textContent="草稿需要保留至少一句视频想法。";
    form.elements.namedItem("idea").focus();return;
  }
  const changes=Object.keys(next).filter(key=>next[key]!==editInitialFields[key]);
  if(!changes.length){dialog.close();return notify("资料没有变化");}
  for(const [key,value] of Object.entries(next))p[key]=value;
  p.lastEditedAt=new Date().toISOString();
  p.history ||= [];
  p.history.push({at:p.lastEditedAt,action:"PROJECT_FIELDS_EDITED",fields:changes});
  save();render();dialog.close();
  notify("修改已保存在本机，登录后将自动尝试云同步");
}
function applyHumanGateSideEffects(p,t){
  // Browser-only approval record, scoped to the video branch. Never claim an upstream GUCC/cloud lock.
  if(!p||!t)return;
  if(!["SCRIPT_LOCK_GATE","AUDIO_LOCK_GATE","FINAL_ASSEMBLY","SIX_PLATFORM_PUBLISH_PACKAGE"].includes(t.capabilityUsed)&&!["script","subtitle"].includes(t.sixOutcomeId))return;
  const branch=t.branch||"SHARED";
  p.videoLocks ||= {};
  p.videoLocks[branch] ||= {};
  const lockKey=t.sixOutcomeId==="script"?"script":t.sixOutcomeId==="subtitle"?"timeline":{SCRIPT_LOCK_GATE:"script",AUDIO_LOCK_GATE:"audio",FINAL_ASSEMBLY:"final",SIX_PLATFORM_PUBLISH_PACKAGE:"publish"}[t.capabilityUsed];
  p.videoLocks[branch][lockKey]={approvedLocallyAt:new Date().toISOString(),nodeId:t.promptId};
}
function setNode(status){
  const p=current(),t=currentTaskFor(p);
  if(!p||!t||t.promptId==="COMPLETE")return;
  if(t.promptId==="PROJECT_BRIEF_APPROVAL"&&status==="DONE"){
    if(!window.confirm("已检查 Project Brief 与 VIDEO_CONTRACT 的核心方向及事实边界，确认批准？\n\n这里只记录本浏览器审核，不表示云端同步。"))return;
    Steps.record(p,"NODE_STATUS");
    p.status="BRIEF_READY";save();render();notify("项目方向已批准，可以编译执行流");return;
  }
  if(!p.promptFlow?.length)return;
  if(status==="DONE"){
    if(t.receiptEvidence?.blocked)return notify("当前回执仍有未解决输入或质量问题，请重新执行并导入");
    if(t.status!=="WAITING")return notify("先导入 AI 执行回执，确认完成后再提交");
    if(t.reviewMode==="APPROVAL_REQUIRED"&&(!$("fileEvidenceCheck").checked||!$("qualityEvidenceCheck").checked))return notify("请先完成真实文件与质量检查，并勾选核验记录");
    const message=t.reviewMode==="APPROVAL_REQUIRED"
      ? `人工确认：${t.name}\n\n请确认已经实际审核输入和输出。此操作只更新本浏览器状态，不能代替真实 GUCC Cloud / Notion LOCK。`
      : `确认 ${t.name} 的外部条件已真实满足？\n此操作不会自动查验官方资料。`;
    if(!window.confirm(message))return;
  }
  Steps.record(p,"NODE_STATUS");
  if(status==="DONE"){applyHumanGateSideEffects(p,t);const node=p.promptFlow.find(n=>n.promptId===t.promptId);if(node.receiptEvidence){node.receiptEvidence.humanApproved=true;node.receiptEvidence.fileVerified=$("fileEvidenceCheck").checked;node.receiptEvidence.qualityVerified=$("qualityEvidenceCheck").checked;node.receiptEvidence.verificationMethod="human-confirmed";}}
  O.markNode(p,t.promptId,status);O.compilePromptFlow(p);save();render();
}
function mergeUnique(target,items){
  const out=[...(Array.isArray(target)?target:[])];
  for(const item of Array.isArray(items)?items:[])if(!out.includes(item))out.push(item);
  return out;
}
function parseNodeResult(raw){
  let text=String(raw||"").trim();
  const matches=[...text.matchAll(/```(?:json|GUCC_NODE_RESULT|GUCC_FLOW_RESULT)\s*([\s\S]*?)```/gi)];
  if(matches.length)text=matches[matches.length-1][1].trim();
  else {const one=text.match(/```\s*([\s\S]*?)```/i);if(one)text=one[1].trim();}
  return JSON.parse(text);
}

function asList(value){return Array.isArray(value)?value:(value==null||value===""?[]:[value]);}

function importProjectBrief(p,result){
  Validation?.identity(p,result);
  if(Steps.checkLocks(p))throw Error("项目已有批准记录，请使用差异修订，不能重新覆盖立项");
  const contract=result.VIDEO_CONTRACT||result.videoContract||result.contractPatch||result;
  if(!contract||typeof contract!=="object"||Array.isArray(contract))throw Error("未找到 VIDEO_CONTRACT JSON");
  Steps.record(p,"BRIEF_IMPORT");
  p.rawVideoContract=JSON.parse(JSON.stringify(contract));
  const field=(a,b)=>contract[a]??contract[b];
  // The canonical database identity stays immutable once created. AI-proposed
  // human-readable PROJECT_ID is an alias, never a remote primary-key rename.
  const id=String(field("projectId","PROJECT_ID")||"").trim();
  if(id&&id!==p.projectId)p.projectCode=id;
  for(const [a,b] of [["name","PROJECT_NAME"],["game","GAME"],["server","SERVER"],["version","VERSION"],
    ["format","FORMAT"],["productType","PRODUCT_TYPE"],["dataCutoff","DATA_CUTOFF"],["autonomyLevel","AUTONOMY_LEVEL"],
    ["authorQuestion","AUTHOR_QUESTION"],["authorContribution","AUTHOR_CONTRIBUTION"],["coreThesis","CORE_THESIS"],["audienceQuestion","CORE_PLAYER_QUESTION"]]){
    const v=field(a,b);if(v!=null)p[a]=String(v);
  }
  const lane=String(field("contentLane","CONTENT_LANE")||"").trim().toUpperCase();
  if(["ACQUISITION","CONVERSION","GOLDEN"].includes(lane))p.contentLane=lane;
  for(const [a,b] of [["verifiedFacts","VERIFIED_FACTS"],["reasonedAnalysis","REASONED_ANALYSIS"],["unknowns","UNKNOWNS"],
    ["doNotUse","DO_NOT_USE"],["availableArtifacts","AVAILABLE_ARTIFACTS"],["officialTerminology","OFFICIAL_TERMINOLOGY"],
    ["lockedArtifacts","LOCKED_ARTIFACTS"],["videos","VIDEOS"]]){
    const v=field(a,b);if(v!=null)p[a]=asList(v);
  }
  if(!p.videos?.length&&Validation)p.videos=Validation.tracks(p);
  const needs=field("productionNeeds","PRODUCTION_NEEDS");
  if(needs&&typeof needs==="object"&&!Array.isArray(needs))p.productionNeeds={...p.productionNeeds,...needs};
  const brief=result.projectBriefMarkdown||result.PROJECT_BRIEF_MD||result.PROJECT_BRIEF;
  if(typeof brief==="string"&&brief.trim())p.projectBriefMarkdown=brief;
  p.status="BRIEF_READY";
  // A generic template accidentally created for a draft is never treated as a researched/approved workflow.
  if(p.promptFlow?.length&&!p.promptFlow.some(n=>["DONE","WAITING"].includes(n.status))){p.promptFlow=[];p.workflow=[];}
  p.history||=[];p.history.push({at:new Date().toISOString(),action:"PROJECT_BRIEF_IMPORTED_LOCAL"});
  save();render();notify("立项结果已导入，等待核对项目方向");
}

function importAiPromptFlow(p,result){
  const payload=result.GUCC_FLOW_RESULT||result;
  Validation?.identity(p,payload);
  if(Steps.checkLocks(p)||(p.promptFlow||[]).some(n=>["DONE","SKIPPED"].includes(n.status)))throw Error("已有执行或批准记录，请用差异修订保留进度，不能整体替换路线");
  const original=payload.promptFlow||payload.PROJECT_PROMPT_FLOW;
  if(!Array.isArray(original)||!original.length)throw Error("未找到 promptFlow 数组；需要完整 GUCC_FLOW_RESULT JSON");
  const ids=new Set();
  const nodes=original.map(raw=>{
    const id=String(raw.promptId||raw.PROMPT_ID||"").trim();
    const capId=String(raw.capabilityUsed||raw.CAPABILITY_USED||"").trim();
    const capability=Caps.get(capId);
    if(!id||ids.has(id))throw Error("节点 ID 缺失或重复："+id);
    if(!capability)throw Error("未知 Capability："+capId);
    ids.add(id);
    const projectPrompt=String(raw.prompt||raw.PROMPT||"").trim();
    if(projectPrompt.length<80)throw Error("节点 "+id+" 没有完整可复制 Prompt");
    const stableDNA=[
      "【GameUp Creator OS / STABLE CAPABILITY CONTRACT】",
      "CAPABILITY: "+capability.id+" · PROJECT: "+p.projectId,
      "【成熟执行方法】",...capability.coreMethod.map(x=>"- "+x),
      "【MANDATORY GUARDRAILS】",...capability.mandatoryGuardrails.map(x=>"- "+x),
      Fail.render(capability.failureRefs||[]),
      "【不可突破的 Core Rules】",...Core.CORE_RULES.autonomy.hard.map(x=>"- "+x),
      "不假装读取文件、实机验证、真实写入或回读；HARD STOP仅限产物真实性无法成立。"
    ].filter(Boolean).join("\n");
    const prompt=stableDNA+"\n\n【PROJECT-SPECIFIC TASK】\n"+projectPrompt;
    const dependencies=asList(raw.dependencies||raw.DEPENDENCIES);
    return {
      promptId:id,name:raw.name||raw.NAME||capability.name,
      purpose:raw.purpose||raw.PURPOSE||capability.purpose,
      executor:raw.executor||raw.EXECUTOR||capability.defaultExecutor,
      when:raw.when||raw.WHEN||"前置任务完成后执行",
      dependencies,
      requiredInput:asList(raw.requiredInput||raw.REQUIRED_INPUT||capability.requiredInput),
      optionalInput:asList(raw.optionalInput||raw.OPTIONAL_INPUT||capability.optionalInput),
      readFromPrevious:asList(raw.readFromPrevious||raw.READ_FROM_PREVIOUS),
      capabilityUsed:capId,prompt,
      expectedOutput:asList(raw.expectedOutput||raw.EXPECTED_OUTPUT||capability.outputSchema),
      saveAs:asList(raw.saveAs||raw.SAVE_AS||capability.outputSchema),
      qualityGate:asList(raw.qualityGate||raw.QUALITY_GATE||capability.qualityGate),
      hardStop:asList(raw.hardStop||raw.HARD_STOP||capability.hardStopCondition),
      softUncertaintyPolicy:asList(raw.softUncertaintyPolicy||raw.SOFT_UNCERTAINTY_POLICY||Core.SOFT_UNCERTAINTY_POLICY),
      skipCondition:asList(raw.skipCondition||raw.SKIP_CONDITION),
      next:asList(raw.next||raw.NEXT),chatFallback:raw.chatFallback||raw.CHAT_FALLBACK||capability.chatFallback||"",
      qcLevel:raw.qcLevel||raw.QC_LEVEL||capability.qcLevel,
      reviewMode:capability.reviewMode==="APPROVAL_REQUIRED"?"APPROVAL_REQUIRED":(raw.reviewMode||raw.REVIEW_MODE||capability.reviewMode),
      status:["WAITING","CONDITIONAL"].includes(raw.status||raw.STATUS)?(raw.status||raw.STATUS):"PENDING",branch:raw.branch||raw.BRANCH||"SHARED",
      isCompiledExternal:true,notes:"AI-compiled / imported locally"
    };
  });
  const indexed=new Map(nodes.map(n=>[n.promptId,n]));
  for(const n of nodes)for(const dep of n.dependencies){
    if(!ids.has(dep)||dep===n.promptId)throw Error(n.promptId+" 引用了无效依赖："+dep);
  }
  const visited=new Set(),visiting=new Set();
  function visit(id){
    if(visiting.has(id))throw Error("Flow 依赖有环："+id);
    if(visited.has(id))return;
    visiting.add(id);
    for(const dep of indexed.get(id).dependencies)visit(dep);
    visiting.delete(id);visited.add(id);
  }
  for(const n of nodes)visit(n.promptId);
  Steps.record(p,"FLOW_IMPORT");
  p.promptFlow=nodes;
  p.workflow=nodes.map(n=>({promptId:n.promptId,name:n.name,capabilityUsed:n.capabilityUsed,executor:n.executor,
    dependencies:n.dependencies,branch:n.branch,status:n.status,reviewMode:n.reviewMode,qcLevel:n.qcLevel}));
  p.flowRevision=(p.flowRevision||0)+1;p.status="FLOW_READY";
  p.history||=[];p.history.push({at:new Date().toISOString(),action:"AI_PROMPT_FLOW_IMPORTED_LOCAL",revision:p.flowRevision});
  flowExpanded=false;save();render();notify("AI 编排的完整 Prompt Flow 已导入本浏览器");
}

function applyNodeResult(result){
  const p=current();if(!p)throw new Error("No project");
  if(result?.GUCC_FLOW_DIFF||Array.isArray(result?.flowOps)){
    const payload=result.GUCC_FLOW_DIFF||result;
    const next=Validation.diff(p,payload,O,Caps);
    if(!window.confirm(`应用 ${payload.flowOps.length} 项路线修订？已执行节点和批准记录会保留；修订前状态可回退。`))return;
    Steps.record(p,"FLOW_DIFF");
    p.promptFlow=next.promptFlow;p.workflow=next.workflow;p.flowRevision=next.flowRevision;p.history=next.history;
    save();render();return;
  }
  const t=currentTaskFor(p);
  if(!result||typeof result!=="object")throw new Error("未检测到 JSON 回执");
  if(t.promptId==="PROJECT_BUILDER")return importProjectBrief(p,result);
  if(t.promptId==="PROMPT_FLOW_COMPILER")return importAiPromptFlow(p,result);
  if(!result.promptId)throw new Error("缺少 promptId");
  if(t&&t.promptId!=="COMPLETE"&&result.promptId!==t.promptId)throw new Error("当前任务是 "+t.promptId+"，返回的是 "+result.promptId);
  const n=(p.promptFlow||[]).find(x=>x.promptId===result.promptId);
  if(!n)throw new Error("当前 Flow 中找不到该 Prompt Node");
  const reportedStatus=Validation?Validation.result(p,n,result):String(result.status||"").toUpperCase();
  if(!["DONE","WAITING","NEED_INPUT"].includes(reportedStatus))throw Error("回执缺少有效执行状态");
  if(!result.projectId&&!result.WORKSPACE_PROJECT_ID&&!window.confirm("此旧版回执缺少项目身份。确认它属于「"+p.name+"」的当前任务 "+t.promptId+"？"))return;
  if(Array.isArray(result.flowOps)&&result.flowOps.length)throw Error("节点回执不能同时修改路线；请单独提交并核对路线修订");
  Steps.record(p,"NODE_RESULT");
  n.receiptEvidence={aiReportedStatus:reportedStatus,fileVerified:false,qualityVerified:false,humanApproved:false,receivedAt:new Date().toISOString()};
  p.availableArtifacts=mergeUnique(p.availableArtifacts,result.availableArtifacts||result.outputs);
  p.verifiedFacts=mergeUnique(p.verifiedFacts,result.verifiedFacts);
  p.reasonedAnalysis=mergeUnique(p.reasonedAnalysis,result.reasonedAnalysis);
  p.unknowns=mergeUnique(p.unknowns,result.unknowns);
  const patch=result.contractPatch&&typeof result.contractPatch==="object"?result.contractPatch:{};
  for(const key of ["dataCutoff"]){if(patch[key]!=null)p[key]=patch[key];}
  if(patch.productionNeeds&&typeof patch.productionNeeds==="object")p.productionNeeds={...p.productionNeeds,...patch.productionNeeds};
  if(Array.isArray(patch.doNotUse))p.doNotUse=mergeUnique(p.doNotUse,patch.doNotUse);
  if(Array.isArray(patch.officialTerminology))p.officialTerminology=mergeUnique(p.officialTerminology,patch.officialTerminology);

  const status=reportedStatus;
  if(status==="NEED_INPUT"||status==="WAITING"){n.status="WAITING";n.notes="输入未满足或执行未完成；不能批准为完成";n.receiptEvidence.blocked=true;}
  else if(n.sixOutcomeId&&result.qualityStatus!=="PASS"){n.status="WAITING";n.notes="六项成果须明确报告质量 PASS；缺少自检或失败不可标记完成";n.receiptEvidence.blocked=true;}
  else if(result.qualityStatus&&result.qualityStatus!=="PASS"){n.status="WAITING";n.notes="AI 回执报告质量检查未通过";n.receiptEvidence.blocked=true;}
  else if(result.requiresApproval===true||n.reviewMode==="APPROVAL_REQUIRED"){n.status="WAITING";n.notes="AI 回执已导入；文件与质量仍需实际核验，等待人工批准";}
  else n.status="DONE";
  O.compilePromptFlow(p);save();render();
}
async function loadMigration(){try{const r=await fetch("./legacy-prompt-migration.json?v=2.0.0");const j=await r.json();migration=j.mappings||[];renderProjects();}catch(e){console.warn(e);}}

/* One-time event wiring: never attach listeners from renderNav / render(). */
  async function readCloudCreatorGovernance(){
    const [{callApi},model]=await Promise.all([import("../../command-center/src/api.js"),import("./creator-governance-cloud.mjs")]);
    const catalog=await callApi("nexusCreatorGovernance",{});
    model.validateGovernance(catalog);
    return {catalog,model};
  }
  async function copyCreatorGovernance(full){
    try{
      const {catalog,model}=await readCloudCreatorGovernance();
      await copy(model.governanceText(catalog,full));
    }catch(error){notify("云端规范读取失败，未复制旧版："+error.message);}
  }
  async function copyCloudTaskPrompt(prompt){
    if(!prompt)return notify("没有可复制的任务指令");
    try{
      const {catalog,model}=await readCloudCreatorGovernance();
      await copy(model.enrichPrompt(prompt,catalog));
    }catch(error){
      if(window.confirm("云端创作偏好不可用。是否仅复制当前内置任务指令（不包含云端偏好）？")){
        if(await copy(prompt))notify("已复制内置任务指令 · 未附加云端偏好");
      }else notify("未复制指令："+error.message);
    }
  }
$("copyCreatorRulebook")?.addEventListener("click",()=>void copyCreatorGovernance(false));
$("copyCreatorFullGovernance")?.addEventListener("click",()=>void copyCreatorGovernance(true));
$("outcomePendingToggle")?.addEventListener("click",()=>{outcomePendingOnly=!outcomePendingOnly;renderOutcomeBoard();});
$("outcomeNextAction")?.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button)return;
  if(button.hasAttribute("data-next-outcome")){void openCanonicalOutcomeEditor(button.dataset.nextOutcome);return;}
  if(button.hasAttribute("data-next-produce")){void produceOutcome(button.dataset.nextProduce);return;}
  if(button.hasAttribute("data-next-view")){navigateTo(button.dataset.nextView);return;}
  if(button.hasAttribute("data-next-register"))$("outcomeAddVideo")?.click();
  if(button.hasAttribute("data-next-project-registry")){
    const details=$("projectRegistryDetails");if(details){details.open=true;details.scrollIntoView({behavior:"smooth",block:"start"});}
  }
});

window.addEventListener("popstate",()=>{
  const query=new URLSearchParams(window.location.search);
  activeView=["outcomes","creation","release","knowledge"].includes(query.get("view"))?query.get("view"):"outcomes";
  creationMode=query.get("mode")==="dynamic"?"dynamic":"fixed";
  referenceTab=["core","capabilities","libraries"].includes(query.get("ref"))?query.get("ref"):"core";
  render();
  window.scrollTo({top:0,behavior:"instant"});
});
const outcomeMore=document.querySelector?.("#view-outcomes .outcomes-more")||null;
outcomeMore?.addEventListener("click",event=>{
  if(event.target.closest(".outcomes-more-menu button"))outcomeMore.open=false;
});
document.addEventListener?.("pointerdown",event=>{
  if(outcomeMore?.open&&!outcomeMore.contains(event.target))outcomeMore.open=false;
});
document.addEventListener?.("keydown",event=>{
  if(event.key==="Escape"&&outcomeMore?.open){outcomeMore.open=false;outcomeMore.querySelector("summary")?.focus();}
});
document.querySelectorAll(".os-nav button[data-view]").forEach(b=>b.addEventListener("click",()=>navigateTo(b.dataset.view)));
document.querySelectorAll("[data-creation-mode]").forEach(b=>b.addEventListener("click",()=>{
  navigateTo("creation",b.dataset.creationMode);
}));
// Presentation and explicit shared identity only; never transfers task completion.
const embeddedFrames=()=>[$("fixedStudioFrame"),$("publishConsoleFrame")];
const embeddedStates=new Map();
function syncEmbeddedViewport(){
  const viewport=window.visualViewport;
  const viewportTop=viewport?.offsetTop||0,viewportHeight=viewport?.height||innerHeight;
  for(const frame of embeddedFrames()){
    if(!frame?.getClientRects().length)continue;
    const rect=frame.getBoundingClientRect();
    const top=Math.max(0,viewportTop-rect.top);
    const height=Math.max(120,Math.min(rect.bottom,viewportTop+viewportHeight)-Math.max(rect.top,viewportTop));
    frame.contentWindow?.postMessage({type:"gucc:embedded-tool-viewport",top,height},location.origin);
  }
}
function syncEmbeddedContext(){
  const ctx=window.GuccCreatorContext?.read();
  if(!ctx)return;
  const needsVideo=Boolean(ctx.projectId&&!ctx.videoId);
  $("releaseIdentityGate").hidden=!needsVideo;
  $("publishConsoleFrame").hidden=needsVideo;
  for(const frame of embeddedFrames())frame?.contentWindow?.postMessage({type:"gucc:embedded-tool-context",ctx},location.origin);
  if(pendingStudioTask){
    if(ctx.projectId!==pendingStudioTask.projectId||ctx.videoId!==pendingStudioTask.videoId)pendingStudioTask=null;
    else $("fixedStudioFrame")?.contentWindow?.postMessage({type:"gucc:studio-select-outcome",...pendingStudioTask},location.origin);
  }
}
window.addEventListener("message",event=>{
  if(event.origin!==location.origin)return;
  const frame=embeddedFrames().find(f=>f?.contentWindow===event.source);
  if(!frame)return;
  if(event.data?.type==="gucc:embedded-tool-height"){
    const value=Number(event.data.height);
    if(Number.isFinite(value)&&value>=200&&value<100000&&Math.abs(parseFloat(frame.style.height||"0")-value)>4)frame.style.height=Math.ceil(value)+"px";
    syncEmbeddedViewport();
  }
  if(event.data?.type==="gucc:embedded-tool-ready"){syncEmbeddedContext();syncEmbeddedViewport();}
  if(frame===$("fixedStudioFrame")&&event.data?.type==="gucc:studio-outcome-selected"&&pendingStudioTask&&["projectId","videoId","key"].every(k=>event.data[k]===pendingStudioTask[k]))pendingStudioTask=null;
  if(event.data?.type==="gucc:embedded-tool-state"){
    const prior=embeddedStates.get(frame);
    embeddedStates.set(frame,event.data);
    if(event.data.modal&&!prior?.modal){
      frame.scrollIntoView({block:"start",behavior:"instant"});
      window.scrollBy({top:-64,behavior:"instant"});
    }
    document.body.classList.toggle("creator-embedded-modal",[...embeddedStates.values()].some(s=>s.modal||s.editing));
    syncEmbeddedViewport();
  }
  if(event.data?.type==="gucc:embedded-tool-context"){
    const C=window.GuccCreatorContext;
    if(C&&C.key(C.read())!==C.key(event.data.ctx))C.set(event.data.ctx);
  }
});
window.addEventListener("scroll",syncEmbeddedViewport,{passive:true});
window.addEventListener("resize",syncEmbeddedViewport,{passive:true});
window.visualViewport?.addEventListener("resize",syncEmbeddedViewport,{passive:true});
window.addEventListener("gucc:creator-context-changed",syncEmbeddedContext);
window.addEventListener("gucc:workspace-ready",syncEmbeddedContext);
window.addEventListener("gucc:creator-os:rendered",()=>{syncEmbeddedViewport();});
$("releaseChooseVideo").addEventListener("click",()=>window.GuccCreatorContextUI?.openSwitcher());
document.querySelectorAll("[data-reference]").forEach(b=>b.addEventListener("click",()=>{
  referenceTab=b.dataset.reference;
  const url=new URL(window.location.href);url.searchParams.set("ref",referenceTab);
  const destination=url.pathname+url.search+url.hash;
  if(destination!==window.location.pathname+window.location.search+window.location.hash)
    window.history.pushState(window.history.state,"",destination);
  render();
}));

$("boardFixedPrompt").addEventListener("click",()=>navigateTo("creation","fixed"));
$("boardDynamicPrompt").addEventListener("click",()=>{
  const video=outcomeVideo(current());
  selectedBranch=video?.branch==="SHARED"?"":video?.branch||"";
  navigateTo("creation","dynamic");
});
$("outcomeRefresh").addEventListener("click",()=>{
  const p=current();if(!p)return;
  if(portfolioFetching||outcomeRequests.has(p.projectId))return notify("成果资料仍在读取");
  portfolioEpoch++;officialProjectRecords.clear();portfolioVideos.clear();outcomeErrors.clear();portfolioLoaded=false;portfolioError="";
  renderProjectPortfolio();renderOutcomeBoard();void loadPortfolioOutcomes();
});
window.addEventListener("gucc:workspace-project-created",e=>{portfolioEpoch++;portfolioVideos.delete(e.detail?.projectId);portfolioLoaded=false;portfolioError="";if(activeView==="outcomes")void loadPortfolioOutcomes();});
function openUnifiedNewProject(){const ui=window.GuccCreatorContextUI;if(ui?.openNewProject)ui.openNewProject();else $("createDialog").showModal();}
$("outcomeNewProject").addEventListener("click",openUnifiedNewProject);
$("outcomeRenameProject").addEventListener("click",openProjectEditor);
$("outcomeRenameVideo").addEventListener("click",()=>{const p=current(),v=outcomeVideo(p);if(!p||!v||v.inferred||p.archivedAt||p.deletedAt)return;const d=$("renameVideoDialog");d.dataset.projectId=p.projectId;d.dataset.videoId=v.key;d.dataset.original=v.name;$("renameVideoName").value=v.name;d.showModal();});
$("renameVideoDialog").querySelectorAll("[data-close-rename-video]").forEach(b=>b.addEventListener("click",()=>$("renameVideoDialog").close()));
$("renameVideoForm").addEventListener("submit",e=>{e.preventDefault();const d=$("renameVideoDialog"),p=current(),v=outcomeVideo(p);if(!p||p.projectId!==d.dataset.projectId||v?.key!==d.dataset.videoId||v.name!==d.dataset.original||p.deletedAt||p.archivedAt)return notify("视频已变化，请重新打开");const name=$("renameVideoName").value.trim();if(!name)return;const record=(p.videos||[]).find(x=>x.videoId===v.key);if(!record)return notify("请先核对正式视频身份");if(v.name!==name){record.name=name;p.history||=[];p.history.push({at:new Date().toISOString(),action:"VIDEO_TITLE_EDITED",videoId:v.key,name,requestId:crypto.randomUUID()});save();render();notify("视频名称已保存本机，正在尝试云同步");}d.close();});
$("outcomeAddVideo").addEventListener("click",()=>{const p=current();if(!p||p.deletedAt||p.archivedAt)return;const ui=window.GuccCreatorContextUI;if(ui?.openAddVideo)void ui.openAddVideo(p.projectId);else $("addVideoDialog").showModal();});
$("outcomeVideoStyleBtn").addEventListener("click",()=>{
  const p=current(),video=p&&outcomeVideo(p);
  if(!p||!video||p.deletedAt||p.archivedAt)return notify("请先选择可编辑的正式视频");
  const dialog=$("videoStyleDialog");
  const style=p.videoStyles?.[video.key]??p.videoStyles?.[video.branch]??p.videos?.find(v=>v.videoId===video.key||v.branch===video.branch)?.visualStyle??"";
  dialog.dataset.projectId=p.projectId;
  dialog.dataset.videoKey=video.key;
  dialog.dataset.videoBranch=video.branch||"";
  dialog.dataset.initialStyle=style;
  $("videoStyleContext").textContent="当前视频："+video.name+"。仅影响本视频后续生成的剪辑与视觉Prompt；不会重写已确认成果。";
  $("videoStyleForm").elements.namedItem("visualStyle").value=style;
  dialog.showModal();
});
$("videoStyleDialog").querySelectorAll("[data-close-video-style]").forEach(button=>button.addEventListener("click",()=>$("videoStyleDialog").close()));
$("videoStyleForm").addEventListener("submit",event=>{
  event.preventDefault();
  const dialog=$("videoStyleDialog"),p=current(),video=p&&outcomeVideo(p);
  if(!p||!video||p.deletedAt||p.archivedAt||p.projectId!==dialog.dataset.projectId||video.key!==dialog.dataset.videoKey)return notify("当前视频已变化，请重新打开风格设置");
  const before=p.videoStyles?.[video.key]??p.videoStyles?.[video.branch]??p.videos?.find(v=>v.videoId===video.key||v.branch===video.branch)?.visualStyle??"";
  if(before!==dialog.dataset.initialStyle)return notify("本视频风格在编辑期间发生变化，请重新打开");
  const value=String(new FormData(event.currentTarget).get("visualStyle")||"").trim();
  if(value===before){dialog.close();return notify("剪辑风格没有变化");}
  p.videoStyles={...(p.videoStyles||{})};
  const keys=[...new Set([video.key,video.branch].filter(Boolean))];
  for(const key of keys){if(value)p.videoStyles[key]=value;else delete p.videoStyles[key];}
  p.history||=[];
  p.history.push({at:new Date().toISOString(),action:"VIDEO_VISUAL_STYLE_UPDATED",videoId:video.key});
  if(p.promptFlow?.length)O.compilePromptFlow(p);
  save();render();dialog.close();
  notify("已保存本视频风格，后续生成的Prompt将使用新描述");
});
window.addEventListener("gucc:workspace-ready",()=>{outcomeErrors.delete(current()?.projectId);if(activeView==="outcomes"){renderProjectPortfolio();renderOutcomeBoard();}});
window.addEventListener("gucc:creator-outcome-saved",e=>{
  const id=e.detail?.projectId;
  if(id){portfolioEpoch++;officialProjectRecords.delete(id);outcomeErrors.delete(id);portfolioLoaded=false;portfolioError="";if(activeView==="outcomes"){renderProjectPortfolio();if(current()?.projectId===id)void loadCanonicalOutcomes(current());}}
});
$("editProjectBtn").addEventListener("click",openProjectEditor);
$("editProjectTopBtn").addEventListener("click",openProjectEditor);
$("editProjectArchiveBtn").addEventListener("click",openProjectEditor);
$("editProjectForm").addEventListener("submit",saveProjectEditor);
$("editProjectDialog").querySelectorAll("[data-close-edit]").forEach(button=>
  button.addEventListener("click",()=>$("editProjectDialog").close()));
$("editProjectDialog").addEventListener("close",()=>{
  editInitialFields=null;
  $("editProjectDialog").dataset.projectId="";
});
$("projectSearch").addEventListener("input",renderProjects);
$("projectArchiveFilter").addEventListener("change",renderProjects);
$("completeCurrentProject").addEventListener("click",()=>{
  const p=current();if(!p||p.status==="TEST_FIXTURE"||p.deletedAt)return;
  if(!p.completedAt){
    if(!window.confirm("标记为「已完成」？这是项目管理状态，不会伪造 Prompt 节点完成记录或正式发布状态。"))return;
    p.completedAt=new Date().toISOString();
    selectActiveAfterMove(p.projectId);
  }else{
    p.completedAt=null;
  }
  save();render();
  notify(p.completedAt?"项目已完成 · 可在「已完成」查看":"项目重新设为进行中");
});
$("archiveCurrentProject").addEventListener("click",()=>{
  const p=current();if(!p||p.status==="TEST_FIXTURE"||p.deletedAt)return;
  if(!p.archivedAt){
    if(!window.confirm("归档当前项目？项目和制作记录会保留，随时可以恢复。"))return;
    p.archivedAt=new Date().toISOString();
    selectActiveAfterMove(p.projectId);
  }else p.archivedAt=null;
  save();render();notify(p.archivedAt?"项目已归档":"项目已取消归档");
});
$("deleteCurrentProject").addEventListener("click",()=>{
  const p=current();if(!p||p.status==="TEST_FIXTURE")return;
  if(p.deletedAt){
    if(!window.confirm("恢复这个已弃置项目？"))return;
    p.deletedAt=null;
    save();render();notify("项目已恢复");return;
  }
  if(!window.confirm("弃置「"+p.name+"」？项目将弃置，不会删除本地文件、正式 Creator 项目主表或素材。"))return;
  const typed=window.prompt("为避免误删，请输入 DELETE 确认（可取消）","");
  if(typed!=="DELETE")return notify("未执行删除");
  p.deletedAt=new Date().toISOString();
  selectActiveAfterMove(p.projectId);
  save();render();notify("已弃置；可恢复");
});
$("projectSelect").addEventListener("change",e=>switchProject(e.target.value));
$("addVideoBtn").addEventListener("click",()=>{
 const p=current();if(!p||p.deletedAt||p.archivedAt)return notify("请选择可编辑的正式项目");
 $("addVideoDialog").showModal();
});
$("addVideoDialog").querySelectorAll("[data-close-video]").forEach(b=>b.addEventListener("click",()=>$("addVideoDialog").close()));
$("addVideoForm").addEventListener("submit",event=>{
 event.preventDefault();const p=current();if(!p||p.deletedAt||p.archivedAt)return;
 const fd=new FormData(event.currentTarget),name=String(fd.get("videoName")||"").trim();
 const videoId=String(fd.get("videoId")||"").trim()||"VID-"+crypto.randomUUID().slice(0,8).toUpperCase();
 if(!name||!/^[A-Za-z][A-Za-z0-9_.-]{0,119}$/.test(videoId))return notify("请输入有效的视频名称与标识");
 const existing=Validation.tracks(p);
 if(existing.some(v=>v.videoId===videoId)&&Array.isArray(p.videos)&&p.videos.some(v=>v.videoId===videoId))return notify("这个正式视频已存在");
 const branchMatches=(p.promptFlow||[]).some(n=>n.branch===videoId);
 const candidate=JSON.parse(JSON.stringify(p));
 candidate.videos=Array.isArray(candidate.videos)?candidate.videos:[];
 candidate.videos.push({videoId,branch:videoId,name});
 if(candidate.workflowMode==="six"&&!branchMatches){
   const compiled=JSON.parse(JSON.stringify(candidate));
   O.buildWorkflow(compiled);O.compilePromptFlow(compiled);
   const additions=compiled.promptFlow.filter(n=>n.videoId===videoId);
   const existingIds=new Set((candidate.promptFlow||[]).map(n=>n.promptId));
   if(!additions.length||additions.some(n=>existingIds.has(n.promptId)))return notify("无法安全新增视频任务，未修改原项目");
   candidate.promptFlow=[...(candidate.promptFlow||[]),...additions];
   candidate.flowRevision=(candidate.flowRevision||0)+1;
 }
 Validation.flow(candidate.promptFlow||[]);
 p.videos=candidate.videos;p.promptFlow=candidate.promptFlow;p.flowRevision=candidate.flowRevision;
 p.history||=[];p.history.push({at:new Date().toISOString(),action:"VIDEO_REGISTERED",videoId});
 selectedBranch=videoId;save();render();
 window.GuccCreatorContext?.set({projectId:p.projectId,videoId});
 event.currentTarget.reset();$("addVideoDialog").close();
 notify(branchMatches?"旧制作分支已登记为正式视频；旧进度保持不变":"已登记新视频；原有任务与锁定记录不变");
});
$("newProjectBtn").addEventListener("click",openUnifiedNewProject);
$("newProjectShortcut").addEventListener("click",openUnifiedNewProject);
$("toggleFlowBtn").addEventListener("click",()=>{flowExpanded=!flowExpanded;renderFlow(current());});
$("closeNodeDialog").addEventListener("click",()=>{$("nodeDialog").close();});
$("copyNodePrompt").addEventListener("click",()=>void copyCloudTaskPrompt(selectedNodePrompt));
$("createPromptBtn").addEventListener("click",()=>{const idea=$("ideaInput").value.trim();if(!idea)return notify("先写一句项目想法");void copyCloudTaskPrompt(O.buildCreateProjectPrompt(idea));});
$("copyCurrentPrompt").addEventListener("click",()=>void copyCloudTaskPrompt(currentTaskFor(current())?.prompt||""));
$("applyResultBtn").addEventListener("click",()=>{$("resultInput").value="";$("resultDialog").showModal();});
$("clearBranchFilter").addEventListener("click",()=>{selectedBranch="";$("clearBranchFilter").hidden=true;renderFlow(current());});
$("applyResultConfirm").addEventListener("click",e=>{e.preventDefault();try{applyNodeResult(parseNodeResult($("resultInput").value));$("resultDialog").close();notify("AI Result 已应用");}catch(err){notify("应用失败："+err.message);}});
let rewindCandidateId="";
let rewindOpenedVersion="";
function openStepRewind(){
  const p=current(),plan=Steps.describe(p);
  if(!plan.allowed)return notify(plan.reason||"无法返回上一步");
  rewindCandidateId=p.projectId;
  rewindOpenedVersion=JSON.stringify(p);
  $("rewindTarget").textContent=plan.label;
  $("rewindDescription").textContent=plan.explanation;
  $("rewindDialog").showModal();
}
function confirmStepRewind(){
  const p=current();
  if(!p||p.projectId!==rewindCandidateId)return notify("当前项目已切换，请重新选择");
  if(JSON.stringify(p)!==rewindOpenedVersion){
    $("rewindDialog").close();
    return notify("项目在确认期间已更新。请重新打开「返回上一步」核对最新状态");
  }
  const plan=Steps.describe(p);
  if(!plan.allowed)return notify(plan.reason);
  try{
    Steps.rewind(p);
    $("artifactPreview").textContent="";
    save();render();
    $("rewindDialog").close();
    rewindCandidateId="";
    rewindOpenedVersion="";
    notify("已返回上一步。旧结果已存档，请重新执行并导入正确回执");
  }catch(err){notify("返回失败："+(err.message||"未知错误"));}
}
$("rewindTaskBtn").addEventListener("click",openStepRewind);
$("confirmRewindBtn").addEventListener("click",confirmStepRewind);
$("rewindDialog").querySelectorAll("[data-close-rewind]").forEach(btn=>btn.addEventListener("click",()=>$("rewindDialog").close()));
$("rewindDialog").addEventListener("close",()=>{rewindCandidateId="";rewindOpenedVersion="";});
$("markDoneBtn").addEventListener("click",()=>setNode("DONE"));
$("skipTaskBtn").addEventListener("click",()=>setNode("SKIPPED"));
$("copyContractBtn").addEventListener("click",()=>copy(O.videoContractMd(current())));
$("copyWorkflowBtn").addEventListener("click",()=>copy(O.workflowMd(current())));
$("buildFlowBtn").addEventListener("click",()=>{
  const p=current();if(!p)return;
  if(["DRAFT","IMPORTED_LEGACY"].includes(p.status))return notify("项目尚未立项，请先导入 VIDEO_CONTRACT");
  const progress=(p.promptFlow||[]).some(n=>["DONE","SKIPPED"].includes(n.status));
  if(progress&&!window.confirm("此操作将重新编译流程并重置本浏览器已记录的节点状态。\n\n保留现有进度请选择“调整制作路线”生成 DIFF Prompt。\n\n仍要重新编译吗？"))return;
  O.buildWorkflow(p);O.compilePromptFlow(p);save();render();
  notify("已生成本地 Prompt Flow 草案（未自动开展研究）");
});
$("copyBuildFlowPrompt").addEventListener("click",()=>{
  const p=current();if(["DRAFT","IMPORTED_LEGACY"].includes(p?.status))return notify("请先执行 Project Builder 并导入立项结果");
  void copyCloudTaskPrompt(O.buildFlowCompilerPrompt(p));
});
$("copyUpdateFlowPrompt").addEventListener("click",()=>void copyCloudTaskPrompt(O.updateFlowPrompt(current())));
$("capSearch").addEventListener("input",renderCapabilities);$("capDomain").addEventListener("change",renderCapabilities);
document.querySelectorAll("[data-artifact]").forEach(b=>b.addEventListener("click",()=>showArtifact(b.dataset.artifact)));
$("exportBtn").addEventListener("click",()=>{const p=current();if(p)download(slugFile(p.projectId)+".json",JSON.stringify(p,null,2));else if(storageCorrupt)download("GUCC-browser-recovery.json",localStorage.getItem(O.STORAGE_KEY)||"{}");});
$("importBtn").addEventListener("click",()=>{$("importFile").click();});
$("importFile").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const obj=JSON.parse(await file.text());
    if(!obj||typeof obj!=="object")throw Error("不是项目对象");
    const input=obj.videoContract||obj.VIDEO_CONTRACT||obj;
    const data={
      ...input,
      projectId:input.projectId||input.PROJECT_ID,
      name:input.name||input.PROJECT_NAME||input.NAME||input.idea,
      game:input.game||input.GAME,
      server:input.server||input.SERVER,
      version:input.version||input.VERSION,
      productType:input.productType||input.PRODUCT_TYPE||"preview",
      autonomyLevel:input.autonomyLevel||input.AUTONOMY_LEVEL||"L2",
      productionNeeds:input.productionNeeds||input.PRODUCTION_NEEDS||{},
      verifiedFacts:input.verifiedFacts||input.VERIFIED_FACTS||[],
      unknowns:input.unknowns||input.UNKNOWNS||[],
      doNotUse:input.doNotUse||input.DO_NOT_USE||[]
    };
    const p=(obj.schemaVersion==="creator-os-v2"&&Array.isArray(obj.history))?obj:O.createProject(data);
    if(!p.projectId||!p.name)throw Error("缺少项目标识");
    const i=store.projects.findIndex(x=>x.projectId===p.projectId);
    if(i>=0&&!window.confirm("发现同 ID 项目。确认覆盖本浏览器中该项目的记录？"))return;
    if(i>=0)store.projects[i]=p;else store.projects.unshift(p);
    store.selectedProjectId=p.projectId;save();render();notify("JSON 已导入本浏览器 · 未写入云端");
  }catch(err){notify("JSON 导入失败："+(err.message||"格式无效"));}
  finally{e.target.value="";}
});
$("createProjectForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const fd=new FormData(e.currentTarget);
  const idea=String(fd.get("idea")||"").trim();
  if(!idea){$("projectIdea").focus();return notify("请至少写一句视频想法");}
  const submit=$("saveDraftProject");submit.disabled=true;
  try{
    await createDraft({name:fd.get("name"),idea,game:fd.get("game"),server:fd.get("server"),version:fd.get("version"),productType:fd.get("productType"),workflowMode:fd.get("workflowMode")||"six",autonomyLevel:"L2"});
    $("createDialog").close();
  }catch(err){notify("保存失败："+(err.message||"请稍后重试"));}
  finally{submit.disabled=false;}
});
$("createDialog").querySelectorAll("[data-close-create]").forEach(button=>button.addEventListener("click",()=>$("createDialog").close()));
$("createDialog").addEventListener("close",()=>{$("createDialog").querySelector("form").reset();});

function slugFile(v){return String(v||"project").replace(/[^\w\u4e00-\u9fff.-]+/g,"_").slice(0,90);}
// Public, minimal integration for the two optional workspace modules.
window.GuccCreatorWorkspaceAdapter={
 currentPrompt:()=>$("currentPrompt").textContent,
 applyContext({ctx,snapshot,video,automatic=false}){
  if(!ctx.projectId)return false;
  let found=store.projects.find(p=>p.projectId===ctx.projectId&&!p.deletedAt);
  if(!found&&snapshot){window.GuccCreatorOS?.putProject(snapshot,{fromCloud:true});found=store.projects.find(p=>p.projectId===ctx.projectId);}
  if(!found)return false; // Never create a phantom project from a URL or selector.
  if(store.selectedProjectId!==ctx.projectId){linkedProjectId="";rememberPosition();selectedOutcomeVideoKey="";pendingOutcomeLink=null;pendingStudioTask=null;}
  store.selectedProjectId=ctx.projectId;
  selectedOutcomeVideoKey=ctx.videoId||positionFor(ctx.projectId).videoId||"";
  selectedBranch=video?.branch||ctx.videoId||positionFor(ctx.projectId).branch||"";
  flowExpanded=false;
  rememberPosition();save(false);render();
  if(!automatic)notify("已打开共享项目："+found.name+(ctx.videoId?" · 视频 "+ctx.videoId:""));
  return true;
 }
};
window.GuccCreatorOS={
  navigate:navigateTo,
  projects:()=>JSON.parse(JSON.stringify(store.projects)),
  selectedId:()=>store.selectedProjectId,
  current:()=>JSON.parse(JSON.stringify(current())),
  selectProject:(id)=>switchProject(id,{resume:false}),
  putProject:(project,{fromCloud=false}={})=>{
    if(!project||typeof project!=="object"||!project.projectId||!project.name)throw Error("无效的云端项目");
    const i=store.projects.findIndex(p=>p.projectId===project.projectId);
    const hydrated=Storage?Storage.unpackProject(project):JSON.parse(JSON.stringify(project));
    if(i>=0)store.projects[i]=hydrated;
    else store.projects.unshift(hydrated);
    if(project.projectId===linkedProjectId){store.selectedProjectId=project.projectId;linkedProjectId="";}
    else if(!current()&&!linkedProjectId&&projectLife(project)==="active")store.selectedProjectId=project.projectId;
    save(!fromCloud);render();
  }
};
window.GuccCreatorOS.openAdvancedProject=()=>$("createDialog").showModal();
if(entryParams.get("advancedProject")==="1")$("createDialog").showModal();
if(entryParams.get("newProject")==="1"){const open=()=>{const u=new URL(location.href);u.searchParams.delete("newProject");window.history.replaceState(window.history.state,"",u.pathname+u.search+u.hash);openUnifiedNewProject();};if(window.GuccCreatorContextUI)open();else window.addEventListener("gucc:creator-context-ui-ready",open,{once:true});}
window.addEventListener("gucc:workspace-project-records",e=>{officialProjectRecords.set(e.detail.projectId,e.detail.records);outcomeErrors.delete(e.detail.projectId);if(activeView==="outcomes")renderProjectPortfolio();if(current()?.projectId===e.detail.projectId)render();});
render();if(entryParams.get("registry")==="1"){const registry=$("projectRegistryDetails");if(registry){registry.open=true;$("projectArchiveFilter").value="history";renderProjects();requestAnimationFrame(()=>registry.scrollIntoView({block:"start"}));}}if(storageCorrupt){$("localSaveNotice").hidden=false;$("localSaveNotice").textContent="原有浏览器记录无法解析，已保护原数据并暂停本机写入。请用「备份」导出原始记录用于恢复。";}loadMigration();
})();
