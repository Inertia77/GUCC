import {callApi,loadDbGameOptions} from '../command-center/src/api.js';
import {isLoggedIn} from '../command-center/src/auth.js';
import {composePrompt,entityCapabilities,formalCapabilities,uuid,validateContext} from './compose.mjs';
const $=id=>document.getElementById(id),q=new URLSearchParams(location.search);
let docs=[],games=[],bound=null,generation=0,ready=false,copying=false;
const cap=$('aiCapability'),game=$('aiGame'),out=$('aiOutput'),copy=$('aiCopy'),open=$('aiOpenChat'),status=$('aiStatus'),context=$('aiContext'),archive=$('aiArchive'),subject=$('aiSubject');
const matchGame=code=>games.find(g=>[g.game_code,g.game_code_full,g.game_title].includes(code));
function defaultArchive(){archive.value=formalCapabilities.has(cap.value)&&cap.value!=='game.personal_build'&&$('aiDepth').value!=='快速'?'formal':'answer_only';}
function render(){
 out.value='';copy.disabled=open.disabled=true;$('aiCopyStatus').textContent='';$('aiVersions').textContent='';
 archive.disabled=!ready||!formalCapabilities.has(cap.value);if(archive.disabled)archive.value='answer_only';
 if(!ready)return;
 try{
  const g=matchGame(game.value),current=bound?.entity||null;
  if(bound&&(!g||bound.game.code!==g.game_code))throw Error('当前游戏与研究实体不一致');
  const res=bound?.resources||[];
  context.textContent=current?current.name+' · '+bound.game.title+' · '+res.length+' 条既有关联'+(current.members?' · '+current.members.map(m=>m.name).join(' / '):'')+(current.build_guides?' · '+current.build_guides.length+' 份既有养成指南':''):'自由研究 · 自行输入对象或问题；执行时识别真实身份。';
  $('aiBoundLinks').replaceChildren();
  for(const r of res.filter(r=>['notion_analysis','notion_persona','notion_build'].includes(r.relation_type))){
   if(typeof r.url!=='string'||!/^https:\/\/(?:www\.notion\.so|notion\.so|app\.notion\.com|notion\.com)\//i.test(r.url))continue;
   const a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=(r.relation_type==='notion_persona'?'人物':r.relation_type==='notion_build'?'养成':'解析')+'主档案 ↗';$('aiBoundLinks').append(a);
  }
  out.value=composePrompt(docs,cap.value,{game:g?{code:g.game_code,title:g.game_title,tier:g.play_tier,kind:g.game_kind}:null,entity:current,resources:res,subject:current?null:subject.value,depth:$('aiDepth').value,archiveMode:archive.value,extra:$('aiExtra').value});
  $('aiVersions').textContent='正式能力 v'+docs.find(d=>d.key===cap.value).version+' · '+(archive.value==='formal'?'正式归档':'只读研究')+' · 区服与当前版本执行时核验';
  copy.disabled=open.disabled=copying;
 }catch(e){context.textContent=e.message;}
}
async function load(){
 const run=++generation;ready=false;docs=[];games=[];bound=null;cap.disabled=game.disabled=subject.disabled=true;$('aiBoundLinks').replaceChildren();$('aiChatPanel').hidden=true;render();status.textContent='读取现行规范与游戏目录…';$('aiLogin').hidden=true;
 try{
  if(!isLoggedIn())throw Error('请先登录 GUCC DB');
  const [catalog,live]=await Promise.all([callApi('nexusAiCatalog',{}),loadDbGameOptions()]);
  if(run!==generation)return;
  if(catalog?.mode!=='active_research'||!Array.isArray(catalog.documents)||!catalog.documents.length||!catalog.documents.some(d=>d.key==='game.archive')||!catalog.documents.some(d=>d.key==='game.research_quality'))throw Error('统一研究规范尚未部署或目录不完整');
  docs=catalog.documents;games=live;
  const legacy=q.get('character'),id=q.get('entity')||legacy,type=q.get('type')||(legacy?'character':null);
  if(id||type){if(!uuid(id)||!entityCapabilities[type])throw Error('研究对象身份无效');const loaded=validateContext(await callApi('nexusResearchContext',{entity_type:type,entity_id:id}),type,id);if(run!==generation)return;bound=loaded;if(!matchGame(bound.game.code))throw Error('研究对象不在实时游戏目录');}
  const choices=docs.filter(d=>d.kind==='capability'&&(!bound||entityCapabilities[bound.entity.type].includes(d.key)));
  if(!choices.length)throw Error('研究能力不完整');
  cap.replaceChildren(...choices.map(d=>new Option(d.title,d.key)));
  game.replaceChildren(new Option('选择游戏（非游戏任务可留空）',''),...games.map(g=>new Option(g.game_title,g.game_code)));
  const requestedCap=q.get('cap');if(requestedCap&&!choices.some(d=>d.key===requestedCap))throw Error('请求的能力与研究对象不匹配');
  cap.value=requestedCap||(bound?entityCapabilities[bound.entity.type][0]:choices.some(d=>d.key==='game.character')?'game.character':choices[0].key);
  const requestedGame=bound?.game.code||q.get('game');game.value=matchGame(requestedGame)?.game_code||'';
  if(requestedGame&&!game.value)throw Error('请求的游戏已不在现行研究范围');
  cap.disabled=false;game.disabled=!!bound;subject.disabled=!!bound;subject.value=bound?.entity.name||'';$('aiSubjectLabel').hidden=!!bound;ready=true;defaultArchive();void loadChats();
  status.textContent='现行研究规范 · '+docs.length+' 项规则与能力 · '+catalog.archive_count+' 项归档 · 不依赖旧 Project';render();
 }catch(e){if(run!==generation)return;ready=false;status.textContent='无法读取：'+e.message;$('aiLogin').hidden=isLoggedIn();render();}
}
for(const id of ['aiCapability','aiGame','aiDepth','aiExtra','aiSubject','aiArchive'])$(id).addEventListener(['aiExtra','aiSubject'].includes(id)?'input':'change',()=>{if(id==='aiCapability'||id==='aiDepth')defaultArchive();render();});
$('aiRefresh').addEventListener('click',load);
async function handoff(launch){
 if(!ready||!out.value||copying)return;
 const prompt=out.value,run=generation;let tab=null;copying=true;copy.disabled=open.disabled=true;
 try{
  if(launch){tab=window.open('about:blank','_blank');if(tab)tab.opener=null;}
  await navigator.clipboard.writeText(prompt);
  if(run!==generation||out.value!==prompt){if(tab)tab.close();throw Error('研究指令已变化，请重新复制');}
  if(tab){tab.location.replace('https://chatgpt.com/');$('aiCopyStatus').textContent='已复制并打开 ChatGPT；粘贴并发送即可执行。';}
  else $('aiCopyStatus').textContent=launch?'已复制；弹窗被拦截，请使用「仅打开 ChatGPT」。':'已复制完整研究指令。';
 }catch(e){if(tab)try{tab.close();}catch{};$('aiCopyStatus').textContent='未完成交接：'+e.message+'。请手动复制并打开 ChatGPT。';out.focus();out.select();}
 finally{copying=false;copy.disabled=open.disabled=!ready||!out.value;}
}
copy.addEventListener('click',()=>void handoff(false));open.addEventListener('click',()=>void handoff(true));load();

const chatUrl=/^https:\/\/chatgpt\.com\/(?:g\/g-p-[a-f0-9]{32}\/)?c\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let chatBusy=false;
function chatRequest(){return {entity_type:bound.entity.type,entity_id:bound.entity.id};}
function showChats(data,req){if(data?.entity_type!==req.entity_type||data.entity_id!==req.entity_id||!Array.isArray(data.links))throw Error('研究会话回读异常');const list=$('aiChats');list.replaceChildren();for(const x of data.links){if(!uuid(x.id)||!chatUrl.test(x.url)||typeof x.title!=='string')throw Error('研究会话身份异常');const row=document.createElement('div'),a=document.createElement('a'),b=document.createElement('button');row.className='ai-chat-row';a.href=x.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=x.title+' ↗';b.type='button';b.textContent='解除关联';b.addEventListener('click',()=>{if(confirm('只解除 GUCC 链接，不删除原 ChatGPT 会话。确定？'))void changeChat('remove',{id:x.id});});row.append(a,b);list.append(row);}if(!data.links.length)list.textContent='尚未关联研究 Chat。';}
async function loadChats(){if(!bound||!ready)return;const req=chatRequest(),run=generation;$('aiChatPanel').hidden=false;$('aiChatStatus').textContent='读取已有研究会话…';$('aiChats').replaceChildren();$('aiChatAdd').disabled=true;try{const data=await callApi('nexusResearchChats',req);if(run!==generation)return;showChats(data,req);$('aiChatStatus').textContent='只保存私人会话链接，不读取聊天内容。';$('aiChatAdd').disabled=false;}catch(e){if(run===generation)$('aiChatStatus').textContent='无法读取：'+e.message;}}
async function changeChat(operation,extra){if(!bound||!ready||chatBusy)return;const req=chatRequest(),run=generation;chatBusy=true;$('aiChatAdd').disabled=true;try{const result=await callApi('nexusResearchChats',{...req,operation,...extra});const data=await callApi('nexusResearchChats',req);if(run!==generation)return;if(!uuid(result?.id)||!Array.isArray(data?.links)||data.links.some(x=>x.id===result.id)!==(operation==='add'))throw Error('关联回读不一致');showChats(data,req);$('aiChatStatus').textContent=operation==='add'?'已关联并回读确认。':'已解除关联，原 Chat 保留。';if(operation==='add'){$('aiChatUrl').value='';$('aiChatTitle').value='';}}catch(e){if(run===generation)$('aiChatStatus').textContent='未确认操作：'+e.message;}finally{chatBusy=false;if(run===generation)$('aiChatAdd').disabled=false;}}
$('aiChatAdd').addEventListener('click',()=>{const link=$('aiChatUrl').value.trim(),title=$('aiChatTitle').value.trim();if(!chatUrl.test(link)||!title){$('aiChatStatus').textContent='请输入会话标题和完整的私人 ChatGPT 会话链接（不含参数、分享链接或 Project 主页）。';return;}void changeChat('add',{title,chat_url:link});});
