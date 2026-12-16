export const $ = (sel) => document.querySelector(sel);
export const $$ = (sel) => [...document.querySelectorAll(sel)];

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function log(el, value) {
  if (!el) return;
  el.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

export function setHidden(el, hidden) {
  if (!el) return;
  el.classList.toggle('hidden', Boolean(hidden));
}

let activeDrawer = null;
let activeDrawerContext = null;

export function openDrawer(editor) {
  if (!editor) return;
  if (activeDrawer && activeDrawer !== editor) {
    setHidden(activeDrawer, true);
  }
  activeDrawer = editor;
  activeDrawerContext = {
    opener: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    scrollX: window.scrollX,
    scrollY: window.scrollY
  };
  setHidden(editor, false);
  setHidden($('#drawerBackdrop'), false);
  document.body.classList.add('editor-open');
  editor.scrollTop = 0;
  requestAnimationFrame(() => {
    editor.querySelector('[data-autofocus], input:not([type="hidden"]), textarea, select')?.focus({ preventScroll: true });
  });
}

export function closeDrawer(editor = activeDrawer, { restoreFocus = true } = {}) {
  if (!editor) return;
  const context = activeDrawerContext;
  setHidden(editor, true);
  if (activeDrawer === editor) {
    activeDrawer = null;
    activeDrawerContext = null;
  }
  setHidden($('#drawerBackdrop'), true);
  document.body.classList.remove('editor-open');
  requestAnimationFrame(() => {
    if (context) window.scrollTo(context.scrollX, context.scrollY);
    if (restoreFocus && context?.opener?.isConnected) {
      context.opener.focus({ preventScroll: true });
    }
  });
}

export function closeActiveDrawer() {
  closeDrawer(activeDrawer);
}

// Editor form feedback is visible beside the persistent Save button.
// HTML form validation prevents the submit event from firing, so the
// capturing invalid handler is essential: otherwise Save appears inert.
export function bindEditorSaveFeedback(form) {
  if (!form) throw new Error('Missing editor form');
  const footer = form.querySelector('.editor-footer');
  if (!footer) throw new Error('Missing editor footer');
  let feedback = footer.querySelector('.editor-save-feedback');
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.className = 'editor-save-feedback';
    feedback.hidden = true;
    footer.prepend(feedback);
  }

  const show = (message = '', kind = 'error') => {
    feedback.hidden = !message;
    feedback.textContent = String(message || '');
    feedback.dataset.kind = kind;
    feedback.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    feedback.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
    return feedback;
  };

  form.addEventListener('invalid', (event) => {
    const field = event.target;
    if (!(field instanceof HTMLElement) || field !== form.querySelector(':invalid')) return;
    const label = field.closest('label');
    const title = label?.childNodes
      ? [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent.trim()).filter(Boolean).join(' ')
      : '';
    const fieldName = title || field.getAttribute('aria-label') || field.getAttribute('name') || '必填字段';
    show(`无法保存：请检查「${fieldName}」。${field.validationMessage ? ' ' + field.validationMessage : ''}`);
    field.setAttribute('aria-invalid', 'true');
    requestAnimationFrame(() => {
      if (!field.isConnected) return;
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
  }, true);

  form.addEventListener('input', (event) => {
    const field = event.target;
    if (field instanceof HTMLElement) field.removeAttribute('aria-invalid');
    if (feedback.dataset.kind === 'error') show('');
  });
  form.addEventListener('change', (event) => {
    if (event.target instanceof HTMLElement) event.target.removeAttribute('aria-invalid');
    if (feedback.dataset.kind === 'error') show('');
  });
  return show;
}

export function readForm(formEl) {
  const data = {};
  formEl.querySelectorAll('[name]').forEach((input) => {
    data[input.name] = input.value.trim();
  });
  return data;
}

export function renderMeta(items) {
  const badges = items.map((item) => {
    if (item && typeof item === 'object') {
      const value = item.value;
      if (!value) return '';
      const toneClass = item.tone === 'progress'
        ? ' status-highlight status-progress'
        : item.tone === 'state'
          ? ' status-highlight status-state'
          : '';
      const status=String(value).match(/^(研究|养成)\s*(◯|○|△|✕|×|✗|待核实|未记录|対象外)$/);
      if(toneClass && status){
        const symbol=({'○':'◯','×':'✕','✗':'✕','待核实':'?','未记录':'?','対象外':'—'})[status[2]]||status[2];
        const state=symbol==='◯'?'done':symbol==='△'?'partial':symbol==='✕'?'none':'unknown';
        return `<span class="badge${toneClass}" data-status-symbol="${escapeHtml(symbol)}" data-status-state="${state}" title="${escapeHtml(value)}" aria-label="${escapeHtml(value)}"><span class="status-label">${escapeHtml(status[1])} </span><span class="status-glyph">${escapeHtml(symbol)}</span></span>`;
      }
      return `<span class="badge${toneClass}">${escapeHtml(value)}</span>`;
    }
    return item ? `<span class="badge">${escapeHtml(item)}</span>` : '';
  }).join('');
  return `<div class="meta">${badges}</div>`;
}

export function renderCollapseButton(label = '卡片内容') {
  return `<button type="button" class="secondary collapse-toggle" data-card-toggle aria-expanded="true" aria-label="收起${escapeHtml(label)}">收起</button>`;
}

const COLLAPSE_STORAGE_KEY = 'gucc-command-center-collapse-v1';

function readCollapseState() {
  try {
    return JSON.parse(sessionStorage.getItem(COLLAPSE_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeCollapseState(state) {
  try {
    sessionStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Collapsing still works when storage is unavailable.
  }
}

function setCardCollapsed(card, collapsed) {
  const content = card?.querySelector('[data-card-content]');
  const button = card?.querySelector('[data-card-toggle]');
  if (!card || !content || !button) return;

  // Desktop quick-scan rows may visually elide unusually long primary names.
  // Keep the complete label accessible via hover and the expand control.
  const primaryTitle = card.querySelector('.character-title-primary') || card.querySelector('.item-title');
  if (primaryTitle && !primaryTitle.hasAttribute('title')) {
    primaryTitle.title = primaryTitle.textContent.replace(/\s+/g, ' ').trim();
  }

  content.hidden = collapsed;
  card.classList.toggle('is-collapsed', collapsed);
  button.setAttribute('aria-expanded', String(!collapsed));
  button.setAttribute('aria-label', `${collapsed ? '展开' : '收起'}${card.querySelector('.item-title')?.textContent?.trim() || '卡片内容'}`);
  button.textContent = collapsed ? '展开' : '收起';
}

// Optional desktop reading mode. Keep canonical cards inside their original
// result container so existing action delegation, pagination and editors still work.
const atlasReaders=new WeakMap();
const atlasWide=()=>matchMedia('(min-width:1200px)').matches;
function atlasCards(container){return [...container.querySelectorAll(':scope > .item[data-item-id]')];}
function refreshAtlasReader(container){
  const r=atlasReaders.get(container);if(!r)return;
  const cards=atlasCards(container);
  const active=r.enabled&&atlasWide()&&cards.length>0;
  r.nav.hidden=!active;
  r.wrapper.classList.toggle('atlas-reader-active',active);
  r.button.setAttribute('aria-pressed',String(active));
  for(const card of cards)card.classList.remove('atlas-reader-selected');
  if(!active){r.nav.replaceChildren();return;}
  const selected=cards.find(c=>c.dataset.itemId===r.selected)||cards[0];
  const changed=r.renderedSelected!==selected.dataset.itemId;
  r.selected=selected.dataset.itemId;r.renderedSelected=r.selected;
  selected.classList.add('atlas-reader-selected');
  setCardCollapsed(selected,false);
  const scroll=r.nav.scrollTop;
  r.nav.replaceChildren();
  const heading=document.createElement('div');heading.className='atlas-reader-heading';
  heading.textContent='档案索引 · 已加载 '+cards.length+' 条';r.nav.append(heading);
  for(const card of cards){
    const b=document.createElement('button');
    b.type='button';b.className='atlas-reader-choice';b.dataset.atlasChoice=card.dataset.itemId;
    b.setAttribute('aria-pressed',String(card===selected));
    const title=document.createElement('strong');
    title.className='atlas-reader-title';
    title.textContent=(card.querySelector('.character-title-primary')||card.querySelector('.item-title'))?.textContent.replace(/\s+/g,' ').trim()||'未命名档案';
    b.title=title.textContent;
    const identity=document.createElement('span');identity.className='atlas-reader-identity';
    const english=card.querySelector('.character-localized-name [lang="en"]')?.textContent.trim();
    const rawGame=card.dataset.gameCode||card.querySelector('.game-card-plate')?.dataset.gameSkin||'';
    const game=({'AZUR_PROMILIA':'蓝','SILVER_PALACE':'白','ZZZ':'绝','WW':'鸣','HSR':'崩','NTE':'异','ENF':'终','YYS':'阴'})[rawGame]||rawGame;
    identity.textContent=[game,english&&english!==title.textContent?english:''].filter(Boolean).join(' · ');
    const statuses=document.createElement('span');statuses.className='atlas-reader-statuses';
    const statusNodes=[...card.querySelectorAll('.item-summary .status-highlight')];
    const labels=statusNodes.map(e=>e.getAttribute('aria-label')||e.textContent.trim()).filter(Boolean);
    for(const node of statusNodes){
      const label=node.getAttribute('aria-label')||node.textContent.trim();
      if(!label)continue;
      const chip=document.createElement('span');chip.className='atlas-reader-status';chip.textContent=node.dataset.statusSymbol||label;chip.title=label;chip.setAttribute('aria-label',label);
      if(node.dataset.statusState)chip.dataset.statusState=node.dataset.statusState;
      statuses.append(chip);
    }
    b.append(title);
    if(identity.textContent)b.append(identity);
    if(labels.length)b.append(statuses);
    b.setAttribute('aria-label',[title.textContent,identity.textContent,...labels].filter(Boolean).join(' · '));
    r.nav.append(b);
  }
  r.nav.scrollTop=scroll;
  if(changed) container.scrollTop=0;
  updateAtlasViewport(r);
}
function updateAtlasViewport(r){
  if(!r.enabled||!r.wrapper.classList.contains('atlas-reader-active'))return;
  const panel=r.wrapper.closest('.tab-panel');
  const toolbar=panel?.querySelector('.toolbar');
  // A stable height based on the toolbar's size, not its moving viewport
  // coordinates, prevents scroll-driven resizing and hidden first rows.
  const toolbarHeight=toolbar?.getBoundingClientRect().height||0;
  const height=Math.max(160,Math.floor(window.innerHeight-toolbarHeight-40));
  r.wrapper.style.setProperty('--atlas-pane-height',height+'px');
}
function alignAtlasViewport(r){
  if(!r.enabled)return;
  updateAtlasViewport(r);
  const toolbar=r.wrapper.closest('.tab-panel')?.querySelector('.toolbar');
  const delta=(toolbar||r.wrapper).getBoundingClientRect().top-10;
  if(Math.abs(delta)>2)window.scrollBy({top:delta,behavior:'instant'});
  updateAtlasViewport(r);
}
function leaveAtlasReader(container,storageKey){
  const r=atlasReaders.get(container);if(!r)return;
  r.enabled=false;refreshAtlasReader(container);
  applySavedCardState(container,storageKey);
}
function bindAtlasReader(controls,container,storageKey){
  if(atlasReaders.has(container))return;
  const group=controls.querySelector('.result-view-buttons');if(!group)return;
  const wrapper=document.createElement('div');wrapper.className='atlas-reader-layout';
  const nav=document.createElement('nav');nav.className='atlas-reader-nav';nav.hidden=true;nav.setAttribute('aria-label','当前结果档案索引');
  container.before(wrapper);wrapper.append(nav,container);
  const button=document.createElement('button');button.type='button';button.className='secondary atlas-reader-mode';button.textContent='双栏阅读';button.setAttribute('aria-pressed','false');group.append(button);
  const r={wrapper,nav,button,enabled:false,selected:''};atlasReaders.set(container,r);
  button.addEventListener('click',()=>{
    if(r.enabled){leaveAtlasReader(container,storageKey);return;}
    if(!atlasWide()||!atlasCards(container).length)return;
    r.enabled=true;refreshAtlasReader(container);syncViewPreference(container,storageKey);requestAnimationFrame(()=>alignAtlasViewport(r));
  });
  nav.addEventListener('click',e=>{
    const choice=e.target.closest('[data-atlas-choice]');if(!choice||!r.enabled)return;
    r.selected=choice.dataset.atlasChoice;refreshAtlasReader(container);
    [...nav.querySelectorAll('button')].find(b=>b.dataset.atlasChoice===r.selected)?.focus({preventScroll:true});
  });
  const refreshViewport=()=>updateAtlasViewport(r);
  window.addEventListener('resize',refreshViewport,{passive:true});
  if(typeof ResizeObserver!=='undefined'){
    const toolbar=container.closest('.tab-panel')?.querySelector('.toolbar');
    if(toolbar)new ResizeObserver(refreshViewport).observe(toolbar);
  }
  nav.addEventListener('keydown',e=>{
    const current=e.target.closest('[data-atlas-choice]');if(!current||!r.enabled)return;
    const items=[...nav.querySelectorAll('[data-atlas-choice]')],i=items.indexOf(current);
    const next=e.key==='ArrowUp'?Math.max(0,i-1):e.key==='ArrowDown'?Math.min(items.length-1,i+1):e.key==='Home'?0:e.key==='End'?items.length-1:-1;
    if(next<0)return;e.preventDefault();
    r.selected=items[next].dataset.atlasChoice;refreshAtlasReader(container);
    const target=[...nav.querySelectorAll('[data-atlas-choice]')].find(b=>b.dataset.atlasChoice===r.selected);
    if(target){target.focus({preventScroll:true});const b=target.getBoundingClientRect(),n=nav.getBoundingClientRect();if(b.top<n.top)nav.scrollTop+=b.top-n.top;else if(b.bottom>n.bottom)nav.scrollTop+=b.bottom-n.bottom;}
  });
  matchMedia('(min-width:1200px)').addEventListener('change',e=>{if(!e.matches&&r.enabled)leaveAtlasReader(container,storageKey);});
  // Search, logout and error states replace the card list. Drop the index
  // immediately instead of displaying a stale result.
  new MutationObserver(()=>{if(r.enabled)refreshAtlasReader(container);}).observe(container,{childList:true});
}
function syncViewPreference(container, storageKey) {
  const controls=container?.closest('.tab-panel')?.querySelector('.result-view-controls');
  if(!controls)return;
  const state=readCollapseState()[storageKey] || {};
  const defaultCollapsed=state.all === true;
  controls.querySelectorAll('[data-card-action]').forEach(button=>{
    button.setAttribute('aria-pressed',String(!atlasReaders.get(container)?.enabled&&(button.dataset.cardAction==='collapse')===defaultCollapsed));
  });
}

export function applySavedCardState(container, storageKey) {
  if (!container || !storageKey) return;
  const state = readCollapseState()[storageKey] || {};
  container.querySelectorAll('.item').forEach((card) => {
    const itemId = card.dataset.itemId;
    const collapsed = itemId && Object.hasOwn(state.items || {}, itemId)
      ? state.items[itemId]
      : Boolean(state.all);
    setCardCollapsed(card, collapsed);
  });
  refreshAtlasReader(container);
  syncViewPreference(container,storageKey);
}

export function bindCollapsibleCards(container, storageKey = '') {
  if (!container) return;
  container.addEventListener('click', (event) => {
    const button = event.target.closest('[data-card-toggle]');
    if (!button) return;

    if(atlasReaders.get(container)?.enabled)return;
    const card = button.closest('.item');
    const content = card?.querySelector('[data-card-content]');
    if (!card || !content) return;
    const collapsed = !content.hidden;
    setCardCollapsed(card, collapsed);
    if (storageKey && card.dataset.itemId) {
      const state = readCollapseState();
      state[storageKey] = state[storageKey] || { all: false, items: {} };
      state[storageKey].items = state[storageKey].items || {};
      state[storageKey].items[card.dataset.itemId] = collapsed;
      writeCollapseState(state);
    }
  });
}

export function bindCollapseAllControls(controls, container, storageKey = '') {
  if (!controls || !container) return;
  controls.querySelectorAll('[data-card-action]').forEach((button) => {
    button.textContent=button.dataset.cardAction==='collapse'?'紧凑列表':'档案卡片';
    button.setAttribute('aria-label',button.dataset.cardAction==='collapse'?'紧凑列表：全部收起':'档案卡片：全部展开');
    button.addEventListener('click', () => {
      if(atlasReaders.get(container)?.enabled)leaveAtlasReader(container,storageKey);
      const collapsed = button.dataset.cardAction === 'collapse';
      container.querySelectorAll('.item').forEach((card) => setCardCollapsed(card, collapsed));
      if (storageKey) {
        const state = readCollapseState();
        state[storageKey] = { all: collapsed, items: {} };
        writeCollapseState(state);
      }
      syncViewPreference(container,storageKey);
    });
  });
  bindAtlasReader(controls,container,storageKey);
  syncViewPreference(container,storageKey);
}

const progressiveState = new WeakMap();

export function getVisibleResultCount(container) {
  return progressiveState.get(container)?.visible || 0;
}

export function renderProgressiveList(container, rows, renderItem, {
  pageSize = 24,
  visibleCount = 0,
  revealId = '',
  itemLabel = '条结果',
  afterRender = null,
  remoteTotal = null,
  loadPage = null,
  isActive = () => true
} = {}) {
  if (!container) return;
  rows = [...rows];
  let total = remoteTotal ?? rows.length;
  let pending = false;
  let loadError = '';
  const targetIndex = revealId
    ? rows.findIndex((row) => String(row.id) === String(revealId))
    : -1;
  let visible = Math.min(
    rows.length,
    Math.max(pageSize, visibleCount, targetIndex >= 0 ? targetIndex + 1 : 0)
  );

  container.innerHTML = rows.slice(0, visible).map(renderItem).join('');
  const footer = document.createElement('div');
  footer.className = 'list-progress';
  footer.dataset.listProgress = '';
  container.append(footer);

  const updateFooter = () => {
    const remaining = Math.max(0, total - visible);
    footer.innerHTML = `
      <span aria-live="polite">已显示 ${visible} / ${total} ${escapeHtml(itemLabel)}</span>
      ${remaining > 0 ? `<button type="button" class="secondary" data-load-more ${pending || (visible >= rows.length && !loadPage) ? 'disabled' : ''}>${pending ? '加载中…' : (visible >= rows.length && !loadPage ? '正在核对…' : `继续显示 ${Math.min(pageSize, remaining)} 条`)}</button>` : ''}
      ${loadError ? `<span role="alert">${escapeHtml(loadError)}</span>` : ''}`;
    progressiveState.set(container, { visible, total });
    afterRender?.();
  };

  footer.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-load-more]');
    if (!button || pending || !isActive() || !footer.isConnected) return;
    loadError = '';
    if (visible >= rows.length && visible < total && loadPage) {
      pending = true;
      updateFooter();
      try {
        const page = await loadPage(rows.length);
        if (!isActive() || !footer.isConnected) return;
        const ids = new Set(rows.map(row => String(row.id)));
        if (!page.rows.length || page.rows.some(row => ids.has(String(row.id)))) {
          throw new Error('角色资料已变化，请重新搜索后继续。');
        }
        rows.push(...page.rows);
        total = Math.max(rows.length, page.total);
      } catch (error) {
        if (isActive() && footer.isConnected) loadError = error.message || '加载失败，请重试。';
      } finally {
        pending = false;
      }
    }
    if (!isActive() || !footer.isConnected) return;
    const nextVisible = Math.min(rows.length, visible + pageSize);
    footer.insertAdjacentHTML('beforebegin', rows.slice(visible, nextVisible).map(renderItem).join(''));
    visible = nextVisible;
    updateFooter();
  });

  updateFooter();
}

export function captureListContext(container, preferredId = '') {
  const cards = [...(container?.querySelectorAll('.item') || [])];
  const preferred = preferredId
    ? cards.find((card) => card.dataset.itemId === String(preferredId))
    : null;
  const anchor = preferred || cards.find((card) => card.getBoundingClientRect().bottom > 90) || cards[0];
  return {
    itemId: anchor?.dataset.itemId || '',
    top: anchor?.getBoundingClientRect().top ?? 0,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    visibleCount: getVisibleResultCount(container)
  };
}

export function restoreListContext(container, context, { focusId = '', highlight = false } = {}) {
  requestAnimationFrame(() => {
    const anchor = context?.itemId
      ? container?.querySelector(`.item[data-item-id="${CSS.escape(String(context.itemId))}"]`)
      : null;
    if (anchor && Number.isFinite(context?.top)) {
      window.scrollBy(0, anchor.getBoundingClientRect().top - context.top);
    } else if (context) {
      window.scrollTo(context.scrollX, context.scrollY);
    }

    const focusTarget = focusId
      ? container?.querySelector(`.item[data-item-id="${CSS.escape(String(focusId))}"]`)
      : anchor;
    if (focusTarget) {
      const reader=atlasReaders.get(container);
      if(reader?.enabled){reader.selected=focusTarget.dataset.itemId;refreshAtlasReader(container);}
      focusTarget.focus({ preventScroll: true });
      if (!isElementInViewport(focusTarget)) focusTarget.scrollIntoView({ block: 'nearest' });
      if (highlight) {
        focusTarget.classList.add('is-recently-updated');
        window.setTimeout(() => focusTarget.classList.remove('is-recently-updated'), 2200);
      }
    }
  });
}

function isElementInViewport(element) {
  const rect = element.getBoundingClientRect();
  return rect.top >= 0 && rect.bottom <= window.innerHeight;
}

export function showToast(message, type = 'success') {
  let toast = $('#uxToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'uxToast';
    toast.className = 'ux-toast';
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    document.body.append(toast);
  }
  toast.className = `ux-toast ${type}`;
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => { toast.hidden = true; }, 2400);
}

export function safeExternalUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value), window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function renderMultilineText(value) {
  const text = String(value ?? '');
  if (!text.trim()) return '';
  return `<div class="preserved-text">${escapeHtml(text)}</div>`;
}

function splitUrlTail(value) {
  let url = String(value || '');
  let tail = '';
  while (/[.,!?;:，。！？；：、)\]}>】）》」』]$/.test(url)) {
    tail = url.slice(-1) + tail;
    url = url.slice(0, -1);
  }
  return { url, tail };
}

export function renderRichText(value) {
  const text = String(value ?? '');
  if (!text.trim()) return '';

  const pattern = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/gi;
  let cursor = 0;
  let html = '';

  for (const match of text.matchAll(pattern)) {
    html += escapeHtml(text.slice(cursor, match.index));

    const isMarkdownLink = Boolean(match[2]);
    const normalized = isMarkdownLink
      ? { url: match[2], tail: '' }
      : splitUrlTail(match[3]);
    const safeUrl = safeExternalUrl(normalized.url);

    if (!safeUrl) {
      html += escapeHtml(match[0]);
    } else {
      const label = isMarkdownLink ? match[1] : normalized.url;
      html += `<a class="inline-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}<span aria-hidden="true">↗</span></a>${escapeHtml(normalized.tail)}`;
    }
    cursor = match.index + match[0].length;
  }

  html += escapeHtml(text.slice(cursor));
  return `<div class="rich-text">${html}</div>`;
}

export function renderLinks(links, { highlightRelationType = '' } = {}) {
  if (!Array.isArray(links) || !links.length) return '';
  return `<div class="meta">${links.map((link) => {
    const url = safeExternalUrl(link.url || link.resource_url);
    if (!url) return '';
    const title = link.title || link.resource_title || url;
    const relationType = String(link.relation_type || '');
    const relationClass = relationType === 'chatgpt_research'
      ? 'chatgpt-research-link'
      : relationType === 'chatgpt_build'
        ? 'chatgpt-build-link'
        : '';
    const isHighlighted = highlightRelationType && relationType === highlightRelationType;
    const className = `link-btn${relationClass ? ` ${relationClass}` : isHighlighted ? ' primary-reference-link' : ''}`;
    return `<a class="${className}" data-relation-type="${escapeHtml(relationType)}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(title)}</a>`;
  }).join('')}</div>`;
}

export function parseLooseJson(text, fallback) {
  const raw = String(text || '').trim();
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`JSON 格式错误：${error.message}`);
  }
}

export function parseJsonArray(text) {
  const value = parseLooseJson(text, []);
  if (!Array.isArray(value)) throw new Error('JSON 必须是数组。');
  return value;
}

export function normalizeRows(value) {
  if (Array.isArray(value)) return value;
  return Array.isArray(value?.rows) ? value.rows : [];
}

export function renderListState(container, message, type = '') {
  container.innerHTML = `<div class="card state ${escapeHtml(type)}">${escapeHtml(message)}</div>`;
}

export function bindEnterSearch(container, button, busyText, task) {
  if (!container || !button) return;
  container.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    if (!event.target?.matches?.('input, select')) return;
    event.preventDefault();
    if (button.disabled) return;
    withBusy(button, busyText, task);
  });
}

export async function withBusy(button, busyText, task) {
  const originalText = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = busyText;
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}
