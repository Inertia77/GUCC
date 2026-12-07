import { CONFIG } from "../../../apps/command-center/src/config.js";
import { getSession, getAccessToken } from "../../../apps/command-center/src/auth.js";
const apiUrl=CONFIG.SUPABASE_URL.replace(/\/+$/,"")+"/functions/v1/creator-project-api";
const creation=document.querySelector("#creatorLearningReuse"),review=document.querySelector("#creatorLearningReview");
const ctx=()=>window.GuccCreatorContext?.read()||{};
const key=()=>JSON.stringify([ctx().projectId,ctx().videoId,getSession()?.user?.id||""]);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const format=p=>typeof p==="string"?p:JSON.stringify(p,null,2);
function proposalText(p){if(!p||typeof p!=="object"||Array.isArray(p))return format(p);const entries=Object.entries(p);return entries.map(([k,v])=>({evidence:"观察证据",recommendation:"改进建议"}[k]||k)+"："+(typeof v==="string"?v:JSON.stringify(v,null,2))).join("\n");}
async function api(action,payload,expected){
 if(!getSession()?.user?.id)throw Error("请先登录 GUCC");
 const token=await getAccessToken();
 if(key()!==expected)throw Error("当前项目或登录身份已改变");
 const res=await fetch(apiUrl,{method:"POST",headers:{apikey:CONFIG.SUPABASE_ANON_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,...payload}),cache:"no-store"});
 const data=await res.json();if(!res.ok)throw Error(data.error||"云端请求失败");return data;
}
function button(label,fn){const b=el("button",label);b.type="button";b.className="button secondary";b.addEventListener("click",fn);return b}
function makePanel(root,desc,load){
 if(!root)return;
 const title=el("summary",desc),body=el("div"),status=el("p","尚未读取云端数据。");
 root.classList.add("nexus-learning");status.setAttribute("role","status");status.className="nexus-learning-status";body.className="nexus-learning-body";
 const content=el("div");content.className="nexus-learning-content";const refresh=button("读取云端",()=>run());refresh.classList.add("nexus-learning-refresh");body.append(status,refresh,content);root.append(title,body);
 let epoch=0;
 async function run(){
  const ticket=++epoch,identity=key();content.replaceChildren();refresh.disabled=true;status.textContent="读取中…";
  try{await load(content,status,identity,()=>ticket===epoch&&identity===key(),run);}
  catch(e){if(ticket===epoch&&identity===key())status.textContent=e.message;}
  finally{if(ticket===epoch)refresh.disabled=false;}
 }
 function reset(){epoch++;content.replaceChildren();refresh.disabled=false;status.textContent="身份已切换，请重新读取。";}
 window.addEventListener("gucc:creator-context-changed",reset);window.addEventListener("storage",e=>{if(e.key==="gameup_session_v5")reset()});
 root.addEventListener("toggle",()=>{if(root.open&&!content.childElementCount)void run()});
}
makePanel(creation,"复盘经验库 · 选择已确认经验",async(content,status,identity,current)=>{
 const result=await api("acceptedLearnings",{},identity);if(!current())return;
 const rows=(Array.isArray(result.learnings)?result.learnings:[]).filter(x=>x.status==="ACCEPTED"&&x.learning_id&&x.performance_report_id);
 status.textContent=rows.length?"已读取 "+rows.length+" 条人工接受的经验。请选择本期适用项，不会自动修改 Prompt。":"尚无人工接受的复盘经验。";
 const chosen=new Set();
 for(const row of rows){const label=el("label"),check=el("input");label.className="nexus-learning-choice";check.type="checkbox";check.addEventListener("change",()=>{if(check.checked)chosen.add(row.learning_id);else chosen.delete(row.learning_id);copy.disabled=!chosen.size});const span=el("span",row.category+" · "+row.learning_key+"｜来源项目："+row.project_id);const p=el("p",proposalText(row.proposal));label.append(check,span,p);content.append(label);}
 const copy=button("复制所选经验至创作 Prompt",async()=>{
  if(!current())return;
  const selected=rows.filter(x=>chosen.has(x.learning_id));
  if(!selected.length)return;
  const note="【已人工确认的历史复盘经验】仅作为本期参考，检查适用性；不得覆盖当前证据、规则或已锁定成果。\n"+selected.map(x=>"- "+x.category+"｜"+x.learning_key+"｜来源："+x.project_id+" / "+x.performance_report_id+"\n"+format(x.proposal)).join("\n");
  try{await navigator.clipboard.writeText(note);if(current())status.textContent="已复制 "+selected.length+" 条经验；请附加到本期 Prompt。";}catch{if(current())status.textContent="复制失败，请手动选择经验正文。";}
 });copy.disabled=true;if(rows.length)content.append(copy);
});
makePanel(review,"复盘经验提案 · 人工审核",async(content,status,identity,current,reload)=>{
 const {projectId,videoId}=ctx();if(!projectId||!videoId)throw Error("请先选择正式项目与视频");
 const data=await api("getProject",{projectId},identity);if(!current())return;
 if(data.project?.project_id!==projectId)throw Error("云端项目身份不一致");
 const pubs=new Set((data.publications||[]).filter(p=>p.video_id===videoId&&p.status==="PUBLISHED").map(p=>p.publication_id));
 const reports=(data.performanceReports||[]).filter(r=>r.project_id===projectId&&pubs.has(r.publication_id));
 const ids=new Set(reports.map(r=>r.performance_report_id));
 const rows=(data.learnings||[]).filter(r=>r.project_id===projectId&&ids.has(r.performance_report_id));
 status.textContent=reports.length?"本视频 "+reports.length+" 份正式复盘报告；"+rows.length+" 条经验提案。":"尚无本视频正式发布对应的云端复盘报告，请先在发布控制台同步真实数据。";
 for(const row of rows){
  const card=el("article");card.className="nexus-learning-card";card.dataset.status=row.status;card.append(el("strong",row.category+" · "+row.status),el("p",proposalText(row.proposal)));
  if(row.status==="PROPOSED")for(const [decision,label] of [["ACCEPTED","接受经验"],["REJECTED","拒绝经验"]])card.append(button(label,async()=>{
   if(!current()||!confirm("确认"+label+"？"))return;const controls=[...card.querySelectorAll("button")];controls.forEach(b=>b.disabled=true);
   try{await api("reviewLearning",{learningId:row.learning_id,decision,source:"human_ui",humanConfirmed:true,reviewNote:"GUCC Nexus 人工复盘审核"},identity);if(current())await reload();}
   catch(e){if(current()){status.textContent=e.message;controls.forEach(b=>b.disabled=false);}}
  }));content.append(card);
 }
 if(!reports.length)return;
 const form=el("form");form.className="nexus-learning-form";
 const select=el("select");for(const r of reports){const option=el("option",r.report_key+" · "+(r.metrics_captured_through||""));option.value=r.performance_report_id;select.append(option)}
 const category=el("select");for(const c of ["选题","开头","结构","封面","节奏","发布","其他"]){const o=el("option",c);o.value=c;category.append(o)}
 const evidence=el("textarea");evidence.required=true;evidence.maxLength=2000;evidence.placeholder="观察证据（指标、样本、局限）";evidence.setAttribute("aria-label","观察证据");
 const proposal=el("textarea");proposal.required=true;proposal.maxLength=2000;proposal.placeholder="建议下期验证的具体做法";proposal.setAttribute("aria-label","经验提案");
 select.setAttribute("aria-label","关联正式复盘报告");category.setAttribute("aria-label","经验类别");
 const submit=el("button","保存待审核经验");submit.type="submit";submit.className="button primary";
 const field=(name,input)=>{const label=el("label");label.append(el("span",name),input);return label};form.append(el("strong","从真实报告提出经验"),field("关联正式复盘报告",select),field("经验类别",category),field("观察证据",evidence),field("经验提案",proposal),submit);content.append(form);
 let requestId="";
 form.addEventListener("submit",async e=>{e.preventDefault();if(!current()||submit.disabled||!ids.has(select.value)||!evidence.value.trim()||!proposal.value.trim())return;
  submit.disabled=true;requestId||=crypto.randomUUID();
  try{await api("saveLearningProposal",{projectId,performanceReportId:select.value,learningKey:"NEXUS:"+requestId,category:category.value,proposal:{evidence:evidence.value.trim(),recommendation:proposal.value.trim()}},identity);if(current())await reload();}
  catch(err){if(current()){status.textContent=err.message;submit.disabled=false;}}
 });
});
