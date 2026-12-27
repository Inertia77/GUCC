import { renderGameCardPlate } from '../game-card-plate.js';
import {classifyWindow,formatWindow} from '../date-window.mjs';
import { API, dbGameLabel, dbGameOptions } from '../api.js?v=sa1';
import {
  $,
  applySavedCardState,
  bindCollapseAllControls,
  bindCollapsibleCards,
  bindEnterSearch,
  captureListContext,
  escapeHtml,
  log,
  normalizeRows,
  closeDrawer,
  openDrawer,
  bindEditorSaveFeedback,
  readForm,
  renderListState,
  renderMeta,
  renderCollapseButton,
  renderProgressiveList,
  restoreListContext,
  showToast,
  withBusy
} from '../ui.js';
import { bindPersistentFilters, persistFilters } from '../ux-state.js';
import { assertNewVersionUnique } from '../record-guards.mjs';
import {
  bindClearFilters,
  bindGameFilter,
  bindSelectAutoSearch,
  readGameFilter
} from '../search-filters.js';

let versionRows = new Map();
const FILTERS = {
  '#versionKeyword': 'vq',
  '#versionGame': 'vg',
  '#versionGameCustom': 'vgx'
};
const COLLAPSE_KEY = 'versions';
const VERSION_SEARCH_LIMIT = 500;

function formatVersionWindow(row) {
  if (row.end_date) return formatWindow(row.start_date, row.end_date);

  const start = String(row.start_date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return '版本开始日期未录入';

  // 阴阳师历史事件锚点不是连续客户端版本；各活动期限独立核对。
  const versionNo = String(row.version_no || '');
  if (row.game_code === 'YYS' && /^(?:YYS-|10TH(?:-|$))/.test(versionNo)) {
    return `${start} · 活动锚点（截止另计）`;
  }

  // 仅显示状态，不在数据层推算或写入未公告的版本结束日期。
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const part = (name) => parts.find((item) => item.type === name)?.value || '';
  const todayJst = `${part('year')}-${part('month')}-${part('day')}`;
  return start > todayJst
    ? `${start} → 即将上线（结束日未公布）`
    : `${start} → 进行中（结束日未公布）`;
}

function normalizeToken(value) {
  return String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function phaseKey(value) {
  const token = normalizeToken(value);
  if (!token) return 'other';
  if (token.includes('whole') || token.includes('entire') || token.includes('整版本')) return 'whole_version';
  if (token.includes('first') || token.includes('phase_1') || token.includes('上半')) return 'first_half';
  if (token.includes('second') || token.includes('phase_2') || token.includes('下半')) return 'second_half';
  if (token.includes('independent') || token.includes('独立')) return 'independent';
  if (token.includes('standard') || token.includes('permanent') || token.includes('常驻') || token.includes('非限定')) return 'standard';
  return 'other';
}

function phaseLabel(key, raw) {
  return {
    whole_version: '整版本',
    first_half: '上半',
    second_half: '下半',
    independent: '独立时段',
    standard: '常驻',
    other: '未分期 / 其他'
  }[key] || raw || '其他 / 未分组';
}

function poolTypeLabel(value) {
  return {
    limited: '限定池',
    rerun: '复刻池',
    collab: '联动池',
    standard: '常驻池',
    restructured: '重构寻访',
    custom: '定制池',
    selector: '自选池',
    other: '其他池',
    unknown: '池类型未标注'
  }[normalizeToken(value)] || value || '池类型未标注';
}

function entryRoleLabel(value) {
  return {
    featured_new: '新角色 UP',
    featured_rerun: '复刻 UP',
    featured: 'UP / 主推',
    standard_addition: '常驻追加',
    pool_option: '可选角色',
    other: '其他身份',
    unknown: '身份未标注'
  }[normalizeToken(value)] || value || '身份未标注';
}

function bannerVisualClass(banner) {
  const role = normalizeToken(banner.entry_role);
  const pool = normalizeToken(banner.pool_type);
  if (role === 'featured_rerun') return 'rerun';
  if (role === 'standard_addition' || pool === 'standard') return 'standard';
  if (role === 'featured_new') return 'new';
  return 'other';
}

function acquisitionTypeLabel(value) {
  return {
    login_reward: '登录赠送',
    event_reward: '活动赠送',
    mail_reward: '邮件赠送',
    selector: '自选获取',
    shop_exchange: '商店兑换',
    story_reward: '剧情获取',
    other: '其他非卡池获取'
  }[normalizeToken(value)] || value || '其他非卡池获取';
}


// Source evidence is an internal database field, not player-facing copy.
function playerNote(value) {
  const note = String(value || '').trim();
  if (!note || note.length > 120 || /https?:\/\/|\bG00\b|\bG03\b|\bGUCC\b|核验记录|维护日志|source_note|start_at|end_at|UUID|证据等级/i.test(note)) return '';
  return note;
}

function renderVersionNote(row) {
  const note = row.note || '故事梗概与重大变更尚未补录。';
  const lines = note.split(/\n+/).filter(Boolean);
  const content = lines.map(line => {
    const match = line.match(/^(故事梗概|重大变更)[：:]\s*(.*)$/);
    return `<div class="version-note"><span>${escapeHtml(match ? match[1] : '版本简述')}</span><p>${escapeHtml(match ? match[2] : line)}</p></div>`;
  }).join('');
  return content;
}

function renderDebutTag(item) {
  return item.is_debut === true ? '<span class="version-debut-tag">首发</span>' : '';
}
function renderDebutSummary(row) {
  const names=[...new Set([...(row.banners||[]),...(row.acquisitions||[])].filter(item=>item.is_debut===true).map(item=>item.character_name||item.character_name_raw||item.name).filter(Boolean))];
  return names.length ? `<section class="version-debut-summary" aria-label="本版本首发角色"><strong>本版本首发</strong><div>${names.map(name=>'<span>'+escapeHtml(name)+'</span>').join('')}</div></section>` : '';
}
function renderBannerChip(banner) {
  const character = banner.character_name || banner.character_name_raw || banner.name || '未命名角色';
  const start = banner.start_at || banner.start_date;
  const end = banner.end_at || banner.end_date;
  const windowText = start || end ? formatWindow(start,end) : '起止日期未录入';
  const poolName = banner.pool_name ? `<small>${escapeHtml(banner.pool_name)}</small>` : '';
  const role = entryRoleLabel(banner.entry_role);
  return `
    <div class="banner-chip ${bannerVisualClass(banner)}${banner.is_debut === true ? ' is-debut' : ''}">
      <span class="banner-character">${escapeHtml(character)}${renderDebutTag(banner)}</span>
      <span class="banner-type">${escapeHtml(role+' · '+poolTypeLabel(banner.pool_type))}</span>
      ${poolName}
      <small>${escapeHtml(windowText)}${banner.start_at && banner.end_at ? ' · '+escapeHtml(classifyWindow(banner.start_at,banner.end_at).label) : ''}</small>
      ${playerNote(banner.note) ? '<small>'+escapeHtml(playerNote(banner.note))+'</small>' : ''}
    </div>`;
}

function orderBanner(a,b) {
  const rank = {featured_new:0,featured_rerun:1,featured:2,pool_option:3,standard_addition:4};
  return String(a.start_at||a.start_date||'9999').localeCompare(String(b.start_at||b.start_date||'9999')) ||
    (rank[a.entry_role]??9)-(rank[b.entry_role]??9) ||
    String(a.pool_name||'').localeCompare(String(b.pool_name||''),'zh-CN');
}

function renderBannerGroups(banners = []) {
  if (!Array.isArray(banners) || !banners.length) {
    return '<div class="banner-empty">暂无卡池 / 寻访记录</div>';
  }

  const grouped = banners.reduce((acc, banner) => {
    const key = phaseKey(banner.phase);
    acc[key] = acc[key] || [];
    acc[key].push(banner);
    return acc;
  }, {});

  const order = ['whole_version', 'first_half', 'second_half', 'independent', 'standard', 'other'];
  return `
    <div class="version-banners">
      ${order.filter((key) => grouped[key]?.length).map((key) => `
        <section class="banner-phase ${key}">
          <div class="phase-head">
            <span>${escapeHtml(phaseLabel(key, grouped[key][0]?.phase))}</span>
            <small>${grouped[key].length} 个角色条目</small>
          </div>
          <div class="banner-list">${grouped[key].sort(orderBanner).map(renderBannerChip).join('')}</div>
        </section>
      `).join('')}
    </div>`;
}

function renderAcquisitions(acquisitions = []) {
  if (!Array.isArray(acquisitions) || !acquisitions.length) return '';
  return `
    <section class="version-acquisitions">
      <div class="phase-head">
        <span>非卡池获取</span>
        <small>${acquisitions.length} 个获取条目</small>
      </div>
      <div class="banner-list">
        ${acquisitions.map((item) => {
          const character = item.character_name || item.character_name_raw || '未命名角色';
          const windowText = formatWindow(item.start_at, item.end_at);
          return `
            <div class="banner-chip other acquisition-chip${item.is_debut === true ? ' is-debut' : ''}">
              <span class="banner-character">${escapeHtml(character)}${renderDebutTag(item)}</span>
              <span class="banner-type">${escapeHtml(acquisitionTypeLabel(item.acquisition_type))}</span>
              ${windowText ? `<small>时间：${escapeHtml(windowText)}</small>` : ''}
              ${playerNote(item.note) ? `<small>${escapeHtml(playerNote(item.note))}</small>` : ''}
            </div>`;
        }).join('')}
      </div>
    </section>`;
}

const PHASE_OPTIONS = [
  ['whole_version', '整版本'],
  ['first_half', '上半'],
  ['second_half', '下半'],
  ['independent', '独立时段'],
  ['standard', '常驻'],
  ['other', '其他']
];

const POOL_TYPE_OPTIONS = [
  ['limited', '限定池'],
  ['rerun', '复刻池'],
  ['collab', '联动池'],
  ['standard', '常驻池'],
  ['restructured', '重构寻访'],
  ['custom', '定制池'],
  ['selector', '自选池'],
  ['other', '其他池']
];

const ENTRY_ROLE_OPTIONS = [
  ['featured_new', '新角色 UP'],
  ['featured_rerun', '复刻 UP'],
  ['featured', 'UP / 主推'],
  ['standard_addition', '常驻追加'],
  ['pool_option', '可选角色'],
  ['other', '其他身份']
];

const FEATURED_OPTIONS = [
  ['true', '是'],
  ['false', '否']
];

const ACQUISITION_TYPE_OPTIONS = [
  ['login_reward', '登录赠送'],
  ['event_reward', '活动赠送'],
  ['mail_reward', '邮件赠送'],
  ['selector', '自选获取'],
  ['shop_exchange', '商店兑换'],
  ['story_reward', '剧情获取'],
  ['other', '其他']
];

function optionList(options, value) {
  const current = String(value ?? '');
  const hasCurrent = options.some(([optionValue]) => optionValue === current);
  const normalizedOptions = current && !hasCurrent ? [[current, current], ...options] : options;
  return normalizedOptions.map(([optionValue, label]) => (
    `<option value="${escapeHtml(optionValue)}"${optionValue === current ? ' selected' : ''}>${escapeHtml(label)}</option>`
  )).join('');
}

function normalizeBanners(banners) {
  return Array.isArray(banners) && banners.length
    ? banners
    : [{ phase: 'first_half', pool_type: 'limited', entry_role: 'featured_new', is_featured: true, character_name: '', pool_name: '', start_at: '', end_at: '', note: '' }];
}

function renderBannerRow(banner = {}) {
  const character = banner.character_name || banner.character_name_raw || banner.name || '';
  return `
    <div class="structured-row banner-edit-row" data-banner-row>
      <input type="hidden" data-banner-field="id" value="${escapeHtml(banner.id || '')}" />
      <label>阶段 <select data-banner-field="phase">${optionList(PHASE_OPTIONS, banner.phase || 'first_half')}</select></label>
      <label>池类型 <select data-banner-field="pool_type">${optionList(POOL_TYPE_OPTIONS, banner.pool_type || 'limited')}</select></label>
      <label>角色身份 <select data-banner-field="entry_role">${optionList(ENTRY_ROLE_OPTIONS, banner.entry_role || 'featured_new')}</select></label>
      <label>是否 UP <select data-banner-field="is_featured">${optionList(FEATURED_OPTIONS, String(banner.is_featured !== false))}</select></label>
      <label>池名 <input data-banner-field="pool_name" value="${escapeHtml(banner.pool_name || '')}" placeholder="可留空：冬猎 / 独家重映" /></label>
      <label>角色 <input data-banner-field="character_name" value="${escapeHtml(character)}" placeholder="角色名" /></label>
      <label>开始日期（JST） <input type="date" data-banner-field="start_date" value="${escapeHtml(banner.start_date || '')}" /></label>
      <label>结束日期（JST） <input type="date" data-banner-field="end_date" value="${escapeHtml(banner.end_date || '')}" /></label>
      <label>开始时间 <input data-banner-field="start_at" value="${escapeHtml(banner.start_at || '')}" placeholder="2026-09-24T12:00:00+08:00" /></label>
      <label>结束时间 <input data-banner-field="end_at" value="${escapeHtml(banner.end_at || '')}" placeholder="未知就留空，不要猜" /></label>
      <label class="row-wide">备注 <input data-banner-field="note" value="${escapeHtml(banner.note || '')}" placeholder="只写必要规则或特殊获取条件（可留空）" /></label>
      <button type="button" class="ghost remove-row" data-remove-banner>删除</button>
    </div>`;
}

function renderBannerEditor(banners) {
  return `
    <section class="structured-editor wide" aria-label="版本卡池">
      <div class="structured-head">
        <div>
          <strong>卡池 / 寻访</strong>
          <span>阶段、池类型、角色身份分别填写。免费赠送独立记录；日期与精确时刻分开，来源记录区服及原始时区。</span>
        </div>
        <button type="button" id="addVersionBanner" class="secondary add-row">添加池内角色</button>
      </div>
      <div id="versionBannerRows" class="structured-list">
        ${normalizeBanners(banners).map(renderBannerRow).join('')}
      </div>
    </section>`;
}

function emptyBannerRow(row) {
  row.querySelectorAll('[data-banner-field]').forEach((input) => {
    const field = input.dataset.bannerField;
    input.value = field === 'phase' ? 'first_half'
      : field === 'pool_type' ? 'limited'
        : field === 'entry_role' ? 'featured_new'
          : field === 'is_featured' ? 'true' : '';
  });
}

function bindBannerEditor(form) {
  const list = form.querySelector('#versionBannerRows');
  form.querySelector('#addVersionBanner').addEventListener('click', () => {
    list.insertAdjacentHTML('beforeend', renderBannerRow());
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-banner]');
    if (!button) return;
    const row = button.closest('[data-banner-row]');
    if (list.querySelectorAll('[data-banner-row]').length <= 1) emptyBannerRow(row);
    else row.remove();
  });
}

function collectBanners(form) {
  return [...form.querySelectorAll('[data-banner-row]')].map((row) => {
    const value = (field) => row.querySelector(`[data-banner-field="${field}"]`)?.value.trim() || '';
    const banner = {
      id: value('id'),
      phase: value('phase'),
      start_date: value('start_date'),
      end_date: value('end_date'),
      pool_type: value('pool_type'),
      entry_role: value('entry_role'),
      pool_name: value('pool_name'),
      is_featured: value('entry_role') !== 'pool_option' && !(value('entry_role') === 'standard_addition' && value('phase') === 'standard') && value('is_featured') !== 'false',
      character_name: value('character_name'),
      start_at: value('start_at'),
      end_at: value('end_at'),
      note: value('note')
    };
    return banner.character_name || banner.note ? banner : null;
  }).filter(Boolean);
}

function normalizeAcquisitions(items) {
  return Array.isArray(items) && items.length
    ? items
    : [{ acquisition_type: 'event_reward', character_name: '', start_at: '', end_at: '', note: '' }];
}

function renderAcquisitionRow(item = {}) {
  const character = item.character_name || item.character_name_raw || '';
  return `
    <div class="structured-row banner-edit-row" data-acquisition-row>
      <label>获取方式 <select data-acquisition-field="acquisition_type">${optionList(ACQUISITION_TYPE_OPTIONS, item.acquisition_type || 'event_reward')}</select></label>
      <label>角色 <input data-acquisition-field="character_name" value="${escapeHtml(character)}" placeholder="角色名" /></label>
      <label>开始时间 <input data-acquisition-field="start_at" value="${escapeHtml(item.start_at || '')}" placeholder="未知可留空" /></label>
      <label>结束时间 <input data-acquisition-field="end_at" value="${escapeHtml(item.end_at || '')}" placeholder="未知可留空" /></label>
      <label class="row-wide">备注 <input data-acquisition-field="note" value="${escapeHtml(item.note || '')}" placeholder="登录送 / 活动满潜 / 自选规则等" /></label>
      <button type="button" class="ghost remove-row" data-remove-acquisition>删除</button>
    </div>`;
}

function renderAcquisitionEditor(items) {
  return `
    <section class="structured-editor wide" aria-label="非卡池获取">
      <div class="structured-head">
        <div>
          <strong>非卡池获取</strong>
          <span>登录赠送、活动赠送、自选、兑换等单独维护；即使角色以后进入常驻池，也可以同时保留这条获取记录。</span>
        </div>
        <button type="button" id="addVersionAcquisition" class="secondary add-row">添加获取方式</button>
      </div>
      <div id="versionAcquisitionRows" class="structured-list">
        ${normalizeAcquisitions(items).map(renderAcquisitionRow).join('')}
      </div>
    </section>`;
}

function emptyAcquisitionRow(row) {
  row.querySelectorAll('[data-acquisition-field]').forEach((input) => {
    input.value = input.dataset.acquisitionField === 'acquisition_type' ? 'event_reward' : '';
  });
}

function bindAcquisitionEditor(form) {
  const list = form.querySelector('#versionAcquisitionRows');
  form.querySelector('#addVersionAcquisition').addEventListener('click', () => {
    list.insertAdjacentHTML('beforeend', renderAcquisitionRow());
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-acquisition]');
    if (!button) return;
    const row = button.closest('[data-acquisition-row]');
    if (list.querySelectorAll('[data-acquisition-row]').length <= 1) emptyAcquisitionRow(row);
    else row.remove();
  });
}

function collectAcquisitions(form) {
  return [...form.querySelectorAll('[data-acquisition-row]')].map((row) => {
    const value = (field) => row.querySelector(`[data-acquisition-field="${field}"]`)?.value.trim() || '';
    const item = {
      acquisition_type: value('acquisition_type'),
      character_name: value('character_name'),
      start_at: value('start_at'),
      end_at: value('end_at'),
      note: value('note')
    };
    return item.character_name || item.note ? item : null;
  }).filter(Boolean);
}

function collectAcquisitionsFromData(items) {
  return items.map(item => ({acquisition_type:item.acquisition_type || 'event_reward', character_name:item.character_name || item.character_name_raw || '', start_at:item.start_at || '', end_at:item.end_at || '', note:item.note || ''}));
}

function openEditor(data = {}) {
  const editor = $('#versionEditor');
  editor.innerHTML = `
    <div class="editor-header">
      <div>
        <p class="kicker">VERSION RECORD</p>
        <h2 id="versionEditorTitle">${data.id ? '编辑版本' : '新增版本'}</h2>
      </div>
      <button type="button" id="closeVersionEditor" class="icon-button" aria-label="关闭版本编辑器">×</button>
    </div>
    <form id="versionForm" class="editor-form">
      <div class="editor-body form-grid">
        <input type="hidden" name="id" value="${escapeHtml(data.id || '')}" />
        <label>游戏 code <select name="game_code" data-autofocus required><option value="">请选择 α 核心 / β 伴随 / γ 自由游戏</option>${dbGameOptions().map(g=>'<option value="'+escapeHtml(g.game_code)+'"'+([g.game_code,g.game_code_full,g.game_title].includes(data.game_code)?' selected':'')+'>'+escapeHtml(dbGameLabel(g))+'</option>').join('')}</select></label>
        <label>版本号 <input name="version_no" required value="${escapeHtml(data.version_no || '')}" /></label>
        <label>版本名 <input name="version_name" value="${escapeHtml(data.version_name || '')}" /></label>
        <label>开始日期 <input name="start_date" type="date" value="${escapeHtml(data.start_date || '')}" /></label>
        <label>结束日期 <input name="end_date" type="date" value="${escapeHtml(data.end_date || '')}" /></label>
        <label class="wide legacy-json-field">卡池 JSON
          <textarea name="banners">${escapeHtml(JSON.stringify(data.banners || [], null, 2))}</textarea>
        </label>
        <label class="wide">故事梗概 + 重大变更 <textarea name="note" placeholder="故事梗概：…&#10;重大变更：…">${escapeHtml(data.note || '')}</textarea></label>
        <pre id="versionSaveLog" class="log wide" aria-live="polite"></pre>
      </div>
      <div class="button-row editor-footer">
        <button type="submit">保存版本</button>
        <button type="button" id="cancelVersionEdit" class="ghost">取消</button>
      </div>
    </form>
  `;

  const legacyBannersLabel = editor.querySelector('textarea[name="banners"]')?.closest('label');
  if (legacyBannersLabel) {
    legacyBannersLabel.insertAdjacentHTML('afterend', `${renderBannerEditor(data.banners || [])}${renderAcquisitionEditor(data.acquisitions || [])}`);
    legacyBannersLabel.remove();
  }

  editor.setAttribute('role', 'dialog');
  editor.setAttribute('aria-modal', 'true');
  editor.setAttribute('aria-labelledby', 'versionEditorTitle');
  $('#closeVersionEditor').addEventListener('click', () => closeDrawer(editor));
  $('#cancelVersionEdit').addEventListener('click', () => closeDrawer(editor));
  bindBannerEditor($('#versionForm'));
  bindAcquisitionEditor($('#versionForm'));
  const showSaveFeedback = bindEditorSaveFeedback($('#versionForm'));
  openDrawer(editor);

  $('#versionForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitButton = event.currentTarget.querySelector('[type="submit"]');
    showSaveFeedback('正在保存版本…', 'progress');

    await withBusy(submitButton, '保存中...', async () => {
      try {
        const listContext = captureListContext($('#versionResults'));
        const form = readForm(event.currentTarget);
        const payload = {
          id: form.id || null,
          game_code: form.game_code,
          version_no: form.version_no,
          version_name: form.version_name,
          start_date: form.start_date,
          end_date: form.end_date,
          note: form.note,
          confirm_banner_removals: true,
          banners: collectBanners(event.currentTarget),
          acquisitions: collectAcquisitions(event.currentTarget)
        };

        if (!payload.id) {
          const existing = await API.searchVersions({
            keyword: payload.version_no,
            game_code: payload.game_code,
            limit: VERSION_SEARCH_LIMIT
          });
          assertNewVersionUnique(normalizeRows(existing), payload);
        }

        if (data.id && JSON.stringify(payload.acquisitions) === JSON.stringify(collectAcquisitionsFromData(data.acquisitions || []))) delete payload.acquisitions;
        if (data.id && (data.banners || []).some(b => b.id && !payload.banners.some(n => n.id === b.id)) && !window.confirm('确认移除未保留的卡池条目？')) return;
        const result = await API.saveVersion(payload);
        await searchVersions({ visibleCount: listContext.visibleCount, revealId: result.id });
        closeDrawer(editor, { restoreFocus: false });
        restoreListContext($('#versionResults'), listContext, { focusId: result.id, highlight: true });
        showToast(data.id ? '版本已保存，卡池与非卡池获取已同步。' : '版本已新增并定位。');
      } catch (error) {
        const message = error?.message || String(error);
        log($('#versionSaveLog'), message);
        showSaveFeedback(`保存失败：${message}`, 'error');
      }
    });
  });
}

export async function searchVersions({ visibleCount = 0, revealId = '' } = {}) {
  const container = $('#versionResults');
  const controls = $('#versionResultControls');
  persistFilters('versions', FILTERS);
  controls.hidden = true;
  renderListState(container, '查询中...');

  try {
    const rows = await API.searchVersions({
      keyword: $('#versionKeyword').value.trim(),
      game_code: readGameFilter('#versionGame', '#versionGameCustom'),
      limit: VERSION_SEARCH_LIMIT
    });
    const list = normalizeRows(rows);
    versionRows = new Map(list.map((row) => [String(row.id), row]));
    if (!list.length) {
      renderListState(container, '没有结果。');
      return;
    }

    renderProgressiveList(container, list, (row) => `
      <article class="item version-card" data-item-id="${escapeHtml(row.id)}" data-game-code="${escapeHtml(row.game_code || '')}" data-card-kind="version" tabindex="-1">
        ${renderGameCardPlate(row.game_code || row.game_title, 'version', dbGameOptions())}
        <div class="item-head version-head">
          <div class="item-summary">
            <div class="item-title version-title">
              <span class="version-no">${escapeHtml(row.version_no || '')}</span>
              <span>${escapeHtml(row.version_name || '未命名版本')}</span>
            </div>
            ${renderMeta([row.game_code, formatVersionWindow(row)])}
          </div>
          <div class="actions collapsible-actions">
            ${renderCollapseButton(`${row.version_no || ''} ${row.version_name || ''}`.trim() || '版本详情')}
            <button type="button" data-edit-version="${escapeHtml(row.id)}" class="secondary">编辑</button>
            <button type="button" data-delete-version="${escapeHtml(row.id)}" class="danger">删除</button>
          </div>
        </div>
        <div class="item-content" data-card-content>
          <div class="item-content-title">版本详情</div>
          <nav class="db-related-links" aria-label="创作研究关联"><a href="../intelligence/?cap=game.version&amp;type=version&amp;entity=${encodeURIComponent(row.id)}" target="_blank" rel="noopener">Notion 与研究 Chat ↗</a><a href="../research-reference/?type=version&amp;entity=${encodeURIComponent(row.id)}" target="_blank" rel="noopener">加入创作项目 ↗</a></nav>
          ${renderDebutSummary(row)}
          ${renderVersionNote(row)}
          ${renderBannerGroups(row.banners || [])}
          ${renderAcquisitions(row.acquisitions || [])}
        </div>
      </article>`, {
      visibleCount,
      revealId,
      itemLabel: '个版本',
      afterRender: () => applySavedCardState(container, COLLAPSE_KEY)
    });
    controls.hidden = false;
  } catch (error) {
    renderListState(container, error.message, 'error');
  }
}

export function initVersions() {
  const searchButton = $('#searchVersionBtn');
  const runSearch = () => {
    if (searchButton.disabled) return;
    return withBusy(searchButton, '搜索中...', searchVersions);
  };
  bindPersistentFilters('versions', FILTERS);
  bindGameFilter('#versionGame', '#versionGameCustom');
  bindSelectAutoSearch(['#versionGame'], runSearch);
  bindClearFilters('#clearVersionFilters', Object.keys(FILTERS), runSearch);
  bindCollapsibleCards($('#versionResults'), COLLAPSE_KEY);
  bindCollapseAllControls($('#versionResultControls'), $('#versionResults'), COLLAPSE_KEY);
  searchButton.addEventListener('click', runSearch);
  bindEnterSearch(searchButton.closest('.toolbar'), searchButton, '搜索中...', searchVersions);
  $('#newVersionBtn').addEventListener('click', () => openEditor({ banners: [], acquisitions: [] }));
  $('#versionResults').addEventListener('click', async (event) => {
    const editButton = event.target.closest('[data-edit-version]');
    const deleteButton = event.target.closest('[data-delete-version]');

    if (editButton) openEditor(versionRows.get(editButton.dataset.editVersion) || {});

    if (deleteButton && window.confirm('确定删除这个版本？')) {
      await withBusy(deleteButton, '删除中...', async () => {
        try {
          const card = deleteButton.closest('.item');
          const neighborId = card?.nextElementSibling?.dataset.itemId || card?.previousElementSibling?.dataset.itemId || '';
          const listContext = captureListContext($('#versionResults'), neighborId);
          await API.deleteVersion({ id: deleteButton.dataset.deleteVersion });
          await searchVersions({ visibleCount: listContext.visibleCount, revealId: neighborId });
          restoreListContext($('#versionResults'), listContext, { focusId: neighborId });
          showToast('版本已删除，列表位置已保留。');
        } catch (error) {
          renderListState($('#versionResults'), error.message, 'error');
        }
      });
    }
  });
}
