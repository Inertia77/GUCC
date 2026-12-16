import {callApi} from '../command-center/src/api.js';
import {isLoggedIn} from '../command-center/src/auth.js';
import {safeLaunchUrl,uniqueTargets,launchTargets} from './action-launch.mjs';
const $=id=>document.getElementById(id), status=$('nexusStatus'), detail=$('nexusDetail'), feedback=$('nexusFeedback');
const labels={game:'游戏情报',creator:'创作运营',learn:'学习参考'};
let data=null,category='game',selected='',checked=new Set(),generation=0,gameFilter='';
const query=new URLSearchParams(location.search);
const requestedAction=query.get('action')||'';
const requestedGame=query.get('game')||'';
const requestedName=query.get('game_name')||'';
const visibleTargets=a=>a.targets.filter(t=>!gameFilter||t.game_key===gameFilter);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
function button(text,fn,cls){const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;}
function targetLink(target,text='打开'){const a=el('a',text);const url=safeLaunchUrl(target.url);if(!url)return null;a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function render(){
 const tabs=$('nexusTabs'), actions=$('nexusActions');tabs.replaceChildren();actions.replaceChildren();detail.replaceChildren();
 if(!data)return;
 for(const [key,label] of Object.entries(labels)){const b=button(label,()=>{category=key;if(key!=='game')gameFilter='';select(data.actions.find(a=>a.category===key)?.action_id||'');});b.setAttribute('aria-pressed',String(category===key));tabs.append(b);}
 for(const a of data.actions.filter(a=>a.category===category)){const b=button(a.title,()=>select(a.action_id));b.setAttribute('aria-current',String(selected===a.action_id));b.append(el('small',String(visibleTargets(a).length)));actions.append(b);}
 const a=data.actions.find(a=>a.action_id===selected);if(!a){detail.append(el('p','暂无行动'));return;}
 detail.append(el('h2',a.title),el('p',a.action_id==='game.observation'?'独立观察源：默认不选择，不作为正式服证据。':'实时行动配置 · 继承来源仍待独立核验，不代表官方证据。','nexus-warn'));
 const targets=visibleTargets(a);
 if(gameFilter){const filter=el('p','当前游戏筛选 · '+(targets.find(t=>t.game_name)?.game_name||gameFilter));filter.append(' ',button('查看全部游戏',()=>{gameFilter='';select(selected);}));detail.append(filter);}
 const toolbar=el('div',undefined,'nexus-toolbar'), active=targets.filter(t=>safeLaunchUrl(t.url));
 const launch=button('启动所选',()=>{const result=launchTargets(targets.filter(t=>checked.has(t.id)),()=>window.open('about:blank','_blank'));showFeedback(result);},'primary');
 const update=()=>{launch.disabled=checked.size===0;launch.textContent='启动所选 · '+uniqueTargets(targets.filter(t=>checked.has(t.id))).length;};
 toolbar.append(launch,button('全部选择',()=>{checked=new Set(active.map(t=>t.id));render();}),button('取消全选',()=>{checked.clear();render();}));detail.append(toolbar);
 for(const t of targets){const row=el('div',undefined,'nexus-target'), input=document.createElement('input'), url=safeLaunchUrl(t.url);input.type='checkbox';input.checked=checked.has(t.id);input.disabled=!url;input.setAttribute('aria-label',t.label);input.addEventListener('change',()=>{if(input.checked)checked.add(t.id);else checked.delete(t.id);update();});
 const info=el('div');info.append(el('span',t.label),el('small',[t.game_name,t.note,t.verification==='legacy_unverified'?'历史来源待核验':t.verification].filter(Boolean).join(' · ')));row.append(input,info,targetLink(t)||el('small','不可启动'));detail.append(row);}
 if(!targets.length)detail.append(el('p','当前无适用来源；不从旧名单推测。'));update();
}
function select(id){selected=id;const a=data.actions.find(x=>x.action_id===id);checked=new Set((a?visibleTargets(a):[]).filter(t=>t.default_selected&&safeLaunchUrl(t.url)).map(t=>t.id));feedback.hidden=true;render();}
function showFeedback(result){feedback.replaceChildren(el('p','成功创建标签页 '+result.opened.length+' / '+result.total+'；未能打开 '+result.blocked.length+'。创建标签页不代表网页加载成功。'));for(const t of result.blocked){const a=targetLink(t,t.label);if(a)feedback.append(a);}if(result.blocked.length)feedback.append(el('p','浏览器可能拦截了部分窗口，请允许本站弹窗或逐个打开剩余链接。'));feedback.hidden=false;}
async function load(){const current=++generation;data=null;selected='';checked.clear();feedback.hidden=true;render();$('nexusLogin').hidden=true;status.textContent='正在读取实时行动配置…';detail.replaceChildren(el('p','正在读取配置…'));
 try{if(!isLoggedIn()){const e=new Error('请先在 GUCC DB 登录。');e.login=true;throw e;}const value=await callApi('nexusActionCatalog',{});if(current!==generation)return;if(value?.mode!=='active_actions'||!Array.isArray(value.actions)||value.actions.length!==15||value.actions.some(a=>!Array.isArray(a.targets)))throw Error('行动配置响应不完整，不使用历史名单回退。');data=value;status.textContent='实时行动目录 · '+value.actions.length+' 项行动 · '+value.coverage.total+' 条迁移记录；复用资源 '+value.coverage.reused+' 条。';const match=data.actions.flatMap(a=>a.targets).find(t=>requestedGame?t.game_key===requestedGame:requestedName&&t.game_name===requestedName);
 if((requestedGame||requestedName)&&!match)throw Error('指定游戏暂无行动来源；不会回退到全部游戏');gameFilter=match?.game_key||'';
 if(requestedAction&&!data.actions.some(a=>a.action_id===requestedAction))throw Error('行动 ID 不存在；不回退到其他行动');
 const initial=data.actions.find(a=>a.action_id===requestedAction)||data.actions.find(a=>gameFilter&&a.action_id.startsWith('game.')&&a.targets.some(t=>t.game_key===gameFilter))||data.actions[0];category=initial.category;if(category!=='game')gameFilter='';select(initial.action_id);}
 catch(e){if(current!==generation)return;data=null;selected='';checked.clear();render();status.textContent=e.login?e.message:'无法读取行动配置：'+e.message;detail.replaceChildren(el('p','未加载实时配置，不启动任何旧链接。'));$('nexusLogin').hidden=isLoggedIn();}}
$('nexusRefresh').addEventListener('click',load);load();
