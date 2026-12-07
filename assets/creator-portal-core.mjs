// Read-only GUCC Portal presentation logic. The single source is the Creator OS
// server-side joined canonical project + snapshot read model. No legacy task synthesis.
const LIFE = Object.freeze(["active","completed","archived","trash","legacy"]);
export const LABELS = Object.freeze({active:"进行中",completed:"已完成",archived:"已归档",trash:"已弃置",legacy:"待接入"});
export function normalizeProjects(payload) {
  if(!Array.isArray(payload)) throw Error("云端项目数据格式不正确");
  const seen=new Set();
  return payload.filter(row=>{
    if(!row||typeof row.projectId!=="string"||!row.projectId.trim()||seen.has(row.projectId))return false;
    seen.add(row.projectId);return true;
  }).map(row=>{
    const life=LIFE.includes(row.lifecycle)?row.lifecycle:"legacy";
    const total=Math.max(0,Number(row.totalNodes)||0);
    const done=Math.min(total,Math.max(0,Number(row.doneNodes)||0));
    return {
      ...row,
      lifecycle:life,
      name:String(row.name||"未命名项目"),
      game:String(row.game||"未设置游戏"),
      version:String(row.version||""),
      status:String(row.status||"LEGACY"),
      doneNodes:done,totalNodes:total,
      videoCount:Math.max(0,Number(row.videoCount)||0),
      confirmedDeliverables:Math.max(0,Number(row.confirmedDeliverables)||0),
      totalDeliverables:Math.max(0,Number(row.totalDeliverables)||0),
      nextNode:row.nextNode&&typeof row.nextNode==="object"?row.nextNode:null
    };
  });
}
export function countsFor(projects){
  const counts={active:0,completed:0,archived:0,trash:0,legacy:0};
  for(const project of projects)counts[project.lifecycle]=(counts[project.lifecycle]||0)+1;
  return counts;
}
export function nextTask(project){
  if(project.lifecycle!=="active")return null;
  if(project.totalDeliverables>0&&project.confirmedDeliverables===project.totalDeliverables)return {
    title:"六项成果已确认",reason:"可继续修改，或在项目档案自行标记完成",label:"收尾确认",owner:"你"
  };
  const d=project.nextDeliverable;
  const names={script:"脚本",subtitle:"字幕",visual:"画面",sound:"音频",cover:"封面",publish:"发布资料"};
  const statuses={review:"待审核",blocked:"需要处理",in_progress:"制作中",not_started:"待开始"};
  if(d&&typeof d.videoId==="string"&&d.videoId&&Object.hasOwn(names,d.key)&&Object.hasOwn(statuses,d.status))return {
    title:names[d.key]+" · "+statuses[d.status],
    reason:String(d.videoTitle||"当前视频"),
    label:statuses[d.status],owner:d.status==="review"?"你":"你 / AI",
    videoId:d.videoId,deliverable:d.key,view:"outcomes"
  };
  if(project.totalDeliverables>0)return {
    title:`继续制作 · 正式成果 ${project.confirmedDeliverables}/${project.totalDeliverables}`,
    reason:`${project.videoCount} 条视频分别记录六项成果`,label:"制作中",owner:"你 / AI"
  };
  const status=project.status;
  if(status==="DRAFT"||status==="IMPORTED_LEGACY")return {
    title:"建立项目事实与制作方向",reason:"确认选题价值，生成 PROJECT_BRIEF 和 VIDEO_CONTRACT",
    label:"待立项",owner:"Chat / Work"
  };
  if(status==="BRIEF_REVIEW")return {
    title:"确认项目方向",reason:"审核立项核心结论与证据边界",
    label:"需要人工确认",owner:"你"
  };
  if(status==="BRIEF_READY")return {
    title:"编排项目专属制作路线",reason:"导入 AI 生成的 GUCC_FLOW_RESULT",
    label:"流程编排",owner:"Chat / Work"
  };
  if(project.nextNode?.name)return {
    title:String(project.nextNode.name),
    reason:project.nextNode.status==="WAITING"?"任务等待核验或批准":"按当前项目 Prompt Flow 执行下一节点",
    label:project.nextNode.status==="WAITING"?"待审核":"下一节点",
    owner:String(project.nextNode.executor||"按节点指定")
  };
  if(project.totalNodes>0&&project.doneNodes===project.totalNodes)return {
    title:"审核项目完成情况",reason:"所有已编排任务已结束；确认后可在项目档案标记已完成",
    label:"收尾确认",owner:"你"
  };
  return {
    title:"查看当前制作任务",reason:"前往创作中枢核对真实节点与输入",
    label:"待继续",owner:"创作中枢"
  };
}
export function activeTasks(projects){
  const priority={"需要人工确认":0,"待审核":0,"需要处理":0,"收尾确认":1,"制作中":2,"下一节点":2,"待开始":3,"流程编排":3,"待继续":4,"待立项":5};
  return projects.filter(p=>p.lifecycle==="active").map(project=>({project,task:nextTask(project)})).filter(x=>x.task).sort((a,b)=>(priority[a.task.label]??9)-(priority[b.task.label]??9)||String(a.project.updatedAt||"").localeCompare(String(b.project.updatedAt||""))||a.project.projectId.localeCompare(b.project.projectId));
}

// Only active projects contribute to mission progress. Missing denominators are not 0%.
export function activeOutcomeProgress(projects){
  let confirmed=0,total=0,unregistered=0;
  for(const p of projects){if(p.lifecycle!=="active")continue;
    const n=Math.max(0,Math.floor(Number(p.totalDeliverables)||0));
    if(!n){unregistered++;continue;}
    total+=n;confirmed+=Math.min(n,Math.max(0,Math.floor(Number(p.confirmedDeliverables)||0)));
  }
  return {confirmed,total,unregistered,percent:total?Math.floor(confirmed/total*100):null};
}

// Dashboard is deliberately not an archive browser.
export function activeDashboardProjects(projects){
  return activeTasks(projects).map(({project})=>project);
}

const ORBIT_COLORS=Object.freeze({"绝区零":"#e7cb83","鸣潮":"#79d5e4","异环":"#b4a0f5","明日方舟：终末地":"#9acbab","终末地":"#9acbab","阴阳师":"#e3a5ad","崩坏：星穹铁道":"#91b8ef","蓝色星原：旅谣":"#8cd6ba","蓝色星原旅谣":"#8cd6ba"});
export const ORBIT_GROUP_SIZE=5;
export function orbitColor(project){
  const game=String(project.game||"");
  if(Object.hasOwn(ORBIT_COLORS,game))return ORBIT_COLORS[game];
  let hash=0;for(const char of game||project.projectId||"")hash=(hash*31+char.codePointAt(0))>>>0;
  return ["#8bb9e8","#e5b4ce","#a7d6ba","#e7bd8b","#b9a8ef"][hash%5];
}
export function orbitModel(projects,focusId="",group=0){
  const active=activeDashboardProjects(projects);
  const focus=active.find(p=>p.projectId===focusId)||null;
  const groups=Math.max(1,Math.ceil(active.length/ORBIT_GROUP_SIZE));
  const page=focus?Math.floor(active.indexOf(focus)/ORBIT_GROUP_SIZE):Math.max(0,Math.min(groups-1,Math.floor(Number(group)||0)));
  const overall=activeOutcomeProgress(active);
  const selected=focus?activeOutcomeProgress([focus]):overall;
  const tracks=active.slice(page*ORBIT_GROUP_SIZE,(page+1)*ORBIT_GROUP_SIZE).map((p,i)=>{
    const progress=activeOutcomeProgress([p]);
    return {projectId:p.projectId,name:p.name,game:p.game,color:orbitColor(p),radius:98-i*8,confirmed:progress.confirmed,total:progress.total,percent:progress.percent,ratio:progress.total?progress.confirmed/progress.total:null,focused:!focus||focus.projectId===p.projectId};
  });
  return {activeCount:active.length,focusId:focus?.projectId||"",focusName:focus?.name||"",page,groups,tracks,overall,selected};
}
