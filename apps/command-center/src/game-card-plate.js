/*
 * GUCC / Atelier record identity v2.
 * Presentation only. No database mutations, inferred rank, inventory or progress.
 * Visual context is separated from the actual searchable record fields.
 */
const GAME_SKINS = Object.freeze({
  '崩': ['HSR', '星轨档案', 'STAR RAIL · ARCHIVE'],
  '绝': ['ZZZ', '录像档案', 'NEW ERIDU · RECORD'],
  '鸣': ['WW', '共鸣档案', 'RESONANCE · FREQUENCY'],
  '终': ['ENF', '工程档案', 'FIELD OPS · TERMINAL'],
  '异': ['NTE', '异象档案', 'CITY · ANOMALY'],
  '阴': ['YYS', '平安卷宗', 'HEIAN · ARCHIVE'],
  AZUR_PROMILIA: ['AZUR_PROMILIA', '星原旅记', 'AZUR PROMILIA · JOURNAL'],
  SILVER_PALACE: ['SILVER_PALACE', '白银卷宗', 'SILVER PALACE · CASE FILE']
});
const ALIAS = Object.freeze({
  HSR: '崩', ZZZ: '绝', WW: '鸣', ENF: '终', '末': '终',
  NTE: '异', YYS: '阴',
  '白': 'SILVER_PALACE', '白银之城': 'SILVER_PALACE',
  '绝区零': '绝', '鸣潮': '鸣', '崩坏：星穹铁道': '崩', '崩坏:星穹铁道': '崩', '异环': '异', '阴阳师': '阴', '明日方舟：终末地': '终', '明日方舟:终末地': '终',
  '蓝': 'AZUR_PROMILIA', '蓝色星原': 'AZUR_PROMILIA', '蓝色星原：旅谣': 'AZUR_PROMILIA', '蓝色星原:旅谣': 'AZUR_PROMILIA'
});
const RECORD_KINDS = Object.freeze({
  character: '角色', party: '阵容', mechanism: '机制', version: '版本'
});

/**
 * Decorative plate displayed at the top of a real DB result card.
 * It never declares a game state or substitutes for data-backed status badges.
 * Values are internal fixed strings, not user-controlled record data.
 */
const ORBIT_PLATES=Object.freeze({1:['α 核心','Πυρήνας','天枢'],2:['β 伴随','Συνοδός','辅弼'],3:['γ 自由','Ελευθερία','自由']});
function catalogGame(gameCode,catalog){
 const key=String(gameCode??'').trim().toLowerCase();
 if(!key||!Array.isArray(catalog))return null;
 const matches=catalog.filter(g=>[g.game_code,g.game_code_full,g.game_title].some(v=>v!=null&&String(v).trim().toLowerCase()===key));
 return matches.length===1?matches[0]:null;
}
function orbitPlate(game){
 const tier=Number(game?.play_tier),label=ORBIT_PLATES[tier];
 if(!label)return '';
 return `<span class="game-card-plate__orbit" data-orbit-tier="${tier}" title="${label[0]} · ${label[2]} · ${label[1]}"><b>${label[0]}</b><small lang="el">${label[1]}</small></span>`;
}
const escapePlateText = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderGameCardPlate(gameCode, recordKind, catalog=[]) {
  const raw=String(gameCode ?? '').trim();
  const game=catalogGame(raw,catalog);
  const resolve=value=>Object.hasOwn(ALIAS,value)?ALIAS[value]:value;
  const code=resolve(raw);
  const alternate=resolve(String(game?.game_code_full||game?.game_title||''));
  const skin=(Object.hasOwn(GAME_SKINS,code)?GAME_SKINS[code]:Object.hasOwn(GAME_SKINS,alternate)?GAME_SKINS[alternate]:null) || ['NEUTRAL', escapePlateText(game?.game_title||'游戏档案'), 'GUCC · ARCHIVE'];
  const kind = Object.hasOwn(RECORD_KINDS,recordKind)?RECORD_KINDS[recordKind]:null;
  if (!kind) return '';
  return `<div class="game-card-plate" data-game-skin="${skin[0]}" aria-hidden="true">
    <span class="game-card-plate__crest"><span class="game-card-plate__glyph"></span></span>
    <span class="game-card-plate__name">${skin[1]}</span>
    <span class="game-card-plate__serial">${skin[2]}</span>
    ${orbitPlate(game)}
    <span class="game-card-plate__kind">${kind}记录</span>
  </div>`;
}
