import { API, loadDbGameOptions, resetDbGameOptions } from './api.js?v=sa1';
import { gameFilterLabel } from './game-filter-label.js';
import { initGamePicker } from './game-picker.js';
import {initGameRegions,resetGameRegions} from './features/game-regions.js?v=1';
import { recordDbTiming, dbTimings, clearDbTimings } from './db-timing.mjs';
import { isLoggedIn, signIn, signOut } from './auth.js';
import { getConfigState } from './config-state.js';
import { initCharacters, searchCharacters, resetCharacterSearch } from './features/characters.js?v=4';
import { initParties, searchParties } from './features/parties.js';
import { initMechanisms, searchMechanisms, resetMechanismCatalog } from './features/mechanisms.js';
import { initResources } from './features/resources.js';
import { initVersions, searchVersions } from './features/versions.js';
import { $, $$, closeActiveDrawer, log, setHidden, withBusy } from './ui.js';
import { getSavedTab, saveTab } from './ux-state.js';
import { hydrateFixedFieldFilters } from './fixed-field-options.js?v=2';

const FINAL_STYLE_SHEETS = [
  ['gucc-search-ux-final', '../styles/game-os.css?v=4'],
  ['gucc-game-themes-final', '../styles/game-themes.css?v=10'],
  ['gucc-game-premium-final', '../styles/game-premium.css?v=2'],
  ['gucc-interface-chrome-final', '../styles/interface-chrome.css?v=2'],
  ['gucc-responsive-layout-final', '../styles/responsive-layout.css?v=6'],
  ['gucc-mobile-layout-final', '../styles/mobile-layout.css?v=4'],
  ['gucc-premium-final', '../../../assets/gucc-premium.css?v=4'],
  ['gucc-chroma-final', '../../../assets/gucc-chroma-v1.css?v=1'],
  ['gucc-game-chrome-final', '../../../assets/gucc-game-chrome-v1.css?v=1'],
  ['gucc-game-card-atelier-final', '../styles/game-card-atelier.css?v=11']
];

const TAB_LOADERS = {
  characters: searchCharacters,
  parties: searchParties,
  mechanisms: searchMechanisms,
  versions: searchVersions
};

const GAME_THEME_CODES = [
  { code: '崩', aliases: ['崩', 'hsr', '崩铁', '崩坏星穹铁道', '崩坏：星穹铁道'] },
  { code: '绝', aliases: ['绝', 'zzz', '绝区零'] },
  { code: '鸣', aliases: ['鸣', 'ww', '鸣潮'] },
  { code: '终', aliases: ['终', '末', 'enf', '终末地', '明日方舟终末地', '明日方舟：终末地'] },
  { code: '异', aliases: ['异', 'nte', '异环'] },
  { code: '阴', aliases: ['阴', 'yys', '阴阳师'] }
];

function ensureFinalStyleSheets({ reorder = false } = {}) {
  FINAL_STYLE_SHEETS.forEach(([id, relativePath]) => {
    // Resolve against this module, not the HTML document: these paths are
    // deliberately shared by the first render and the final cascade pass.
    const expectedHref = new URL(relativePath, import.meta.url).href;
    let link = document.getElementById(id)
      || (id === 'gucc-premium-final' ? document.querySelector('link[data-gucc-premium]') : null)
      || (id === 'gucc-chroma-final' ? document.querySelector('link[data-gucc-chroma]') : null);

    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = expectedHref;
      document.head.appendChild(link);
      return;
    }

    // An existing link is not evidence that its URL is current. Older HTML
    // and PWA documents can still carry a previous query version.
    if (link.id !== id) link.id = id;
    if (link.rel !== 'stylesheet') link.rel = 'stylesheet';
    if (link.href !== expectedHref) link.href = expectedHref;
    if (reorder) document.head.appendChild(link);
  });
}

function resolveThemeGameCode(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized || normalized === '__custom') return '';
  const match = GAME_THEME_CODES.find(({ aliases }) => aliases.some((alias) => normalized === alias.toLowerCase()));
  return match?.code || '';
}

function applyThemeGameCode(target, value) {
  if (!target) return;
  const code = resolveThemeGameCode(value);
  if (code) target.dataset.gameCode = code;
  else delete target.dataset.gameCode;
}

function syncFilterToolbarTheme(select) {
  const toolbar = select?.closest('.filter-toolbar');
  if (!toolbar) return;
  const gameFilter = select.closest('[data-game-filter]');
  const customInput = gameFilter?.querySelector('input:not([hidden])');
  applyThemeGameCode(toolbar, select.value === '__custom' ? customInput?.value : select.value);
}

function syncEditorTheme(input) {
  const editor = input?.closest('.editor');
  if (!editor) return;
  applyThemeGameCode(editor, input.value);
}

function initInterfaceThemeSync() {
  document.querySelectorAll('[data-game-filter] select').forEach(syncFilterToolbarTheme);

  document.addEventListener('change', (event) => {
    const gameSelect = event.target.closest?.('[data-game-filter] select');
    if (gameSelect) syncFilterToolbarTheme(gameSelect);
  });

  document.addEventListener('input', (event) => {
    const editorGameInput = event.target.closest?.('.editor [name="game_code"]');
    if (editorGameInput) syncEditorTheme(editorGameInput);

    const customGameInput = event.target.closest?.('[data-game-filter] input');
    if (customGameInput) {
      const select = customGameInput.closest('[data-game-filter]')?.querySelector('select');
      if (select) syncFilterToolbarTheme(select);
    }
  });

  document.addEventListener('focusin', (event) => {
    const editor = event.target.closest?.('.editor');
    if (!editor) return;
    const gameInput = editor.querySelector('[name="game_code"]');
    if (gameInput) syncEditorTheme(gameInput);
  });
}

ensureFinalStyleSheets();

// On-demand aggregate: independent of card pagination and session catalog caching.
function initResearchOverview(){
  const panel=$('#dbResearchOverview'),select=$('#dbOverviewGame'),out=$('#dbOverviewContent'),refresh=$('#dbOverviewRefresh');
  if(!panel||!select||!out||!refresh)return;
  let data=null,seq=0;
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e;};
  function link(text,tab,params={}){
    const a=node('a',text,'db-overview-link');
    a.href='?'+new URLSearchParams({tab,...params}).toString();return a;
  }
  function render(){
    if(!data)return;
    const game=select.value,rows=data.filter(g=>!game||g.game_code===game);
    const selectedGameTitle=rows.length===1&&game?rows[0].game_title||'':'';
    const actions=$('#dbActionLink'),ai=$('#dbAiLink');
    if(actions)actions.href='../action-hub/?'+new URLSearchParams({action:'game.wiki',...(selectedGameTitle?{game_name:selectedGameTitle}:{})});
    if(ai)ai.href='../intelligence/?'+new URLSearchParams(game?{game}:{});
    const total=key=>rows.reduce((n,g)=>n+Number(g[key]||0),0);
    const card=node('div',null,'db-overview-grid');
    for(const [key,label,tab,filter] of [['characters','角色','characters','cg'],['parties','阵容','parties','pg'],['mechanisms','机制','mechanisms','mg'],['versions','版本','versions','vg']]){
      const defaults={characters:{cq:'',crs:'',cbs:'',cgx:''},parties:{pq:'',ps:'',pgx:''},mechanisms:{mk:'',mt:'',mr:''},versions:{vq:'',vgx:''}}[tab];
      const a=link('',tab,{...defaults,[filter]:game});a.append(node('strong',total(key)),node('small',label));card.append(a);
    }
    const gaps=node('p',null,'db-overview-gaps');
    gaps.textContent='待核对：上线日期未登记 '+total('missing_release_date')+' 条 · 机制核验时间未登记 '+total('missing_mechanism_verification')+' 条。缺少记录不代表事实错误。';
    const title=node('h3','角色研究 × 养成');
    const states=['◯','△','✕','対象外'];
    const count=(research,build)=>rows.reduce((n,g)=>n+(g.matrix||[]).reduce((sum,m)=>sum+(m.research===research&&m.build===build?Number(m.count||0):0),0),0);
    const table=node('table',null,'db-overview-matrix');
    const head=node('thead'),hr=node('tr');hr.append(node('th','研究 / 养成'));for(const state of states)hr.append(node('th',state));head.append(hr);table.append(head);
    const body=node('tbody');
    for(const research of states){const tr=node('tr');const th=node('th',research);th.scope='row';tr.append(th);for(const build of states){const td=node('td');const n=count(research,build);td.append(link(n,'characters',{cg:game,cq:'',cgx:'',crs:research,cbs:build}));tr.append(td);}body.append(tr);}table.append(body);
    const counted=states.reduce((n,r)=>n+states.reduce((s,b)=>s+count(r,b),0),0);
    const note=node('small','矩阵以真实状态统计；未归类 '+Math.max(0,total('characters')-counted)+' 条。点按数字查看相应角色。','hint');
    out.replaceChildren(card,gaps,title,table,note);
  }
  async function load(){
    if(!isLoggedIn())return;
    const run=++seq;refresh.disabled=true;out.setAttribute('aria-busy','true');
    if(!data)out.textContent='正在核对数据库统计…';
    try{
      const result=await API.searchVersions({db_overview:true});
      if(run!==seq||!isLoggedIn())return;
      if(!Array.isArray(result)||result.some(g=>![1,2,3].includes(Number(g.play_tier))||!g.game_code||!Array.isArray(g.matrix)||['characters','parties','mechanisms','versions','missing_release_date','missing_mechanism_verification'].some(k=>!Number.isSafeInteger(Number(g[k]))||Number(g[k])<0)))throw Error('统计响应不完整');
      data=result;const previous=select.value;
      select.replaceChildren(new Option('全部游戏',''),...data.map(g=>new Option(gameFilterLabel(g),g.game_code)));
      select.value=data.some(g=>g.game_code===previous)?previous:'';
      render();
    }catch(e){if(run===seq){data=null;out.textContent='统计读取失败：'+(e.message||e)+'。请刷新重试。';}}
    finally{if(run===seq){refresh.disabled=false;out.removeAttribute('aria-busy');}}
  }
  panel.addEventListener('toggle',()=>{if(panel.open)void load();});
  refresh.addEventListener('click',()=>void load());select.addEventListener('change',render);
}
const loadedTabs = new Set();
async function refreshDbScope(){
  const games=await loadDbGameOptions();
  document.querySelectorAll('[data-game-filter] select, #mechanismGame').forEach(select=>{
    const old=select.dataset.pendingPersistentValue ?? select.value;
    delete select.dataset.pendingPersistentValue;
    select.replaceChildren(new Option('全部游戏',''));
    for(const [tier,label] of [[1,'α 核心'],[2,'β 伴随'],[3,'γ 自由']]){
      const group=document.createElement('optgroup');group.label=label;
      for(const g of games.filter(item=>Number(item.play_tier)===tier))group.append(new Option((g.game_code?g.game_code+' · ':'')+g.game_title,g.game_code));
      if(group.children.length)select.append(group);
    }
    select.value=games.find(g=>g.game_code===old||g.game_code_full===old)?.game_code||'';
    const custom=select.closest('[data-game-filter]')?.querySelector('input');
    if(custom){custom.value='';custom.hidden=true;custom.disabled=true;}
    syncFilterToolbarTheme(select);
  });
}
let featuresReady = false;

async function ensureTabLoaded(tab) {
  if (!featuresReady || !isLoggedIn() || loadedTabs.has(tab)) return;
  const load = TAB_LOADERS[tab];
  if (!load) return;
  loadedTabs.add(tab);
  const startedAt = performance.now();
  let loaded = false;
  try {
    const results = document.getElementById(tab)?.querySelector('[id$="Results"]');
    if (tab === 'characters') {
      // The server independently enforces the active α/β/γ scope. Start the list
      // and catalog together; render the authoritative list after both settle.
      if (await load({ scopeReady: refreshDbScope() }) === false) loadedTabs.delete(tab);
      else loaded = true;
    } else {
      if (results && !results.children.length) results.textContent = '正在加载资料…';
      await refreshDbScope();
      await load();
      loaded = !results?.querySelector('.state.error');
    }
  } catch(error) { loadedTabs.delete(tab); console.error('GUCC DB scope:', error); const panel=document.getElementById(tab); const results=panel?.querySelector('[id$="Results"]'); if(results)results.textContent='无法读取 α 核心 / β 伴随 / γ 自由游戏范围：'+error.message+'，请重试搜索或刷新页面。'; }
  finally { recordDbTiming('页签首次加载 · '+tab, startedAt, loaded); }
}

function syncView() {
  const config = getConfigState();
  const loggedIn = isLoggedIn();

  setHidden($('#loginView'), loggedIn);
  setHidden($('#mainView'), !loggedIn);
  setHidden($('#logoutBtn'), !loggedIn);
  $('#sessionStatus').textContent = loggedIn ? '已登录' : '未登录';
  $('#sessionStatus').className = loggedIn ? 'badge ok' : 'badge muted';
  log($('#configView'), config.publicConfig);

  const warning = $('#configWarning');
  warning.textContent = config.ready ? '' : `需要先配置：${config.issues.join('；')}`;
  setHidden(warning, config.ready);
  $('#loginBtn').disabled = !config.ready;
  return loggedIn;
}

function activateTab(button, { focus = false } = {}) {
  const panel = $(`#${button?.dataset.tab}`);
  if (!button || !panel) return;

  closeActiveDrawer();
  $$('.tabs [role="tab"]').forEach((item) => {
    const active = item === button;
    item.classList.toggle('active', active);
    item.setAttribute('aria-selected', active ? 'true' : 'false');
    item.tabIndex = active ? 0 : -1;
  });
  $$('.tab-panel').forEach((item) => {
    const active = item === panel;
    item.classList.toggle('active', active);
    item.hidden = !active;
  });
  saveTab(button.dataset.tab);
  void ensureTabLoaded(button.dataset.tab);
  if (focus) button.focus();
}

function initTabs() {
  const buttons = $$('.tabs [role="tab"]');
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => activateTab(button));
    button.addEventListener('keydown', (event) => {
      let nextIndex = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % buttons.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + buttons.length) % buttons.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = buttons.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      activateTab(buttons[nextIndex], { focus: true });
    });
  });

  const savedTab = getSavedTab();
  activateTab(buttons.find((button) => button.dataset.tab === savedTab) || buttons[0]);
}

function initAuth() {

  $('#loginView').addEventListener('submit', async (event) => {
    event.preventDefault();
    await withBusy($('#loginBtn'), '登录中...', async () => {
      try {
        await signIn($('#emailInput').value.trim(), $('#passwordInput').value);
        log($('#loginLog'), '登录成功。');
        $('#passwordInput').value = '';
        syncView();
        void ensureTabLoaded($('.tabs [role="tab"].active')?.dataset.tab);
      } catch (error) {
        log($('#loginLog'), error.message);
      }
    });
  });

  $('#logoutBtn').addEventListener('click', async () => {
    await withBusy($('#logoutBtn'), '退出中...', async () => {
      resetGameRegions();
      resetCharacterSearch();
      await signOut();
      loadedTabs.clear();
      resetDbGameOptions();
      resetMechanismCatalog();
      clearDbTimings();
      syncView();
    });
  });
}

function initDashboard() {
  const showTimings = () => {
    const rows = dbTimings();
    const output = $('#dbTimingResult');
    if (output) output.textContent = rows.length ? rows.map(r => r.label+' · '+r.duration+' ms'+(r.ok?'':' · 失败')).join('\n') : '暂无测量记录；打开角色、阵容、机制或版本后自动显示。';
  };
  document.addEventListener('gucc:db-timing', showTimings);
  $('#clearDbTimingBtn')?.addEventListener('click', clearDbTimings);
  showTimings();
  $('#pingBtn').addEventListener('click', () => withBusy($('#pingBtn'), '连接中...', async () => {
    try {
      log($('#pingResult'), await API.ping());
    } catch (error) {
      log($('#pingResult'), error.message);
      syncView();
    }
  }));

  $('#runSmokeTestBtn').addEventListener('click', () => withBusy($('#runSmokeTestBtn'), '测试中...', async () => {
    try {
      log($('#smokeResult'), {
        ping: await API.ping(),
        characters: await API.searchCharacters({ keyword: '', limit: 3 }),
        mechanisms: await API.searchMechanisms({ keyword: '', limit: 3 })
      });
    } catch (error) {
      log($('#smokeResult'), error.message);
      syncView();
    }
  }));
}

document.addEventListener('DOMContentLoaded', () => {
  hydrateFixedFieldFilters();
  $('#drawerBackdrop')?.addEventListener('click', closeActiveDrawer);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeActiveDrawer();
  });

  initMechanisms();
  document.dispatchEvent(new Event('gucc:db-ready'));
  initTabs();
  initAuth();
  initDashboard();
  initCharacters();
  initParties();
  initVersions();
  initResources();
  // Persistent filters are restored by the feature initializers above; sync the
  // game-aware chrome only after those values are in place.
  initInterfaceThemeSync();
  initGamePicker();
  initGameRegions();
  initResearchOverview();

  // Feature CSS may be injected during initialization. Keep the neutral search UX
  // first, game geometry second, physical material third, shared chrome fourth,
  // and the final responsive layout contract last.
  ensureFinalStyleSheets({ reorder: true });
  featuresReady = true;

  if (syncView()) void ensureTabLoaded($('.tabs [role="tab"].active')?.dataset.tab);
});
