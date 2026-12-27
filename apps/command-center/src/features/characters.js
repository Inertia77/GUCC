import { renderGameCardPlate } from '../game-card-plate.js';
import { API, dbGameLabel, dbGameOptions } from '../api.js?v=sa1';
import { getSession, isLoggedIn } from '../auth.js';
import { snapshotIdentity, readCharacterSnapshot, writeCharacterSnapshot, clearCharacterSnapshot } from '../character-snapshot.mjs';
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
  renderLinks,
  renderListState,
  renderMeta,
  renderCollapseButton,
  renderRichText,
  renderProgressiveList,
  restoreListContext,
  showToast,
  withBusy
} from '../ui.js';
import { bindPersistentFilters, persistFilters } from '../ux-state.js';
import { renderFixedFieldOptions, displayCharacterStatus } from '../fixed-field-options.js?v=2';
import { initCharacterStatusWizard } from './character-status-wizard.js?v=2';
import { assertNewCharacterUnique } from '../record-guards.mjs';
import {
  bindClearFilters,
  bindGameFilter,
  bindSelectAutoSearch,
  matchesStatus,
  readGameFilter
} from '../search-filters.js';

const DEFAULT_LINK_RELATION_TYPE = 'official_profile';
const CHARACTER_SEARCH_LIMIT = 1000;
const CHARACTER_PAGE_SIZE = 24;
const FILTERS = {
  '#charKeyword': 'cq',
  '#charGame': 'cg',
  '#charGameCustom': 'cgx',
  '#charResearchStatus': 'crs',
  '#charBuildStatus': 'cbs'
};
const COLLAPSE_KEY = 'characters';

function createEmptyLink() {
  return {
    title: '',
    url: '',
    relation_type: DEFAULT_LINK_RELATION_TYPE,
    source: '',
    note: ''
  };
}

function normalizeLinks(links) {
  return Array.isArray(links) && links.length ? links : [createEmptyLink()];
}

function renderLinkRow(link = createEmptyLink()) {
  return `
    <div class="structured-row" data-link-row>
      <label>链接标题 <input data-link-field="title" value="${escapeHtml(link.title || link.resource_title || '')}" placeholder="官方资料 / 先行研究" /></label>
      <label>URL <input data-link-field="url" value="${escapeHtml(link.url || link.resource_url || '')}" placeholder="https://..." /></label>
      <label>关系类型 <input data-link-field="relation_type" value="${escapeHtml(link.relation_type || '')}" placeholder="official_profile / research / guide" /></label>
      <label>来源 <input data-link-field="source" value="${escapeHtml(link.source || '')}" placeholder="wiki / bbs / docs" /></label>
      <label class="row-wide">备注 <input data-link-field="note" value="${escapeHtml(link.note || '')}" placeholder="可留空" /></label>
      <button type="button" class="ghost remove-row" data-remove-link>删除</button>
    </div>`;
}

function renderLinkEditor(links) {
  return `
    <section class="structured-editor wide" aria-label="角色链接">
      <div class="structured-head">
        <div>
          <strong>角色链接</strong>
          <span>按字段填写，保存时自动转换成 links JSON 数组。</span>
        </div>
        <button type="button" id="addCharLink" class="secondary add-row">添加链接</button>
      </div>
      <div id="charLinkRows" class="structured-list">
        ${normalizeLinks(links).map(renderLinkRow).join('')}
      </div>
    </section>`;
}

function emptyLinkRow(row) {
  row.querySelectorAll('[data-link-field]').forEach((input) => {
    input.value = input.dataset.linkField === 'relation_type' ? DEFAULT_LINK_RELATION_TYPE : '';
  });
}

function bindLinkEditor(form) {
  const list = form.querySelector('#charLinkRows');
  form.querySelector('#addCharLink').addEventListener('click', () => {
    list.insertAdjacentHTML('beforeend', renderLinkRow());
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-link]');
    if (!button) return;
    const row = button.closest('[data-link-row]');
    if (list.querySelectorAll('[data-link-row]').length <= 1) emptyLinkRow(row);
    else row.remove();
  });
}

function collectLinks(form) {
  return [...form.querySelectorAll('[data-link-row]')].map((row, index) => {
    const value = (field) => row.querySelector(`[data-link-field="${field}"]`)?.value.trim() || '';
    const link = {
      title: value('title'),
      url: value('url'),
      relation_type: value('relation_type'),
      source: value('source'),
      note: value('note')
    };
    // New/edit forms always render one empty row with a default relation_type.
    // That selector alone is not a real link: otherwise every character with
    // zero resources becomes impossible to save ("URL required").
    const hasAnyValue = Boolean(
      link.title || link.url || link.source || link.note
      || (link.relation_type && link.relation_type !== DEFAULT_LINK_RELATION_TYPE)
    );
    if (hasAnyValue && !link.url) throw new Error(`第 ${index + 1} 条链接需要填写 URL。`);
    return hasAnyValue ? link : null;
  }).filter(Boolean);
}

function renderCharacterTitle(row) {
  const names = row.names || row.localized_names || {};
  const primaryName = String(row.character_name || row.name || '').trim();
  const fullName = String(row.full_name || row.character_full_name || primaryName).trim() || primaryName;
  const localizedNames = [
    { label: 'EN', lang: 'en', value: names.en || row.en_name },
    { label: 'JP', lang: 'ja', value: names.jp || names.ja || row.jp_name || row.ja_name },
    { label: 'KR', lang: 'ko', value: names.kr || names.ko || row.kr_name || row.ko_name }
  ].filter((item) => String(item.value || '').trim());

  return `
    <div class="item-title character-title">
      <div class="character-title-mainline">
        <span class="character-title-primary">${escapeHtml(primaryName)}</span>
        ${localizedNames.length ? `
          <span class="character-title-localized" aria-label="英文、日文、韩文角色名">
            ${localizedNames.map((item) => `
              <span class="character-localized-name">
                <span class="character-localized-label">${item.label}</span>
                <span lang="${item.lang}">${escapeHtml(String(item.value).trim())}</span>
              </span>`).join('')}
          </span>` : ''}
      </div>
      <span class="character-title-full" aria-label="中文全名">
        <span class="character-full-name-label">全名</span>
        <span>${escapeHtml(fullName)}</span>
      </span>
    </div>`;
}

function renderCharacterNotes(row) {
  const notes = [
    { label: '角色简介', value: row.note || row.character_note },
    { label: '研究 / 养成备注', value: row.research_note },
    { label: '当前评价备注', value: row.evaluation_note }
  ].filter((item) => String(item.value || '').trim());

  if (!notes.length) return '';
  return `
    <div class="note-stack" aria-label="角色备注">
      ${notes.map((item) => `
        <section class="note-block">
          <div class="note-label">${escapeHtml(item.label)}</div>
          ${renderRichText(item.value)}
        </section>`).join('')}
    </div>`;
}

function renderBuildGuides(row) {
  const guides = row.build_guides;
  if (!Array.isArray(guides) || !guides.length) {
    return '<section class="character-build-guide build-guide-empty"><strong>养成指南</strong><small>' + (Array.isArray(guides) ? '尚未补录可靠养成方案' : '养成指南暂未同步') + '</small></section>';
  }
  const list = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
  const esc = value => escapeHtml(String(value ?? ''));
  const textBlock = (label, value) => value ? '<div class="build-guide-text"><b>' + esc(label) + '</b><p>' + esc(value) + '</p></div>' : '';
  const kindLabel = {cap:'机制上限',conditional:'条件目标',recommended:'参考面板'};
  const reviewLabel = {partial:'部分核验',reviewed:'已核验',stale:'版本待复核'};
  return '<details class="character-build-guide" open><summary>养成指南 <small>' + guides.length + ' 套方案</small></summary>' +
    list(guides).map(guide => {
      const equipment=list(guide.equipment), main=list(guide.main_stats), targets=list(guide.stat_targets);
      return '<section class="build-guide-plan">' +
        '<div class="build-guide-heading"><strong>' + esc(guide.title) + '</strong><span>' + esc(reviewLabel[guide.review_status] || '待核验') + '</span></div>' +
        '<div class="build-guide-context">' + [guide.server_scope, guide.version_context, guide.checked_on ? '资料核对 '+guide.checked_on : ''].filter(Boolean).map(esc).join(' · ') + '</div>' +
        (list(guide.sources).length ? '<div class="build-guide-sources"><b>养成资料</b>'+renderLinks(list(guide.sources))+'</div>' : '') +
        textBlock('适用条件',guide.conditions) +
        (equipment.length ? '<h4>推荐装备</h4><div class="build-guide-equipment">' + equipment.map(x=>'<div><b>'+esc(x.label)+'</b><p>'+esc(x.recommended)+'</p>'+(x.alternative?'<small>替代：'+esc(x.alternative)+'</small>':'')+'</div>').join('')+'</div>' : '') +
        (main.length ? '<h4>主词条</h4><div class="build-guide-mainstats">' + main.map(x=>'<div><small>'+esc(x.slot)+'</small><b>'+esc(x.stat)+'</b></div>').join('')+'</div>' : '') +
        (targets.length ? '<h4>核心面板要求</h4><div class="build-guide-targets">' + targets.map(x=>'<div class="build-guide-target"><div><b>'+esc(x.stat)+'</b><small>'+esc(kindLabel[x.kind]||'参考目标')+'</small></div><strong>'+esc(x.target)+'</strong><p>'+esc(x.basis)+'</p><small>'+esc(x.reason)+'</small></div>').join('')+'</div>' : '') +
        textBlock('副词条优先级',guide.substat_priority)+textBlock('达标后继续堆什么',guide.after_targets)+textBlock('技能加点',guide.skill_priority)+textBlock('适用限制',guide.notes)+
      '</section>';
    }).join('')+'</details>';
}

async function openQuickStatus(id) {
  const owner=characterOwner();
  const findRevision=async()=>{
    const rows=await API.characterVerifications();
    if(!Array.isArray(rows))throw Error('无法核对角色状态版本');
    return rows.find(v=>v.character_id===id)?.updated_at||null;
  };
  const revision=await findRevision();
  const data=await API.getCharacterDetail({id});
  if(!data||String(data.id)!==id||characterOwner()!==owner||!owner||revision!==await findRevision())throw Error('角色状态已变化，请重新打开');
  const editor=$('#characterEditor');
  editor.innerHTML=`
    <div class="editor-header"><div><p class="kicker">ATLAS / PROGRESS</p><h2 id="characterEditorTitle">${escapeHtml(data.character_name||data.name||'角色')} · 快捷状态</h2></div><button type="button" class="icon-button" data-quick-close aria-label="关闭快捷状态">×</button></div>
    <form id="quickCharStatusForm" class="editor-form">
      <div class="editor-body form-grid">
        <label>研究状态<select name="research_status" required data-autofocus>${renderFixedFieldOptions('characterResearchStatus',data.research_status)}</select></label>
        <label>养成状态<select name="build_status" required>${renderFixedFieldOptions('characterBuildStatus',data.build_status)}</select></label>
        <p class="hint wide">只更新这位角色的两个状态与人工核验记录。其他资料、备注及链接不变。</p>
        <p class="wide" role="status" data-quick-feedback></p>
      </div>
      <div class="button-row editor-footer"><button type="submit">确认并保存状态</button><button type="button" class="ghost" data-quick-close>取消</button></div>
    </form>`;
  editor.setAttribute('role','dialog');editor.setAttribute('aria-modal','true');editor.setAttribute('aria-labelledby','characterEditorTitle');
  editor.querySelectorAll('[data-quick-close]').forEach(b=>b.addEventListener('click',()=>closeDrawer(editor)));
  const form=editor.querySelector('#quickCharStatusForm'),feedback=form.querySelector('[data-quick-feedback]');
  openDrawer(editor);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('[type=submit]');
    if(button.disabled)return;
    const values=readForm(form),context=captureListContext($('#characterResults'),id);
    let writeAttempted=false;
    await withBusy(button,'核对并保存中…',async()=>{
      try{
        if(characterOwner()!==owner||!isLoggedIn())throw Error('登录身份已变化，请重新打开');
        const payload={id,research_status:values.research_status,build_status:values.build_status,verification_source:'human_ui',expected_updated_at:revision};
        writeAttempted=true;
        const result=await API.verifyCharacterStatus(payload);
        const after=await API.getCharacterDetail({id});
        const verifications=await API.characterVerifications();
        const verified=verifications.find(v=>v.character_id===id);
        if(String(result?.id)!==id||String(after?.id)!==id||after.research_status!==payload.research_status||after.build_status!==payload.build_status||!verified?.verified_at||characterOwner()!==owner)throw Error('写入后回读未确认，请重新核对');
        await searchCharacters({visibleCount:context.visibleCount,revealId:id});
        closeDrawer(editor,{restoreFocus:false});
        restoreListContext($('#characterResults'),context,{focusId:id,highlight:true});
        showToast('角色状态已保存并回读核对。');
      }catch(error){
        feedback.textContent=(writeAttempted?'保存未获确认，请关闭后重新读取状态，勿重复提交：':'未保存：')+(error?.message||String(error));
        if(writeAttempted)form.dataset.retryBlocked='true';
      }
    });
    if(form.dataset.retryBlocked)button.disabled=true;
  });
}

function openEditor(data = {}) {
  const names = data.names || data.localized_names || {};
  const links = data.links || data.resources || [];
  const editor = $('#characterEditor');

  editor.innerHTML = `
    <div class="editor-header">
      <div>
        <p class="kicker">CHARACTER RECORD</p>
        <h2 id="characterEditorTitle">${data.id ? '编辑角色' : '新增角色'}</h2>
      </div>
      <button type="button" id="closeCharEditor" class="icon-button" aria-label="关闭角色编辑器">×</button>
    </div>
    <form id="charForm" class="editor-form">
      <div class="editor-body form-grid">
        <input type="hidden" name="id" value="${escapeHtml(data.id || '')}" />
        <label>游戏 code / short_code <select name="game_code" data-autofocus required><option value="">请选择 α 核心 / β 伴随 / γ 自由游戏</option>${dbGameOptions().map(g=>'<option value="'+escapeHtml(g.game_code)+'"'+([g.game_code,g.game_code_full,g.game_title].includes(data.game_code)?' selected':'')+'>'+escapeHtml(dbGameLabel(g))+'</option>').join('')}</select></label>
        <label>中文主名 / 游戏常用名 <input name="name" required value="${escapeHtml(data.name || data.character_name || '')}" placeholder="例：庄方宜 / 洛克茜 / 雪御前" /></label>
        <label>中文全名 <input name="full_name" value="${escapeHtml(data.full_name || data.character_full_name || data.name || data.character_name || '')}" placeholder="可与主名一致；例：庄方宜 / 源雪姬" /></label>
        <label>上线时间 <input type="date" name="release_date" value="${escapeHtml(data.release_date || '')}" /></label>
        <label>属性 <input name="element" value="${escapeHtml(data.element || '')}" /></label>
        <label>职业 <input name="profession" value="${escapeHtml(data.profession || '')}" /></label>
        <label>性别 <input name="sex" value="${escapeHtml(data.sex || '')}" /></label>
        <label>稀有度 <input name="rarity" value="${escapeHtml(data.rarity || '')}" /></label>
        <label>研究状态
          <select name="research_status" required>${renderFixedFieldOptions('characterResearchStatus', data.research_status)}</select>
        </label>
        <label>养成状态
          <select name="build_status" required>${renderFixedFieldOptions('characterBuildStatus', data.build_status)}</select>
        </label>
        <label>LIKE 度 <input name="like_level" value="${escapeHtml(data.like_level || '')}" /></label>
        <label>定位 <input name="role_type" value="${escapeHtml(data.role_type || '')}" /></label>
        <label>战力度 <input name="power_rank" value="${escapeHtml(data.power_rank || '')}" /></label>
        <label class="wide">角色备注 <textarea name="note">${escapeHtml(data.note || data.character_note || '')}</textarea></label>
        <label class="wide">研究/养成备注 <textarea name="research_note">${escapeHtml(data.research_note || '')}</textarea></label>
        <label class="wide">当前评价备注 <textarea name="evaluation_note">${escapeHtml(data.evaluation_note || '')}</textarea></label>
        <label>JP 名 <input name="jp_name" value="${escapeHtml(names.jp || data.jp_name || '')}" /></label>
        <label>EN 名 <input name="en_name" value="${escapeHtml(names.en || data.en_name || '')}" /></label>
        <label>KR 名 <input name="kr_name" value="${escapeHtml(names.kr || data.kr_name || '')}" /></label>
        <label class="wide">链接 JSON（必须是数组，可留空）
          <textarea name="links" placeholder='[{"title":"先行研究","url":"https://...","relation_type":"research"}]'>${escapeHtml(JSON.stringify(links, null, 2))}</textarea>
        </label>
        <pre id="charSaveLog" class="log wide" aria-live="polite"></pre>
      </div>
      <div class="button-row editor-footer">
        <button type="submit">保存角色</button>
        <button type="button" id="cancelCharEdit" class="ghost">取消</button>
      </div>
    </form>
  `;

  const legacyLinksLabel = editor.querySelector('textarea[name="links"]')?.closest('label');
  if (legacyLinksLabel) {
    legacyLinksLabel.insertAdjacentHTML('afterend', renderLinkEditor(links));
    legacyLinksLabel.remove();
  }

  editor.setAttribute('role', 'dialog');
  editor.setAttribute('aria-modal', 'true');
  editor.setAttribute('aria-labelledby', 'characterEditorTitle');
  $('#closeCharEditor').addEventListener('click', () => closeDrawer(editor));
  $('#cancelCharEdit').addEventListener('click', () => closeDrawer(editor));
  bindLinkEditor($('#charForm'));
  const showSaveFeedback = bindEditorSaveFeedback($('#charForm'));
  openDrawer(editor);
  $('#charForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitButton = event.currentTarget.querySelector('[type="submit"]');
    showSaveFeedback('正在保存角色…', 'progress');

    await withBusy(submitButton, '保存中...', async () => {
      try {
        const listContext = captureListContext($('#characterResults'));
        const form = readForm(event.currentTarget);
        const payload = {
          id: form.id || null,
          game_code: form.game_code,
          name: form.name,
          full_name: form.full_name || form.name,
          release_date: form.release_date,
          element: form.element,
          profession: form.profession,
          sex: form.sex,
          rarity: form.rarity,
          note: form.note,
          research_status: form.research_status,
          build_status: form.build_status,
          like_level: form.like_level,
          research_note: form.research_note,
          role_type: form.role_type,
          power_rank: form.power_rank,
          evaluation_note: form.evaluation_note,
          names: { jp: form.jp_name, en: form.en_name, kr: form.kr_name },
          links: collectLinks(event.currentTarget)
        };

        if (!payload.id) {
          const existing = await API.searchCharacters({
            keyword: payload.name,
            game_code: payload.game_code,
            limit: CHARACTER_SEARCH_LIMIT
          });
          assertNewCharacterUnique(normalizeRows(existing), payload);
        }

        const result = await API.saveCharacter(payload);
        await searchCharacters({ visibleCount: listContext.visibleCount, revealId: result.id });
        closeDrawer(editor, { restoreFocus: false });
        restoreListContext($('#characterResults'), listContext, { focusId: result.id, highlight: true });
        showToast(data.id ? '角色已保存，已回到原列表位置。' : '角色已新增并定位。');
      } catch (error) {
        const message = error?.message || String(error);
        log($('#charSaveLog'), message);
        showSaveFeedback(`保存失败：${message}`, 'error');
      }
    });
  });
}

let characterSearchSequence = 0;
let initialScopeReady = null;
function snapshotStorage() {
  try { return window.sessionStorage; } catch { return null; }
}
function characterOwner() { return String(getSession()?.user?.id || ''); }
export function resetCharacterSearch() {
  characterSearchSequence++;
  initialScopeReady = null;
  clearCharacterSnapshot(snapshotStorage());
  const container = $('#characterResults');
  if (container) container.replaceChildren();
}
function characterQuery({ pending = false, paged = false } = {}) {
  const select = $('#charGame');
  return {
    keyword: $('#charKeyword').value.trim(),
    game_code: pending && select.dataset.pendingPersistentValue != null
      ? select.dataset.pendingPersistentValue : readGameFilter('#charGame', '#charGameCustom'),
    limit: paged ? CHARACTER_PAGE_SIZE : CHARACTER_SEARCH_LIMIT,
    ...(paged ? { page_mode: true, offset: 0, research_status: $('#charResearchStatus').value, build_status: $('#charBuildStatus').value } : {})
  };
}
function decodeCharacterPage(value, offset) {
  if (!value || !Array.isArray(value.rows) || !Number.isSafeInteger(value.total) || value.total < 0 || value.offset !== offset || value.rows.length > CHARACTER_PAGE_SIZE || (value.rows.length && value.total < offset + value.rows.length)) throw new Error('角色分页响应异常，请重新搜索。');
  return value;
}
function renderCharacterRows(rows, games, { visibleCount = 0, revealId = '', remoteTotal = null, loadPage = null, isActive = () => true } = {}) {
  const container = $('#characterResults');
  const controls = $('#characterResultControls');
  const list = normalizeRows(rows).filter((row) => (
    matchesStatus(row.research_status, $('#charResearchStatus').value)
    && matchesStatus(row.build_status, $('#charBuildStatus').value)
  ));
  if (!list.length) {
    controls.hidden = true;
    renderListState(container, '没有结果。');
    return;
  }
    renderProgressiveList(container, list, (row) => `
      <article class="item" data-item-id="${escapeHtml(row.id)}" data-game-code="${escapeHtml(row.game_code || '')}" data-card-kind="character" tabindex="-1">
        ${renderGameCardPlate(row.game_code || row.game_title, 'character', games)}
        <div class="item-head">
          <div class="item-summary">
            ${renderCharacterTitle(row)}
            ${renderMeta([
              { value: '研究 ' + displayCharacterStatus(row.research_status), tone: 'progress' },
              { value: '养成 ' + displayCharacterStatus(row.build_status), tone: 'state' },
              row.game_code || row.game_title,
              row.release_date ? `上线 ${row.release_date}` : null,
              row.rarity,
              row.element,
              row.game_code === '阴' && row.profession === '式神' ? null : row.profession,
              row.like_level,
              row.role_type,
              row.power_rank
            ])}
          </div>
          <div class="actions collapsible-actions">
            ${renderCollapseButton(row.character_name || row.name)}
            <button type="button" data-detail-char="${escapeHtml(row.id)}" class="secondary">详情/编辑</button>
            <button type="button" data-delete-char="${escapeHtml(row.id)}" class="danger">删除</button>
          </div>
        </div>
        <div class="item-content" data-card-content>
          <div class="record-section-head">
            <div class="item-content-title">角色详情</div>
            <button type="button" class="secondary aura-quick-status" data-quick-char-status="${escapeHtml(row.id)}">编辑研究 / 养成</button>
          </div>
          <details class="db-study" style="padding:.65rem 0;min-width:0" data-study="${escapeHtml(row.id)}"><summary style="cursor:pointer;font-weight:600">Notion 与研究 Chat</summary><div data-study-body></div></details>
          <nav class="db-related-links" aria-label="关联研究">
            <a href="../research-reference/?character=${encodeURIComponent(row.id)}" target="_blank" rel="noopener">加入创作项目 ↗</a>
            <a href="?tab=parties&amp;pg=${encodeURIComponent(row.game_code||row.game_title||'')}&amp;pq=${encodeURIComponent(row.character_name||row.name||'')}&amp;ps=&amp;pgx=">查询关联阵容 ↗</a>
            <a href="?tab=versions&amp;vg=${encodeURIComponent(row.game_code||row.game_title||'')}&amp;vq=${encodeURIComponent(row.character_name||row.name||'')}&amp;vgx=">查询角色卡池与版本 ↗</a>
            <a href="?tab=mechanisms&amp;mg=${encodeURIComponent(row.game_code||row.game_title||'')}&amp;mk=&amp;mt=&amp;mr=">同游戏机制 ↗</a>
          </nav>
          ${(row.links || row.resources || []).length ? `<details class="db-reference-fold db-reference-top" open><summary>角色资料与攻略</summary>${renderLinks(row.links || row.resources, { highlightRelationType: DEFAULT_LINK_RELATION_TYPE })}</details>` : ''}
          ${renderCharacterNotes(row)}
          ${renderBuildGuides(row)}
        </div>
      </article>`, {
      visibleCount,
      revealId,
      itemLabel: '个角色',
      remoteTotal,
      loadPage,
      isActive,
      afterRender: () => applySavedCardState(container, COLLAPSE_KEY)
    });
    controls.hidden = false;
}

export async function searchCharacters({ visibleCount = 0, revealId = '', scopeReady = null } = {}) {
  const container = $('#characterResults');
  const controls = $('#characterResultControls');
  const request = ++characterSearchSequence;
  const owner = characterOwner();
  const active = () => request === characterSearchSequence && isLoggedIn() && characterOwner() === owner;
  if (scopeReady) {
    const pending = Promise.resolve(scopeReady);
    initialScopeReady = pending;
    pending.finally(() => { if (initialScopeReady === pending) initialScopeReady = null; }).catch(() => {});
  }
  const scope = initialScopeReady;
  // Preserve the full-list contract for save/delete reveal and position restoration.
  const paged = !visibleCount && !revealId;
  let query = characterQuery({ pending: Boolean(scope), paged });
  const storage = snapshotStorage();
  const cacheOwner = snapshotIdentity(getSession());
  const cached = scopeReady ? readCharacterSnapshot(storage, cacheOwner, query) : null;
  if (!scopeReady) clearCharacterSnapshot(storage);
  controls.hidden = true;
  if (cached) {
    renderCharacterRows(cached.rows, cached.games, { visibleCount, revealId, remoteTotal: cached.total ?? null, isActive: active });
    const status = document.createElement('div');
    status.className = 'card state';
    status.dataset.characterRefresh = '';
    status.setAttribute('role', 'status');
    status.textContent = '已显示本次会话缓存 · 正在核对最新角色资料…';
    container.prepend(status);
  } else {
    renderListState(container, '正在加载角色资料…');
  }
  container.setAttribute('aria-busy', 'true');
  try {
    // The server independently checks db_scope. Do not serialize the first
    // character request behind the separate dropdown catalog.
    const [firstRows] = await Promise.all([API.searchCharacters(query), scope || Promise.resolve()]);
    if (!active()) return false;
    const actual = characterQuery({ paged });
    let rows = JSON.stringify(actual) === JSON.stringify(query)
      ? firstRows : await API.searchCharacters(actual);
    // Old servers and isolated fixtures may still return arrays. Never treat
    // a truncated legacy first page as the entire catalog.
    if (paged && Array.isArray(rows) && rows.length === CHARACTER_PAGE_SIZE) {
      rows = await API.searchCharacters(characterQuery());
    }
    if (!active()) return false;
    query = actual;
    persistFilters('characters', FILTERS);
    const games = dbGameOptions();
    const page = paged && !Array.isArray(rows) ? decodeCharacterPage(rows, 0) : null;
    const fresh = normalizeRows(page ? page.rows : rows);
    const remoteTotal = page?.total ?? null;
    const loadPage = page ? async (offset) => {
      const next = decodeCharacterPage(await API.searchCharacters({ ...query, offset }), offset);
      return { rows: next.rows, total: next.total };
    } : null;
    const identical = !page && cached && cached.query === JSON.stringify(query)
      && JSON.stringify(cached.rows) === JSON.stringify(fresh)
      && JSON.stringify(cached.games) === JSON.stringify(games);
    if (identical) {
      container.querySelector('[data-character-refresh]')?.remove();
    } else {
      const shown = cached ? container.querySelectorAll('.item').length : 0;
      renderCharacterRows(fresh, games, { visibleCount: Math.max(visibleCount, shown), revealId, remoteTotal, loadPage, isActive: active });
    }
    writeCharacterSnapshot(storage, snapshotIdentity(getSession()), query, fresh, games, Date.now(), remoteTotal);
    return true;
  } catch (error) {
    if (!active()) {
      if (!isLoggedIn()) resetCharacterSearch();
      return false;
    }
    clearCharacterSnapshot(storage);
    controls.hidden = true;
    renderListState(container, error.message + '，请重试搜索。', 'error');
    return false;
  } finally {
    if (request === characterSearchSequence) container.removeAttribute('aria-busy');
  }
}

export function initCharacters() {
  const searchButton = $('#searchCharBtn');
  const runSearch = () => {
    if (searchButton.disabled) return;
    return withBusy(searchButton, '搜索中...', searchCharacters);
  };
  bindPersistentFilters('characters', FILTERS);
  bindGameFilter('#charGame', '#charGameCustom');
  bindSelectAutoSearch(
    ['#charGame', '#charResearchStatus', '#charBuildStatus'],
    runSearch
  );
  bindClearFilters('#clearCharFilters', Object.keys(FILTERS), runSearch);
  $('#characterResults').addEventListener('toggle', async ({target}) => {
    if (!target.matches('details[data-study]') || !target.open || target.dataset.loaded) return;
    target.dataset.loaded='true';
    const body=target.querySelector('[data-study-body]');
    body.textContent='读取中…';
    try {
      const {mount}=await import('../../../intelligence/panel.mjs');
      mount(body,'character',target.dataset.study);
    } catch {
      delete target.dataset.loaded;
      body.textContent='无法载入，请收起重试。';
    }
  },true);
  bindCollapsibleCards($('#characterResults'), COLLAPSE_KEY);
  bindCollapseAllControls($('#characterResultControls'), $('#characterResults'), COLLAPSE_KEY);
  searchButton.addEventListener('click', runSearch);
  bindEnterSearch(searchButton.closest('.toolbar'), searchButton, '搜索中...', searchCharacters);
  $('#newCharBtn').addEventListener('click', () => openEditor({ links: [] }));
  initCharacterStatusWizard({ onSaved: searchCharacters });
  $('#characterResults').addEventListener('click', async (event) => {
    const quickButton=event.target.closest('[data-quick-char-status]');
    if(quickButton){await withBusy(quickButton,'读取状态…',async()=>{try{await openQuickStatus(quickButton.dataset.quickCharStatus);}catch(error){showToast(error?.message||String(error));}});return;}
    const detailButton = event.target.closest('[data-detail-char]');
    const deleteButton = event.target.closest('[data-delete-char]');

    if (detailButton) {
      await withBusy(detailButton, '加载中...', async () => {
        try {
          openEditor(await API.getCharacterDetail({ id: detailButton.dataset.detailChar }));
        } catch (error) {
          const editor = $('#characterEditor');
          editor.innerHTML = `
            <div class="editor-header">
              <div>
                <p class="kicker">LOAD ERROR</p>
                <h2 id="characterEditorTitle">角色详情加载失败</h2>
              </div>
              <button type="button" id="closeCharEditor" class="icon-button" aria-label="关闭角色编辑器">×</button>
            </div>
            <div class="editor-body"><div class="card state error">${escapeHtml(error.message)}</div></div>`;
          editor.setAttribute('role', 'dialog');
          editor.setAttribute('aria-modal', 'true');
          editor.setAttribute('aria-labelledby', 'characterEditorTitle');
          $('#closeCharEditor').addEventListener('click', () => closeDrawer(editor));
          openDrawer(editor);
        }
      });
    }

    if (deleteButton && window.confirm('确定删除这个角色？相关进度、名称和评价会一并删除。')) {
      await withBusy(deleteButton, '删除中...', async () => {
        try {
          const card = deleteButton.closest('.item');
          const neighborId = card?.nextElementSibling?.dataset.itemId || card?.previousElementSibling?.dataset.itemId || '';
          const listContext = captureListContext($('#characterResults'), neighborId);
          await API.deleteCharacter({ id: deleteButton.dataset.deleteChar });
          await searchCharacters({ visibleCount: listContext.visibleCount, revealId: neighborId });
          restoreListContext($('#characterResults'), listContext, { focusId: neighborId });
          showToast('角色已删除，列表位置已保留。');
        } catch (error) {
          renderListState($('#characterResults'), error.message, 'error');
        }
      });
    }
  });
}

window.addEventListener('gucc:character-status-saved',()=>document.querySelector('#searchCharBtn')?.click());
