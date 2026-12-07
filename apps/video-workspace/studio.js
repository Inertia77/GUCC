/* Local prompt working surface. The selected task is never executed here. */
(function(){'use strict';
const P=window.CreatorPrompts,S=window.GuccCreatorSix,$=id=>document.getElementById(id),KEY='gucc_creator_prompt_v6';
const SCOPED_KEY='gucc_creator_studio_scoped_drafts_v1';
const drafts=()=>{try{return JSON.parse(localStorage.getItem(SCOPED_KEY)||'{}');}catch{return {};}};
const draftKey=(p,v)=>JSON.stringify([p||'',v||'']);
const defaults={projectId:'',videoId:'',context:{route:'mechanism',format:'long',title:'',game:'',server:'',version:'',duration:'',notes:'',voiceMode:'human',authorQuestion:'',authorContribution:'',audienceQuestion:'',coreThesis:''},stage:'research',task:'brief',mode:'Chat',part:0,viewMode:'simple',simpleTask:'script'};
let state=structuredClone(defaults),storageOK=true,importedSource=null,toastTimer;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4000);}
function save(){
 try{
  const record={...state,version:P.VERSION,importedSource},next=drafts();
  next[draftKey(state.projectId,state.videoId)]=record;
  // Both independent and linked drafts survive switching; no cloud write here.
  localStorage.setItem(SCOPED_KEY,JSON.stringify(next));
  localStorage.setItem(KEY,JSON.stringify(record));
  $('saveStatus').textContent=state.projectId?'本项目草稿已保存在此浏览器':'已存本浏览器独立草稿';storageOK=true;return true;
 }catch{storageOK=false;$('saveStatus').textContent='保存失败 · 切换前请导出备份';return false;}
}
function cleanContext(input){const c={...defaults.context};for(const k of Object.keys(c))if(typeof input?.[k]==='string')c[k]=input[k].slice(0,k==='notes'?60000:1000);if(!P.ROUTES.some(r=>r.id===c.route))c.route='mechanism';if(!['long','short'].includes(c.format))c.format='long';if(!['human','ai'].includes(c.voiceMode))c.voiceMode='human';return c;}
function restore(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s){state.projectId=typeof s.projectId==='string'?s.projectId:'';state.videoId=typeof s.videoId==='string'?s.videoId:'';state.context=cleanContext(s.context);state.stage=P.STAGES.some(x=>x.id===s.stage)?s.stage:s.stage==='utility'?'utility':'research';state.task=P.tasks.some(x=>x.id===s.task)?s.task:'brief';state.mode=typeof s.mode==='string'?s.mode:'Chat';state.part=Number.isInteger(s.part)?s.part:0;state.viewMode=s.viewMode==='advanced'?'advanced':'simple';state.simpleTask=S.ITEMS.some(x=>x.id===s.simpleTask)?s.simpleTask:'script';importedSource=s.importedSource||null;}}catch{storageOK=false;}
 const hash=decodeURIComponent(location.hash.slice(1));if(P.tasks.some(t=>t.id===hash)){state.viewMode='advanced';if(state.task!==hash){state.task=hash;state.mode=P.task(hash).modes[0];state.part=0;}state.stage=P.task(hash).stage;}
 const q=new URLSearchParams(location.search);if(P.ROUTES.some(x=>x.id===q.get('type')))state.context.route=q.get('type');
 const t=P.task(state.task);if(!t.modes.includes(state.mode))state.mode=t.modes[0];state.stage=t.stage;state.part=Math.max(0,Math.min(state.part,P.parts(t.id,state.mode).length-1));}
function button(text,handler,cls=''){const el=document.createElement('button');el.type='button';el.className=cls;el.textContent=text;el.addEventListener('click',handler);return el;}
function initFields(){for(const r of P.ROUTES){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;$('routeSelect').append(o);}const bindings={routeSelect:'route',formatSelect:'format',titleInput:'title',gameInput:'game',serverInput:'server',versionInput:'version',durationInput:'duration',notesInput:'notes'};
 for(const [id,key]of Object.entries(bindings)){$(id).value=state.context[key];$(id).addEventListener(['SELECT'].includes($(id).tagName)?'change':'input',()=>{state.context[key]=$(id).value;save();renderRoute();renderPrompt();});}}
function renderRoute(){const r=P.route(state.context.route);$('routeChip').textContent=r.name;$('routeHint').textContent=r.hint+(state.context.format==='short'?' · 单问题短流程':'');}
function renderStages(){$('stageNav').replaceChildren();for(const s of P.STAGES){const b=button('',()=>{state.stage=s.id;state.task=P.tasks.find(t=>t.stage===s.id).id;state.part=0;$('searchInput').value='';if(!P.task(state.task).modes.includes(state.mode))state.mode=P.task(state.task).modes[0];render();save();},'stage-button'+(s.id===state.stage?' active':''));b.setAttribute('aria-pressed',String(s.id===state.stage));const n=document.createElement('b');n.textContent=s.no;const title=document.createElement('span');title.textContent=s.name;const count=document.createElement('small');count.textContent=P.tasks.filter(x=>x.stage===s.id&&!x.optional).length;b.append(n,title,count);$('stageNav').append(b);}}
const blurbs={brief:'判断信息增量，再整理本期边界。',discovery:'从观众问题找到可核实的官方原始资料。',ingest:'下载、探测、转码一次完成，保留 Master 映射。',recording:'只拍能解决当前证据缺口的真实内容。',analysis:'实际视听解析后，形成可追溯的研究结论。',outline:'确定本期真正要讲清楚的问题和结构。',script:'写出真人愿意讲、观众听得懂的完整稿。',audit:'分别审事实、价值和表达，再按差异修订。',read:'按真人录音或剪映 AI 朗读模式，准备不会读错的正式朗读输入。',align:'时间听最终音频，文字用锁定稿。',visualplan:'每段看什么、缺什么、怎样最少补齐。',visualpack:'交可播放镜头，静态图不能冒充动画包。',sound:'围绕同一时间线设计并制作音乐与提示音。',cover:'角色身份清楚，一条信息吸引点击。',organise:'保留素材与描述文件的关系，路径可定位。',blueprint:'把镜头和声音判断写清楚，再交执行器。',render:'严格按蓝图输出静音画面与背景声。',assemble:'四件套同 00:00 对齐，听感调整后导出。',qc:'按需要检查指定问题，不是默认必经阶段。',publish:'核实当前规则，交可直接复制的六平台文案。',retrospective:'依据真实点击、观看、互动和涨粉给改法。',compiler:'把本轮自然语言需求编成独立任务。'};
function filtered(){const q=$('searchInput').value.trim().toLowerCase();return P.tasks.filter(t=>q?(/^[0-9]+[a-z]?$/i.test(q)?t.old.some(x=>x.toLowerCase()===q):(t.name+' '+t.old.join(' ')+' '+t.inputs+' '+t.outputs+' '+(blurbs[t.id]||'')).toLowerCase().includes(q)):t.stage===state.stage);}
function revealActive(){const list=$('taskList'),active=list.querySelector('.active');if(!active||!matchMedia('(max-width:700px)').matches)return;const left=active.getBoundingClientRect().left-list.getBoundingClientRect().left+list.scrollLeft;list.scrollLeft=Math.max(0,left);}
function choose(id){state.task=id;state.stage=P.task(id).stage;state.part=0;state.mode=P.task(id).modes[0];history.replaceState(null,'','#'+id);render();save();}
function renderTasks(){const list=filtered(),s=P.STAGES.find(x=>x.id===state.stage);$('stageNo').textContent=$('searchInput').value.trim()?'SEARCH':s?`STAGE ${s.no}`:'UTILITY';$('stageTitle').textContent=$('searchInput').value.trim()?'搜索结果':s?.name||'自定义任务';$('taskCount').textContent=list.length;$('taskList').replaceChildren();
 for(const t of list){const b=button('',()=>choose(t.id),'task-card'+(t.id===state.task?' active':''));b.setAttribute('aria-pressed',String(t.id===state.task));const meta=document.createElement('span');meta.className='card-meta';const no=document.createElement('span');no.textContent=t.optional?'可选 · '+t.old.join(' + '):t.old.join(' + ');const env=document.createElement('span');env.textContent=t.modes[0];meta.append(no,env);const name=document.createElement('strong');name.textContent=t.name;const note=document.createElement('span');note.className='card-note';note.textContent=blurbs[t.id];b.append(meta,name,note);$('taskList').append(b);}
 if(!list.length){const p=document.createElement('p');p.className='empty-results';p.textContent='没有匹配任务。试试原编号或“字幕”“人物”等关键词。';$('taskList').append(p);}requestAnimationFrame(revealActive);}
function promptIdentity(text){return state.projectId?`【GUCC 统一创作身份】\nPROJECT_ID: ${state.projectId}\nVIDEO_ID: ${state.videoId||'项目资料'}\n\n${text}`:text;}
function renderPrompt(){if(state.viewMode==='simple'){renderSixPrompt();return;}const t=P.task(state.task),ps=P.parts(t.id,state.mode);state.part=Math.min(Math.max(0,state.part),ps.length-1);const p=ps[state.part]||ps[0];$('taskTitle').textContent=t.name;$('taskMeta').textContent=`${t.optional?'OPTIONAL · ':''}原 ${t.old.join(' + ')} · ${P.route(state.context.route).name}`;$('modeBadge').textContent=state.mode;$('taskPurpose').textContent=blurbs[t.id];$('modeTabs').replaceChildren();
 for(const m of t.modes){const hasChatParts=Boolean(t.fallback&&t.fallback.length>1);const chatLabel=m==='Chat'&&hasChatParts?(t.modes[0]==='Chat'?'Chat 分步':'Chat 备用'):m;const b=button(chatLabel,()=>{state.mode=m;state.part=0;renderPrompt();save();},state.mode===m?'active':'');b.setAttribute('aria-pressed',String(state.mode===m));$('modeTabs').append(b);}
 const voiceRow=$('voiceModeRow'),voiceTabs=$('voiceModeTabs');voiceRow.hidden=t.id!=='read';voiceTabs.replaceChildren();if(t.id==='read'){for(const [value,label] of [['human','真人录音'],['ai','剪映 AI 朗读']]){const b=button(label,()=>{state.context.voiceMode=value;renderPrompt();save();},state.context.voiceMode===value?'active':'');b.setAttribute('aria-pressed',String(state.context.voiceMode===value));voiceTabs.append(b);}}
 const fallback=state.mode==='Chat'&&Boolean(t.fallback&&t.fallback.length>1);const fallbackLabel=t.modes[0]==='Chat'?'Chat 分步':'Chat 备用';$('fallbackNotice').hidden=!fallback;$('fallbackNotice').textContent=`${fallbackLabel}共 ${ps.length} 步。每次只复制当前一条，同一 Chat 直接沿用上一子步骤产物；只有真实需要本地执行时才运行脚本并把结果接回当前 Chat。`;$('partTabs').hidden=!fallback;$('partTabs').replaceChildren();
 if(fallback)for(const p of ps){const b=button(`${p.index+1}. ${p.name}`,()=>{state.part=p.index;renderPrompt();save();},state.part===p.index?'active':'');b.setAttribute('aria-pressed',String(state.part===p.index));$('partTabs').append(b);}
 $('taskInputs').textContent=p.inputs||t.inputs;$('taskOutputs').textContent=p.outputs||t.outputs;$('ioHint').textContent=fallback?`当前 ${p.index+1}/${ps.length}：只需本子步骤输入`:'同一 Chat 已有内容直接沿用；仅关键缺项补充';$('promptText').value=promptIdentity(P.build(t.id,state.context,state.mode,state.part));$('promptLength').textContent=$('promptText').value.length.toLocaleString()+' 字';$('nextPartButton').hidden=!(fallback&&state.part<ps.length-1);$('handoffNote').textContent=fallback?`当前 ${state.part+1}/${ps.length}：${ps[state.part].name}。切换步骤只切换 Prompt，不会执行任务。`:'本条可独立复制。Work／Codex 的合并工作只限这项任务，不会自动越过下一个确认或交接点。';$('coverAssistant').hidden=!/COVER_DESIGN|cover|封面/i.test([t.id,t.name,t.output].join(' '));}

function renderSixNav(){
 const nav=$('sixNavList');nav.replaceChildren();
 for(const item of S.ITEMS){
  const b=button('',()=>{state.simpleTask=item.id;renderSixNav();renderPrompt();save();},'six-step'+(item.id===state.simpleTask?' active':''));
  b.setAttribute('aria-pressed',String(item.id===state.simpleTask));
  const num=document.createElement('span');num.className='six-number';num.textContent=item.no;
  const body=document.createElement('span');body.className='six-step-copy';const title=document.createElement('strong');title.textContent=item.name;
  const note=document.createElement('small');note.textContent=item.tag;body.append(title,note);b.append(num,body);nav.append(b);
 }
}
function renderSixPrompt(){
 const item=S.get(state.simpleTask),ctx={...state.context};
 $('taskTitle').textContent=item.name;
 $('taskMeta').textContent='本期核心交付 · '+item.no+' / 06 · '+P.route(ctx.route).name;
 $('modeBadge').textContent='AI 自主执行';
 $('taskPurpose').textContent=item.tag+' · 不要求额外的独立中间报告';
 $('modeTabs').replaceChildren();
 $('modeTabs').parentElement.hidden=true;
 $('voiceModeRow').hidden=true;
 $('fallbackNotice').hidden=true;
 $('partTabs').hidden=true;
 $('taskInputs').textContent=item.needs;
 $('taskOutputs').textContent=item.output;
 $('ioHint').textContent='同一 Chat 复用已有信息；缺关键文件时才补';
 $('promptText').value=promptIdentity(S.build(item.id,ctx));
 $('promptLength').textContent=$('promptText').value.length.toLocaleString()+' 字';
 $('nextPartButton').hidden=true;
 $('handoffNote').textContent='只交这一项正式成果。AI 可自主研究、实施、检查与修订；缺少必要真实素材时如实说明。';
 $('coverAssistant').hidden=item.id!=='cover';
}
function applyViewMode(){
 const simple=state.viewMode==='simple';
 $('creatorWorkspace').classList.toggle('six-mode',simple);
 $('simpleIntro').hidden=true;
 $('simpleModeButton').classList.toggle('active',simple);
 $('advancedModeButton').classList.toggle('active',!simple);
 $('simpleModeButton').setAttribute('aria-pressed',String(simple));
 $('advancedModeButton').setAttribute('aria-pressed',String(!simple));
 if(!simple)$('modeTabs').parentElement.hidden=false;
}
function switchView(view){
 if(view==='simple'&&P.tasks.some(t=>t.id===decodeURIComponent(location.hash.slice(1))))history.replaceState(null,'',location.pathname+location.search);
 state.viewMode=view;
 render();save();
}

function render(){renderRoute();renderStages();renderTasks();renderSixNav();renderPrompt();applyViewMode();
 const item=state.viewMode==="simple"?S.get(state.simpleTask):P.task(state.task);
 const aboutCover=state.viewMode==="simple"?state.simpleTask==="cover":/COVER_DESIGN|cover|封面/i.test([item?.id,item?.name,item?.output].join(" "));
 $('coverAssistant').hidden=!aboutCover;
}
function download(name,text){const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function safeName(name){return String(name||'创作工作台').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,90);}
async function copy(){const text=$('promptText').value;try{await navigator.clipboard.writeText(text);toast('已复制当前完整 Prompt');}catch{$('promptText').focus();$('promptText').select();let ok=false;try{ok=document.execCommand('copy');}catch{}toast(ok?'已复制当前完整 Prompt':'已选中完整 Prompt，请手动复制');}}
function normalizeRoute(v){const str=String(v||'').toLowerCase();const matched=P.ROUTES.find(r=>str===r.id||str===r.name);if(matched)return matched.id;for(const [test,id]of [[/人物|剧情|story|lore/,'story'],[/创意|整活|creative/,'creative'],[/复刻|rerun/,'rerun'],[/前瞻|preview/,'preview'],[/抽卡|决策|decision/,'decision'],[/排轴|实战|rotation/,'rotation'],[/攻略|guide/,'guide'],[/机制|mechanism/,'mechanism']])if(test.test(str))return id;return state.context.route;}
function mdValue(text,key){const m=text.match(new RegExp('(?:^|\\n)\\s*(?:[-*]\\s*)?(?:\\*\\*)?'+key+'(?:\\*\\*)?\\s*[:：=]\\s*([^\\n]+)','i'));return m?m[1].replace(/^`|`$/g,'').trim():'';}
function importedContext(raw,text=''){if(text){return {title:mdValue(text,'PROJECT_NAME')||mdValue(text,'PROJECT_ID'),game:mdValue(text,'GAME'),server:mdValue(text,'SERVER'),version:[mdValue(text,'VERSION'),mdValue(text,'DATA_CUTOFF')].filter(Boolean).join(' / '),route:normalizeRoute(mdValue(text,'PRODUCT_TYPE')),format:/short|短/i.test(mdValue(text,'FORMAT')||mdValue(text,'TARGET_FORMAT'))?'short':'long',duration:mdValue(text,'DURATION'),notes:text,voiceMode:'human'};}
 const d=raw.context||raw.data||raw.projectData||raw.workspace||raw;return {title:d.title||d.projectTitle||d.projectName||'',game:d.game||'',server:d.server||'',version:d.version||'',route:normalizeRoute(d.route||d.type||d.productType),format:d.format==='short'||/短|short/i.test(d.type||'')?'short':'long',duration:d.duration||'',notes:d.notes||[d.coreQuestion,d.coreConclusion,d.officialInfo,d.evidenceLocker].filter(Boolean).join('\n\n'),voiceMode:d.voiceMode==='ai'?'ai':'human'};}
async function importFile(file){if(!file)return;if(file.size>2*1024*1024){toast('请导入 2MB 以内的项目文本或草稿');return;}try{const text=await file.text();const isJSON=file.name.toLowerCase().endsWith('.json');let raw=null;if(isJSON){raw=JSON.parse(text);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('不是项目对象');if(!(raw.context||raw.data||raw.projectData||raw.workspace||raw.projectTitle||raw.projectName))throw new Error('找不到项目字段');}else if(!/PROJECT_ID|PROJECT_NAME|PRODUCT_TYPE|GAME\s*[:：]/i.test(text))throw new Error('请提供含项目字段的 VIDEO_CONTRACT.md');
 const c=importedContext(raw,isJSON?'':text);state.context=cleanContext(c);importedSource={filename:file.name,content:raw||text};for(const [id,key]of Object.entries({routeSelect:'route',formatSelect:'format',titleInput:'title',gameInput:'game',serverInput:'server',versionInput:'version',durationInput:'duration',notesInput:'notes'}))$(id).value=state.context[key];$('contextFields').hidden=false;$('contextToggle').setAttribute('aria-expanded','true');render();save();toast('已导入项目输入；原文件内容保留在导出草稿中');}catch(e){toast('导入失败：'+e.message);}finally{$('importFile').value='';}}
function openDialog(id){$(id).showModal();}for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>b.closest('dialog').close());
restore();initFields();render();$('simpleModeButton').addEventListener('click',()=>switchView('simple'));$('advancedModeButton').addEventListener('click',()=>switchView('advanced'));$('saveStatus').textContent=storageOK?'仅本浏览器草稿':'无法保存 · 请导出草稿';
$('contextToggle').addEventListener('click',()=>{const show=$('contextFields').hidden;$('contextFields').hidden=!show;$('contextToggle').setAttribute('aria-expanded',String(show));});$('searchInput').addEventListener('input',renderTasks);$('copyButton').addEventListener('click',copy);$('copyTopButton').addEventListener('click',copy);$('nextPartButton').addEventListener('click',()=>{state.part++;renderPrompt();save();$('partTabs').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});});$('compilerButton').addEventListener('click',()=>{$('searchInput').value='';choose('compiler');});
$('downloadButton').addEventListener('click',()=>download(`${safeName(state.context.title)}_${state.viewMode==='simple'?state.simpleTask:state.task}_${state.viewMode==='simple'?'六项成果':state.mode}_${state.part+1}.md`,$('promptText').value));$('exportButton').addEventListener('click',()=>download(`${safeName(state.context.title)}_工作台草稿.json`,JSON.stringify({...state,version:P.VERSION,importedSource},null,2)));$('importButton').addEventListener('click',()=>$('importFile').click());$('importFile').addEventListener('change',()=>importFile($('importFile').files[0]));$('helpButton').addEventListener('click',()=>openDialog('helpDialog'));
$('mappingButton').addEventListener('click',()=>{$('mappingBody').replaceChildren();for(const t of P.tasks){const tr=document.createElement('tr');for(const text of [t.old.join(' + '),t.name,t.fallback&&t.fallback.length>1?`${t.fallback.length} 条独立 Prompt`:'一条完成']){const td=document.createElement('td');td.textContent=text;tr.append(td);}$('mappingBody').append(tr);}openDialog('mappingDialog');});
window.addEventListener('hashchange',()=>{const id=decodeURIComponent(location.hash.slice(1));if(P.tasks.some(x=>x.id===id))choose(id);});
window.addEventListener('resize',revealActive,{passive:true});
let pendingOutcomeSelection=null;
function applyOutcomeSelection(){
 const task=pendingOutcomeSelection,active=window.GuccCreatorWorkspace?.context?.();
 if(!task||state.projectId!==task.projectId||state.videoId!==task.videoId)return;
 if(active?.projectId!==task.projectId||active?.videoId!==task.videoId)return;
 pendingOutcomeSelection=null;state.viewMode='simple';state.simpleTask=task.key;render();save();
 parent.postMessage({type:'gucc:studio-outcome-selected',...task},location.origin);
}
if(parent!==window&&new URLSearchParams(location.search).get('embedded')==='1'){
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='gucc:studio-select-outcome')return;
  const {projectId,videoId,key}=event.data;
  if(typeof projectId!=='string'||!projectId||typeof videoId!=='string'||!videoId||!S.ITEMS.some(item=>item.id===key))return;
  pendingOutcomeSelection={projectId,videoId,key};applyOutcomeSelection();
 });
 window.addEventListener('gucc:workspace-ready',applyOutcomeSelection);
 window.addEventListener('gucc:creator-context-changed',()=>queueMicrotask(applyOutcomeSelection));
}
function applyCreatorContext({ctx,project,video,automatic=false}){
 if(!save())return false;
 const existing=drafts()[draftKey(ctx.projectId,ctx.videoId)];
 if(existing&&typeof existing==='object'&&existing.context){
  state={...structuredClone(defaults),...existing,projectId:ctx.projectId,videoId:ctx.videoId,context:cleanContext(existing.context)};
 }else{
  state={...structuredClone(defaults),projectId:ctx.projectId,videoId:ctx.videoId,viewMode:'simple',
   context:cleanContext({game:project?.game||'',version:project?.version||'',title:video?.name||project?.name||'',server:'',route:state.context.route,format:state.context.format})};
  importedSource=null;
 }
 if(project?.confirmedContext){
  for(const k of ['authorQuestion','authorContribution','audienceQuestion','coreThesis'])if(!state.context[k])state.context[k]=project.confirmedContext[k]||'';
  if(!state.context.notes)state.context.notes=JSON.stringify(project.confirmedContext,null,2);
 }
 if(existing?.importedSource)importedSource=existing.importedSource;
 for(const [id,k] of Object.entries({routeSelect:'route',formatSelect:'format',titleInput:'title',gameInput:'game',serverInput:'server',versionInput:'version',durationInput:'duration',notesInput:'notes'}))$(id).value=state.context[k];
 render();
 if(!save())return false;
 queueMicrotask(applyOutcomeSelection);
 if(!automatic)toast(ctx.projectId?'已关联项目；在本浏览器独立保存这条视频的 Studio 草稿':'已切换到未关联的本机草稿');
 return true;
}
window.GuccCreatorWorkspaceAdapter={applyContext:applyCreatorContext,currentPrompt:()=>$('promptText').value};
window.CreatorStudio={getState:()=>structuredClone(state),importedContext,cleanContext,switchView};
})();
