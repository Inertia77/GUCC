import {callApi} from '../command-center/src/api.js';
import {uuid,validateContext} from './compose.mjs';

function notionKey(url){
 if(typeof url!=='string'||!/^https:\/\/(?:(?:www\.|app\.)?notion\.(?:com|so)|[\w-]+\.notion\.site)\//i.test(url)||/[\\\s]|[?&#](?:token|session|auth|password|secret|signature|code|access_token)=/i.test(url))return '';
 try{return new URL(url).pathname.replaceAll('-','').match(/([a-f0-9]{32})\/?$/i)?.[1].toLowerCase()||'';}catch{return '';}
}
export function mount(root,type,id){
 if(!uuid(id)||!['character','party','mechanism','version'].includes(type))return;
 root.innerHTML=`<div style="display:grid;min-width:0;gap:.75rem;overflow-wrap:anywhere">
 <strong data-name>研究资料</strong><div data-pages aria-live="polite">读取 Notion…</div>
 <div class="db-related-links"><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">新建 Chat ↗</a></div>
 <div data-chats></div><details><summary>关联已有研究 Chat</summary>
 <div style="display:grid;gap:.5rem;min-width:0;padding-block:.6rem">
 <input data-title aria-label="会话标题" maxlength="160" placeholder="会话标题">
 <input data-url aria-label="私人会话链接" type="url" maxlength="250" placeholder="https://chatgpt.com/c/…">
 <button data-add type="button" disabled>保存会话关联</button></div></details>
 <small data-status aria-live="polite"></small></div>`;
 const bound={entity:{type,id}},ready=true,generation=1;
 const $=key=>root.querySelector('[data-'+({aiChats:'chats',aiChatStatus:'status',aiChatUrl:'url',aiChatTitle:'title',aiChatAdd:'add'})[key]+']');
 const req={entity_type:type,entity_id:id};
 async function pages(){
  const reads=[callApi('nexusResearchContext',req).then(v=>{
   const ctx=validateContext(v,type,id);
   root.querySelector('[data-name]').textContent=ctx.game.title+' · '+ctx.entity.name;
   return ctx.resources;
  })];
  if(type==='character')reads.push(callApi('getCharacterDetail',{id}).then(v=>{
   if(v?.id!==id||!Array.isArray(v.links))throw Error('角色资料未确认');
   return v.links;
  }));
  const results=await Promise.allSettled(reads), links=new Map();
  let partial=results.some(r=>r.status==='rejected');
  for(const r of results.flatMap(x=>x.value||[])){
   const key=notionKey(r.url);
   if(!key){if(r.relation_type?.startsWith('notion'))partial=true;continue;}
   if(!links.has(key)||r.relation_type==='notion_analysis')links.set(key,r);
  }
  const box=root.querySelector('[data-pages]');
  box.textContent=(links.size?'Notion · '+links.size+' 页':partial?'':'暂无 Notion 关联')+(partial?' 部分资料未能核实，请刷新重试。':'');
  const main=r=>r.relation_type==='notion_analysis';
  for(const r of [...links.values()].sort((a,b)=>Number(main(b))-Number(main(a)))){
   const row=document.createElement('div'),a=document.createElement('a'),b=document.createElement('button');
   row.className='db-related-links';row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.4rem';
   a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=(main(r)?'主页 · ':'')+(r.title||'打开 Notion')+' ↗';
   b.type='button';b.textContent='复制链接';
   b.onclick=async()=>{try{await navigator.clipboard.writeText(r.url);b.textContent='已复制';}catch{window.prompt('请手动复制链接',r.url);}};
   row.append(a,b);box.append(row);
  }
 }
const chatUrl=/^https:\/\/chatgpt\.com\/(?:g\/g-p-[a-f0-9]{32}\/)?c\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let chatBusy=false;
function chatRequest(){return {entity_type:bound.entity.type,entity_id:bound.entity.id};}
function showChats(data,req){if(data?.entity_type!==req.entity_type||data.entity_id!==req.entity_id||!Array.isArray(data.links))throw Error('研究会话回读异常');const list=$('aiChats');list.replaceChildren();for(const x of data.links){if(!uuid(x.id)||!chatUrl.test(x.url)||typeof x.title!=='string')throw Error('研究会话身份异常');const row=document.createElement('div'),a=document.createElement('a'),b=document.createElement('button');row.className='db-related-links';a.href=x.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=x.title+' ↗';b.type='button';b.textContent='解除关联';b.addEventListener('click',()=>{if(confirm('只解除 GUCC 链接，不删除原 ChatGPT 会话。确定？'))void changeChat('remove',{id:x.id});});row.append(a,b);list.append(row);}if(!data.links.length)list.textContent='尚未关联研究 Chat。';}
async function loadChats(){if(!bound||!ready)return;const req=chatRequest(),run=generation;$('aiChatStatus').textContent='读取已有研究会话…';$('aiChats').replaceChildren();$('aiChatAdd').disabled=true;try{const data=await callApi('nexusResearchChats',req);if(run!==generation)return;showChats(data,req);$('aiChatStatus').textContent='只保存私人会话链接，不读取聊天内容。';$('aiChatAdd').disabled=false;}catch(e){if(run===generation)$('aiChatStatus').textContent='无法读取：'+e.message;}}
async function changeChat(operation,extra){if(!bound||!ready||chatBusy)return;const req=chatRequest(),run=generation;chatBusy=true;$('aiChatAdd').disabled=true;try{const result=await callApi('nexusResearchChats',{...req,operation,...extra});const data=await callApi('nexusResearchChats',req);if(run!==generation)return;if((operation==='remove'&&result?.id!==extra.id)||(operation==='add'&&!data?.links?.some(x=>x.id===result?.id&&x.url===extra.chat_url))||!uuid(result?.id)||!Array.isArray(data?.links)||data.links.some(x=>x.id===result.id)!==(operation==='add'))throw Error('关联回读不一致');showChats(data,req);$('aiChatStatus').textContent=operation==='add'?'已关联并回读确认。':'已解除关联，原 Chat 保留。';if(operation==='add'){$('aiChatUrl').value='';$('aiChatTitle').value='';}}catch(e){if(run===generation)$('aiChatStatus').textContent='未确认操作：'+e.message;}finally{chatBusy=false;if(run===generation)$('aiChatAdd').disabled=false;}}
$('aiChatAdd').addEventListener('click',()=>{const link=$('aiChatUrl').value.trim(),title=$('aiChatTitle').value.trim();if(!chatUrl.test(link)||!title){$('aiChatStatus').textContent='请输入会话标题和完整的私人 ChatGPT 会话链接（不含参数、分享链接或 Project 主页）。';return;}void changeChat('add',{title,chat_url:link});});

 void pages();void loadChats();
}
