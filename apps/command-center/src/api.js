import { CONFIG } from './config.js';
import { assertConfigured } from './config-state.js';
import { clearSession, getAccessToken } from './auth.js';
import { recordDbTiming } from './db-timing.mjs';

export async function callApi(action, payload = {}) {
  assertConfigured();
  const accessToken = await getAccessToken();
  const baseUrl = CONFIG.SUPABASE_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/functions/v1/${CONFIG.EDGE_FUNCTION_NAME}`;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'apikey': CONFIG.SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${accessToken}`
      },
      body: JSON.stringify({ action, payload })
    });
  } catch (error) {
    const origin = window.location.origin;
    const localHint = origin === 'http://127.0.0.1:8000'
      ? '\n当前地址是 http://127.0.0.1:8000，请改用 http://localhost:8000/apps/command-center/，或把 http://127.0.0.1:8000 加入 Supabase Edge Function 的 ALLOWED_ORIGINS。'
      : '';
    throw new Error(`无法连接后端。通常是网络、CORS 白名单或 Edge Function 配置问题。当前页面 Origin: ${origin}${localHint}\n原始错误：${error.message}`);
  }

  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok || json?.ok === false) {
    if (res.status === 401) clearSession();
    const message = json?.error || json?.message || `API error ${res.status}`;
    const detail = json?.detail ? `\n${JSON.stringify(json.detail, null, 2)}` : '';
    throw new Error(message + detail);
  }
  return json.data ?? json;
}

let activeGames = null;
let activeGamesPending = null;
let activeGamesGeneration = 0;
// ORBIT-5 display vocabulary; SAG includes tiers 1–3; SA remains backward compatible.
export const orbitTierLabels=Object.freeze({1:'α 核心',2:'β 伴随',3:'γ 自由',4:'δ 观测',5:'ε 休眠'});
export function dbGameLabel(game){const label=orbitTierLabels[Number(game.play_tier)];return label?label+' · '+game.game_title:game.game_title;}
export function dbGameOptions(){return activeGames || [];}
export function resetDbGameOptions(){activeGamesGeneration++;activeGames=null;activeGamesPending=null;}
export async function loadDbGameOptions(){
  if(activeGames) return activeGames;
  if(!activeGamesPending){
    const generation=activeGamesGeneration,startedAt=performance.now();let ok=false;
    const pending=callApi('searchVersions',{db_scope:'SAG',db_catalog:true}).then(rows=>{
      if(generation!==activeGamesGeneration)throw new Error('会话已切换，请重新加载游戏目录');
      if(!Array.isArray(rows)||rows.some(r=>![1,2,3].includes(Number(r.play_tier))||!r.game_code||r.game_kind!=='live_service')) throw new Error('无法读取 α 核心 / β 伴随 / γ 自由游戏分级');
      activeGames=rows;ok=true;return rows;
    }).finally(()=>{
      if(activeGamesPending===pending)activeGamesPending=null;
      if(generation===activeGamesGeneration)recordDbTiming('API · 游戏目录',startedAt,ok);
    });
    activeGamesPending=pending;
  }
  return activeGamesPending;
}
async function scopedSearch(action,payload){
  const startedAt=performance.now();let ok=false;
  try { const result=await callApi(action,{...payload,db_scope:'SAG'});ok=true;return result; }
  finally { recordDbTiming('API · '+action,startedAt,ok); }
}
async function scopedSave(action,payload){
  const games=await loadDbGameOptions();
  const code=String(payload.game_code||'').trim().toLowerCase();
  if(!games.some(g=>[g.game_code,g.game_code_full,g.game_title].some(v=>String(v||'').toLowerCase()===code)))throw new Error('GUCC DB 仅管理 α 核心 / β 伴随 / γ 自由二游，请选择当前管理范围内的游戏');
  return callApi(action,payload);
}

export const API = {
  ping: () => callApi('ping'),
  searchCharacters: (payload) => scopedSearch('searchCharacters', payload),
  getCharacterDetail: (payload) => callApi('getCharacterDetail', payload),
  saveCharacter: (payload) => scopedSave('saveCharacter', payload),
  deleteCharacter: (payload) => callApi('deleteCharacter', payload),
  searchParties: (payload) => scopedSearch('searchParties', payload),
  saveParty: (payload) => scopedSave('saveParty', payload),
  deleteParty: (payload) => callApi('deleteParty', payload),
  resolvePartyAnalysis: (payload) => callApi('resolvePartyAnalysis', payload),
  attachPartyNotion: (payload) => callApi('attachPartyNotion', payload),
  searchMechanisms: (payload) => scopedSearch('searchMechanisms', payload),
  getMechanismDetail: (payload) => callApi('getMechanismDetail', payload),
  saveMechanism: (payload) => scopedSave('saveMechanism', payload),
  deleteMechanism: (payload) => callApi('deleteMechanism', payload),
  searchVersions: (payload) => scopedSearch('searchVersions', payload),
  saveVersion: (payload) => scopedSave('saveVersion', payload),
  deleteVersion: (payload) => callApi('deleteVersion', payload),
  searchResources: (payload) => callApi('searchResources', payload)
};

// Narrow owner-authenticated status RPCs; no public table grants are needed.
async function statusRpc(name, payload){
 const token=await getAccessToken();
 const response=await fetch(CONFIG.SUPABASE_URL.replace(/\/+$/,'')+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:CONFIG.SUPABASE_ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
 const result=await response.json();if(!response.ok)throw Error(result.message||'角色状态保存失败');return result;
}
API.listGameRegions=()=>statusRpc('app_list_game_server_scopes',{});
API.saveGameRegion=payload=>statusRpc('app_update_game_server_scope',payload);
API.characterVerifications=()=>statusRpc('character_status_verifications',{});
API.verifyCharacterStatus=payload=>statusRpc('app_update_character_status',{p_payload:payload});
