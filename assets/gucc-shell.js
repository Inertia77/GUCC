(() => {
  const currentScript = document.currentScript;
  const rootValue = currentScript?.dataset.root || './';
  const rootUrl = new URL(rootValue, window.location.href);
  const normalizedRoot = rootUrl.href.endsWith('/') ? rootUrl.href : `${rootUrl.href}/`;
  // All GUCC modules using the shared shell get the same Android Notion behavior.
  // The helper is intentionally loaded only on Android (desktop links stay native).
  if (/\bAndroid\b/i.test(navigator.userAgent) && !document.querySelector('script[data-gucc-notion-app-links]')) {
    const notionScript = document.createElement('script');
    notionScript.src = new URL('assets/notion-app-links.js?v=20261109.1', normalizedRoot).href;
    notionScript.dataset.guccNotionAppLinks = 'true';
    document.head.appendChild(notionScript);
  }
  const path = window.location.pathname.replace(/\/index\.html$/, '/');
  const isActive = (needle) => path.includes(needle);
  const productionActive = isActive('/apps/video-workspace/production-system/');
  // Only the canonical Creator contains the native four-workspace navigation.
  // Standalone legacy/embedded tools still need the global shortcut menu.
  const creatorWorkspaceActive = path.endsWith('/apps/video-workspace/production-system/');
  const fixedActive = isActive('/apps/video-workspace/legacy-prompt-studio-v6.html');
  const workspaceActive = isActive('/apps/video-workspace/') && !productionActive && !fixedActive;

  const ensureStylesheet = (selector, href, dataKey) => {
    const desiredHref = new URL(href, normalizedRoot).href;
    const existing = document.querySelector(selector);
    if (existing) {
      if (existing.href !== desiredHref) existing.href = desiredHref;
      if (document.readyState !== 'loading' && document.head.lastElementChild !== existing) {
        document.head.appendChild(existing);
      }
      return existing;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = desiredHref;
    if (dataKey) link.dataset[dataKey] = 'true';
    document.head.appendChild(link);
    return link;
  };

  const ensureStyles = () => {
    ensureStylesheet(
      'link[data-gucc-shell-nav-v2]',
      'assets/gucc-shell-nav-v2.css?v=6',
      'guccShellNavV2'
    );
    if (!document.querySelector('link[data-gucc-premium]')) ensureStylesheet(
      'link[data-gucc-uiux-v1]',
      'assets/gucc-uiux-v1.css?v=2',
      'guccUiuxV1'
    );
    if (document.querySelector('link[data-gucc-premium]')) ensurePremium();
    ensureChroma();
    // The shared optical atmosphere is decorative and does not change game skins or data controls.
    ensureStylesheet('link[data-gucc-aura]', 'assets/gucc-aura.css?v=5', 'guccAura');
  };

  const ensurePremium = () => ensureStylesheet('link[data-gucc-premium]', 'assets/gucc-premium.css?v=4', 'guccPremium');
  const ensureChroma = () => {
    const link = ensureStylesheet(
      'link[data-gucc-chroma], link#gucc-chroma-final',
      'assets/gucc-chroma-v1.css?v=1',
      'guccChroma'
    );
    link.id = 'gucc-chroma-final';
    return link;
  };

  const ensureViewportFit = () => {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
      document.head.appendChild(meta);
      return;
    }
    if (!/viewport-fit\s*=/.test(meta.content || '')) {
      meta.content = `${meta.content || 'width=device-width, initial-scale=1'}, viewport-fit=cover`;
    }
  };

  const creatorSection = new URLSearchParams(location.search).get('view') || 'outcomes';
  const creatorHome = `${normalizedRoot}apps/video-workspace/production-system/`;
  const studioLanding = `${normalizedRoot}studio.html`;
  const studioActive = path.endsWith('/studio.html');
  const childRoutes = {
    dashboard: {
      icon: 'PR', label: '项目中枢', note: '当前项目 · 当前视频 · 六项验收',
      href: creatorHome + '?view=outcomes', active: creatorWorkspaceActive && creatorSection === 'outcomes'
    },
    workbench: {
      icon: 'FX', label: '创作工作台', note: '固定 Prompt / 灵活编排',
      href: creatorHome + '?view=creation', active: productionActive && creatorSection === 'creation'
    },
    distribution: {
      icon: 'PUB', label: '发布与复盘', note: '六平台投稿 · 数据回顾',
      href: creatorHome + '?view=release', active: productionActive && creatorSection === 'release'
    },
    governance: {
      icon: 'LIB', label: '规则与资料', note: '创作规则 · 能力 · 资料',
      href: creatorHome + '?view=knowledge', active: productionActive && creatorSection === 'knowledge'
    },
    workspace: {
      icon: 'OS', label: '动态 Creator OS', note: 'AI 编排 · 项目与云端进度',
      href: `${normalizedRoot}apps/video-workspace/production-system/`,
      active: productionActive
    },
    fixed: {
      icon: 'FX', label: '固定 Prompt Studio', note: '成熟固定 Prompt · 分类型流程',
      href: `${normalizedRoot}apps/video-workspace/legacy-prompt-studio-v6.html`,
      active: fixedActive
    },
    cover: {
      icon: 'CG', label: '封面工具', note: '专业辅助工具 · 手动设计',
      href: `${normalizedRoot}apps/cover-generator/`,
      active: isActive('/apps/cover-generator/')
    },
    publish: {
      icon: 'PUB', label: '发布工具', note: '投稿与数据复盘',
      href: `${normalizedRoot}apps/publishing-console/`,
      active: isActive('/apps/publishing-console/')
    },
    prompt: {
      icon: 'AI', label: 'AI Prompt', note: '常用提示词',
      href: `${normalizedRoot}reference/ai-prompts.html`,
      active: isActive('/reference/ai-prompts')
    },
    archive: {
      icon: 'LIB', label: '知识与资料中心', note: '游戏知识 · 研究资源 · 创作知识',
      href: `${normalizedRoot}reference/aura-archive.html`, active: isActive('/reference/aura-archive')
    },
    story: {
      icon: 'ST', label: '剧情库', note: 'Story Library',
      href: `${normalizedRoot}reference/story-library.html`,
      active: isActive('/reference/story-library')
    },
    resource: {
      icon: 'LIB', label: '资料库', note: 'Wiki 与研究入口',
      href: `${normalizedRoot}reference/resource-library.html`,
      active: isActive('/reference/resource-library')
    },
    query: {
      icon: 'SQL', label: '查询手册', note: '低频维护资料',
      href: `${normalizedRoot}docs/maintenance/query-manual.html`,
      active: isActive('/docs/maintenance/query-manual.html') || isActive('/reference/query-guides/')
    },
    schema: {
      icon: 'DBS', label: '数据结构', note: 'Schema 说明',
      href: `${normalizedRoot}docs/maintenance/db-structure.html`,
      active: isActive('/docs/maintenance/db-structure.html') || isActive('/data/schema')
    },
    setup: {
      icon: 'SYS', label: '系统指南', note: '部署与维护',
      href: `${normalizedRoot}docs/supabase-setup.html`,
      active: isActive('/docs/supabase-setup')
    }
  };

  const groups = {
    create: {
      title: '创作工作区',
      hint: '项目 · 制作 · 发行 · 规则',
      items: [childRoutes.dashboard, childRoutes.workbench, childRoutes.distribution, childRoutes.governance]
    },
    library: {
      title: '资料与研究',
      hint: 'Prompt · 剧情 · 资料',
      items: [childRoutes.archive, childRoutes.prompt, childRoutes.story, childRoutes.resource]
    },
    more: {
      title: '系统与维护',
      hint: '低频入口',
      items: [{icon:'⌕',label:'快速搜索',note:'跨模块搜索与快捷操作',href:'#guccCommandPalette',command:true},{icon:'ACT',label:'行动中枢',note:'游戏情报 · 创作运营 · 学习参考',href:normalizedRoot+'apps/action-hub/',active:isActive('/apps/action-hub/')},{icon:'CFG',label:'内容配置',note:'AI 规范与内容版本',href:normalizedRoot+'apps/content-control/',active:isActive('/apps/content-control/')},childRoutes.query, childRoutes.schema, childRoutes.setup]
    }
  };

  const homeActive = path.endsWith('/GUCC/') || (
    path.endsWith('/') &&
    !path.includes('/apps/') &&
    !path.includes('/reference/') &&
    !path.includes('/docs/') &&
    !path.includes('/data/')
  );
  const dbActive = isActive('/apps/command-center/') || isActive('/apps/gameup-command-center/');

  const navItems = [
    { type: 'link', key: 'home', label: '首页', icon: '⌂', href: normalizedRoot, active: homeActive },
    { type: 'link', key: 'db', label: 'DB', icon: 'DB', href: `${normalizedRoot}apps/command-center/`, active: dbActive },
    { type: 'link', key: 'create', label: '创作', icon: 'OPS', href: studioLanding, context: true, current: studioActive, active: studioActive || productionActive || fixedActive || workspaceActive || isActive('/apps/cover-generator/') || isActive('/apps/publishing-console/') },
    { type: 'link', key: 'library', label: '资料', icon: 'LIB', href: childRoutes.archive.href, current: childRoutes.archive.active, active: isActive('/reference/') && !isActive('/reference/query-guides/') },
    { type: 'group', key: 'more', label: '更多', icon: '•••', active: groups.more.items.some((item) => item.active) }
  ];

  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const applyPageClasses = () => {
    const body = document.body;
    if (!body) return;
    if (dbActive) body.classList.add('command-center-page', 'aura-atlas-space');
    if (productionActive || isActive('/apps/publishing-console/')) body.classList.add('aura-studio-space');
    if (isActive('/reference/')) body.classList.add('aura-reference-space');
    if (workspaceActive) body.classList.add('workspace-page');
    if (productionActive) body.classList.add('production-system-page');
    if (isActive('/apps/cover-generator/')) body.classList.add('cover-generator-page');
    if (isActive('/apps/publishing-console/')) body.classList.add('publishing-console-page');
    if (isActive('/reference/ai-prompts')) body.classList.add('gucc-reference', 'prompt-page');
    if (isActive('/reference/story-library')) body.classList.add('gucc-reference', 'story-page');
    if (isActive('/reference/resource-library')) body.classList.add('gucc-reference', 'resource-page');
  };

  const normalizeDbPresentation = () => {
    if (!dbActive) return;
    document.title = 'GUCC DB';
    document.querySelectorAll('.topbar h1').forEach((heading) => {
      if (heading.textContent.trim() === 'GameUp Command Center') heading.textContent = 'GUCC DB';
    });
  };

  const enhancePortalLaunch = () => {
    if (!document.body?.classList.contains('portal-page')) return;
    const grid = document.querySelector('.launch-grid');
    if (!grid) return;
    const primary=[...grid.querySelectorAll('a.launch-card')].find(card=>
      (card.getAttribute('href')||'').includes('apps/video-workspace/production-system/'));
    if(primary && /动态 Creator OS/.test(primary.querySelector("strong")?.textContent||"")){
      primary.href=`${normalizedRoot}apps/video-workspace/production-system/`;
      primary.querySelector('.launch-code')?.replaceChildren(document.createTextNode('OS'));
      const title=primary.querySelector('strong'),note=primary.querySelector('small');
      if(title)title.textContent='Creator 创作中枢';
      if(note)note.textContent='项目 · 创作 · 发布复盘 · 规则资料';
    }
    // Keep one fixed and one dynamic production entry; only remove stale PRD clones.
    const duplicates=[...grid.querySelectorAll('a.launch-card')].filter(card=>
      card!==primary&&card.dataset.guccProductionEntry==='true');
    duplicates.forEach(card=>card.remove());
    document.querySelectorAll('.system-panel .system-link').forEach(link=>{
      if(link.getAttribute('href')?.includes('/production-system/'))link.remove();
    });
  };

  const enhanceCommandCenterFilters = () => {
    if (!dbActive) return;
    document.querySelectorAll('.filter-grid').forEach((grid, index) => {
      if (grid.classList.contains('filters-mobile-ready')) return;
      grid.classList.add('filters-mobile-ready');
      if (!grid.id) grid.id = `guccFilterGrid${index + 1}`;

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'secondary filter-mobile-toggle';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', grid.id);

      const keyword = grid.querySelector('.filter-keyword');
      if (keyword) keyword.insertAdjacentElement('afterend', toggle);
      else grid.prepend(toggle);

      const activeFilterCount = () => {
        let count = 0;
        grid.querySelectorAll('.game-filter select, .filter-select').forEach((field) => {
          if (field.value && field.value !== '__custom') count += 1;
        });
        const custom = grid.querySelector('.game-filter input:not([disabled])');
        if (custom?.value?.trim()) count += 1;
        return count;
      };

      const sync = () => {
        const expanded = grid.classList.contains('filters-expanded');
        const count = activeFilterCount();
        toggle.textContent = `${expanded ? '收起筛选' : '筛选'}${count ? ` · ${count}` : ''}`;
        toggle.setAttribute('aria-expanded', String(expanded));
      };

      toggle.addEventListener('click', () => {
        grid.classList.toggle('filters-expanded');
        sync();
      });

      grid.addEventListener('input', sync);
      grid.addEventListener('change', sync);
      grid.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button || button === toggle) return;
        if (button.classList.contains('filter-clear')) window.setTimeout(sync, 0);
        if (/^search/i.test(button.id || '') && window.matchMedia('(max-width: 760px)').matches) {
          grid.classList.remove('filters-expanded');
          window.setTimeout(sync, 0);
        }
      });
      sync();
    });
  };
  // DB inserts the mechanism workspace after its module initializes.
  document.addEventListener('gucc:db-ready', enhanceCommandCenterFilters);

  const isTextEntry = (target) => {
    if (!(target instanceof Element)) return false;
    if (target.matches('textarea, [contenteditable="true"]')) return true;
    if (!target.matches('input')) return false;
    const type = String(target.getAttribute('type') || 'text').toLowerCase();
    return !['button', 'checkbox', 'radio', 'range', 'file', 'color', 'submit', 'reset', 'image', 'hidden'].includes(type);
  };

  const bindKeyboardAwareNav = (closeMenu) => {
    if (document.documentElement.dataset.guccShellKeyboardBound === 'true') return;
    document.documentElement.dataset.guccShellKeyboardBound = 'true';

    const sync = () => {
      const mobile = window.matchMedia('(max-width: 1023px)').matches;
      document.body?.classList.toggle('gucc-shell-keyboard', mobile && isTextEntry(document.activeElement));
    };

    document.addEventListener('focusin', (event) => {
      if (window.matchMedia('(max-width: 1023px)').matches && isTextEntry(event.target)) {
        document.body?.classList.add('gucc-shell-keyboard');
        closeMenu();
      }
    });
    document.addEventListener('focusout', () => window.setTimeout(sync, 0));
    window.addEventListener('resize', sync, { passive: true });
    window.visualViewport?.addEventListener('resize', sync, { passive: true });
    sync();
  };

  // Adapt existing navigation controls; their click handlers remain the only router.
  // A phone sheet keeps every label whole; desktop keeps its professional navigation.
  const enhanceWorkspaceNavigation = () => {
    const routes = [
      ['.os-nav', ':scope > button[data-view]', '工作区', 'span', 1000],
      ['#sixNavList', '.six-step', '成果', 'strong', 700],
      ['.flow-nav', '.flow-step', '流程', 'span', 700],
      ['#platformEditorNav', 'button', '平台', null, 700]
    ];
    routes.forEach(([selector, children, title, copySelector, breakpoint]) => {
      const source = document.querySelector(selector);
      if (!source || source.dataset.guccPicker) return;
      source.dataset.guccPicker = 'true';
      source.classList.add('gucc-picker-source');
      const label = document.createElement('div');
      label.className = `gucc-mobile-picker gucc-mobile-picker-${breakpoint}`;
      const caption = document.createElement('span');
      caption.textContent = title;
      const select = document.createElement('button');
      select.type = 'button';
      select.setAttribute('aria-label', `选择${title}`);
      select.setAttribute('aria-haspopup', 'dialog');
      const dialog = document.createElement('dialog');
      dialog.className = 'gucc-nav-dialog';
      dialog.id = `guccNav-${selector.replace(/[^a-zA-Z]/g, '')}`;
      dialog.setAttribute('aria-label', `选择${title}`);
      select.setAttribute('aria-controls', dialog.id);
      select.setAttribute('aria-expanded', 'false');
      const heading = document.createElement('header');
      const headingText = document.createElement('h2');
      headingText.textContent = `选择${title}`;
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '关闭';
      close.setAttribute('aria-label', `关闭${title}选择`);
      const choices = document.createElement('nav');
      choices.setAttribute('aria-label', title);
      heading.append(headingText, close);
      dialog.append(heading, choices);
      // Explicit focus loop for keyboard users. Native dialog Tab traversal may
      // focus the document when the number of workspace choices changes.
      dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab' || !dialog.open) return;
        const focusable = [close, ...choices.querySelectorAll('button:not([disabled])')]
          .filter(el => el.getClientRects().length && !el.hidden);
        if (!focusable.length) {
          event.preventDefault();
          dialog.focus({ preventScroll: true });
          return;
        }
        const current = document.activeElement;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && (current === first || current === dialog)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        } else if (!event.shiftKey && (current === last || current === dialog)) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
      });
      document.body.append(dialog);
      const count = document.createElement('span');
      count.className = 'gucc-picker-count';
      count.setAttribute('aria-hidden', 'true');
      label.append(caption, select, count);
      source.before(label);
      let buttons = [], names = [];
      const sync = () => {
        buttons = [...source.querySelectorAll(children)];
        names = buttons.map(button => {
          const copy = (copySelector && button.querySelector(copySelector) || button).cloneNode(true);
          copy.querySelectorAll('small, i, b').forEach(node => node.remove());
          return copy.textContent.trim();
        });
        const active = Math.max(0, buttons.findIndex(button => button.matches('.active, [aria-pressed="true"], [aria-selected="true"]')));
        select.textContent = names[active] || '选择';
        count.textContent = `${String(active + 1).padStart(2, '0')} / ${String(buttons.length).padStart(2, '0')}`;
        buttons.forEach((button, index) => {
          if (index === active) button.setAttribute('aria-current', selector === '.flow-nav' ? 'step' : 'true');
          else button.removeAttribute('aria-current');
        });
        label.hidden = !buttons.length;
      };
      const dismiss = () => dialog.close();
      close.addEventListener('click', dismiss);
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
      });
      dialog.addEventListener('close', () => {
        select.setAttribute('aria-expanded', 'false');
        const target = select.getClientRects().length ? select : buttons.find(button => button.hasAttribute('aria-current'));
        target?.focus({ preventScroll: true });
      });
      select.addEventListener('click', () => {
        choices.replaceChildren(...names.map((name, index) => {
          const choice = document.createElement('button');
          choice.type = 'button';
          const number = document.createElement('span');
          number.textContent = String(index + 1).padStart(2, '0');
          const text = document.createElement('span');
          text.textContent = name;
          choice.append(number, text);
          if (buttons[index].hasAttribute('aria-current')) choice.setAttribute('aria-current', buttons[index].getAttribute('aria-current'));
          choice.addEventListener('click', () => {
            dialog.close();
            buttons[index]?.click();
            sync();
          });
          return choice;
        }));
        dialog.showModal();
        select.setAttribute('aria-expanded', 'true');
        choices.querySelector('[aria-current]')?.focus({ preventScroll: true });
      });
      new MutationObserver(sync).observe(source, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'aria-pressed', 'aria-selected']
      });
      matchMedia(`(max-width: ${breakpoint}px)`).addEventListener('change', event => {
        if (!event.matches && dialog.open) dismiss();
      });
      sync();
    });
  };

  const navIcon = (key) => {
    const paths = {
      home: '<path d="m3 10 9-7 9 7v10H4V10m5 10v-7h6v7"/>',
      db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
      create: '<path d="M3 7V3h4m10 0h4v4M3 17v4h4m10 0h4v-4M9 7l8 5-8 5Z"/>',
      library: '<path d="M4 4h6v16H4Zm10 0h6v16h-6ZM7 8v3m10-3v3"/>',
      more: '<circle cx="4" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="20" cy="12" r="1"/>'
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[key]}</svg>`;
  };

  // Command palette deliberately uses existing authenticated pages and filters.
  // It never reads private data directly or writes an unverified project context.
  // Prefer the current document's explicit identity over another tab's remembered context.
  // Destination URLs are hints only; authenticated tools still verify the project/video.
  const contextRoute = (href, explicit) => {
    const u = new URL(href, normalizedRoot);
    const valid = v => typeof v === 'string' && v.length > 0 && v.length <= 240 && !/[\u0000-\u001f\u007f/?#&<>]/.test(v);
    let ctx = explicit;
    if (!ctx) {
      const current = new URLSearchParams(location.search);
      const documentContext = window.GuccCreatorWorkspace?.context?.();
      if (documentContext?.projectId) ctx = documentContext;
      else if (current.has('project')) ctx = {projectId:current.get('project'),videoId:current.get('video')};
      else { try { ctx = JSON.parse(localStorage.getItem('gucc_creator_active_context_v1') || '{}'); } catch {} }
    }
    if (valid(ctx?.projectId)) {
      u.searchParams.set('project', ctx.projectId);
      if (valid(ctx.videoId)) u.searchParams.set('video', ctx.videoId); else u.searchParams.delete('video');
    } else {u.searchParams.delete('project');u.searchParams.delete('video');}
    return u.href;
  };
  const creatorRoute = (view, extra = {}) => {
    const u = new URL(contextRoute(creatorHome));
    u.searchParams.set('view', view);
    for (const [key, value] of Object.entries(extra)) u.searchParams.set(key,value);
    return u.href;
  };
  const initCommandPalette = () => {
    if (document.getElementById('guccCommandPalette') || window.top !== window || !window.HTMLDialogElement) return;
    const dialog = document.createElement('dialog');
    dialog.id='guccCommandPalette'; dialog.className='gucc-command-palette';
    dialog.setAttribute('aria-labelledby','guccCommandTitle');
    dialog.innerHTML='<header><div><small>GUCC / COMMAND</small><h2 id="guccCommandTitle">快速搜索与操作</h2></div><button type="button" data-command-close aria-label="关闭搜索">关闭</button></header><input id="guccCommandQuery" type="search" autocomplete="off" placeholder="输入角色、阵容、机制、版本或功能…" aria-label="输入搜索词"><p class="gucc-command-note">搜索会进入相应数据库或资料库，不在这里复制私人资料。</p><nav id="guccCommandResults" aria-label="快捷操作"></nav>';
    document.body.append(dialog);
    const input=dialog.querySelector('input'),results=dialog.querySelector('nav');
    const db=(tab,key,q,empty)=> {
      const u=new URL('apps/command-center/',normalizedRoot);
      u.search=new URLSearchParams({tab,...empty,[key]:q}).toString();return u.href;
    };
    const routes=[
      ['角色','角色研究 · 角色名 / 查找','characters','cq',{cg:'',cgx:'',crs:'',cbs:''}],
      ['阵容','阵容研究 · 成员 / 配队','parties','pq',{pg:'',pgx:'',ps:''}],
      ['机制','机制百科 · 战斗 / 机制','mechanisms','mk',{mg:'',mt:'',mr:''}],
      ['版本','版本与卡池 · 角色 / 排期','versions','vq',{vg:'',vgx:''}]
    ];
    function populate(){
      const q=input.value.trim();
      const records=routes.map(([label,note,tab,key,empty])=>({label:q?'搜索'+label+'：'+q:label+'数据库',note,url:()=>db(tab,key,q,empty)}));
      const story=new URL('reference/story-library.html',normalizedRoot);if(q)story.searchParams.set('q',q);
      records.push({label:q?'搜索剧情资料：'+q:'剧情资料库',note:'剧情 / 版本 / 角色',url:()=>story.href});
      const archive=new URL('reference/aura-archive.html',normalizedRoot);if(q)archive.searchParams.set('q',q);
      records.push({label:q?'搜索资料目录：'+q:'知识与资料中心',note:'研究入口 / Prompt / 方法 / 个人资料链接',url:()=>archive.href});
      const actions=[
        {label:'继续上次创作',note:'当前项目与视频 / 项目中枢',url:()=>creatorRoute('outcomes')},
        {label:'打开创作工作台',note:'固定 Prompt / 灵活编排',url:()=>creatorRoute('creation')},
        {label:'登记新选题',note:'快速录入视频想法',url:()=>creatorRoute('outcomes',{newProject:'1'})},
        {label:'发布与复盘',note:'当前视频 / 发布资料',url:()=>creatorRoute('release')},
        {label:'规则与资料',note:'创作规范 / 能力',url:()=>creatorRoute('knowledge')},
        {label:'创作工坊',note:'完整星环 / 并行项目',url:()=>contextRoute(studioLanding)},
        {label:'返回指挥台',note:'首页 / 游戏研究与创作',url:()=>normalizedRoot},
        {label:'研究资源',note:'官方资料 / 外部资料 / Notion',url:()=>new URL('reference/resource-library.html',normalizedRoot).href},
        {label:'行动中枢',note:'一键启动 / 游戏情报 / 创作运营 / 学习参考',url:()=>new URL('apps/action-hub/',normalizedRoot).href},
        {label:'内容配置',note:'AI 规范 / 版本管理 / 原文',url:()=>new URL('apps/content-control/',normalizedRoot).href},
        {label:'系统指南',note:'维护 / 部署 / 设置',url:()=>new URL('docs/supabase-setup.html',normalizedRoot).href}
      ];
      const matched=actions.filter(a=>!q||(a.label+' '+a.note).toLowerCase().includes(q.toLowerCase()));
      results.replaceChildren(...[...matched,...records].map(a=>{
        const link=document.createElement('a');link.href=a.url();
        const title=document.createElement('strong');title.textContent=a.label;
        const note=document.createElement('small');note.textContent=a.note;
        link.append(title,note);return link;
      }));
    }
    let previous=null;
    function open(){
      if(dialog.open||document.body.classList.contains('is-locked')||document.querySelector('dialog[open]')||document.body.classList.contains('editor-open'))return;
      previous=document.activeElement; input.value='';populate();dialog.showModal();input.focus();
    }
    dialog.querySelector('[data-command-close]').addEventListener('click',()=>dialog.close());
    // Close deterministically on Escape, even when another page-level handler intercepts the native cancel event.
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dialog.close();}},true);
    dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();});
    dialog.addEventListener('close',()=>previous?.focus?.({preventScroll:true}));
    input.addEventListener('input',populate);
    input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('a')?.focus();}else if(e.key==='Enter'){e.preventDefault();results.querySelector('a')?.click();}});
    results.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();const links=[...results.querySelectorAll('a')],i=links.indexOf(document.activeElement);if(e.key==='ArrowUp'&&i===0)input.focus();else links[(i+(e.key==='ArrowDown'?1:-1)+links.length)%links.length]?.focus();});
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.altKey){if(document.body.classList.contains('is-locked'))return;e.preventDefault();if(dialog.open)dialog.close();else open();}});
    document.addEventListener('click',e=>{if(!e.target.closest('[data-gucc-command]'))return;e.preventDefault();open();});
  };
  const enhance = () => {
    if (!document.body) return;
    ensureStyles();
    ensureViewportFit();
    document.body.classList.add('gucc-enhanced');
    applyPageClasses();
    normalizeDbPresentation();
    enhancePortalLaunch();
    enhanceCommandCenterFilters();
    enhanceWorkspaceNavigation();
    initCommandPalette();

    const existingDock = document.querySelector('.gucc-shell-dock');
    if (existingDock?.dataset.shellVersion === '7') return;
    if (existingDock) existingDock.remove();

    const dock = document.createElement('nav');
    dock.className = 'gucc-shell-dock';
    dock.dataset.shellVersion = '7';
    dock.setAttribute('aria-label', 'GUCC 全局导航');

    dock.innerHTML = navItems.map((item) => {
      if (item.type === 'link') {
        return `
          <a class="gucc-shell-link${item.active ? ' is-active' : ''}" href="${escapeHtml(item.href)}" data-shell-destination="${item.key}"${item.context ? ' data-gucc-context-route=""' : ''} title="${escapeHtml(item.label)}"${(item.current ?? item.active) ? ' aria-current="page"' : ''}>
            ${navIcon(item.key)}<span>${escapeHtml(item.label)}</span>
          </a>`;
      }
      return `
        <a class="gucc-shell-trigger${item.active ? ' is-active' : ''}" href="#guccShellMenu" role="button" data-shell-menu="${item.key}" aria-haspopup="true" aria-expanded="false" aria-controls="guccShellMenu">
          ${navIcon(item.key)}<span>${escapeHtml(item.label)}</span>
        </a>`;
    }).join('');

    const menu = document.createElement('div');
    menu.id = 'guccShellMenu';
    menu.className = 'gucc-shell-menu';
    menu.hidden = true;
    dock.appendChild(menu);
    document.body.appendChild(dock);
    const refreshContextRoutes = (ctx) => {
      document.querySelectorAll('a[data-gucc-context-route]').forEach(a=>{
        const target=a.dataset.guccContextRoute || a.href;
        if(!target)return;
        if(!a.dataset.guccContextRoute)a.dataset.guccContextRoute=target;
        a.href=contextRoute(target,ctx);
      });
    };
    refreshContextRoutes();
    window.addEventListener('gucc:creator-context-changed',e=>refreshContextRoutes(e.detail));
    window.addEventListener('gucc:workspace-ready',e=>refreshContextRoutes(e.detail));
    document.addEventListener('pointerdown',e=>{if(e.target.closest('a[data-gucc-context-route]'))refreshContextRoutes();},true);
    document.addEventListener('focusin',e=>{if(e.target.closest('a[data-gucc-context-route]'))refreshContextRoutes();});
    let openKey = '';

    const closeMenu = () => {
      openKey = '';
      menu.hidden = true;
      delete menu.dataset.group;
      dock.querySelectorAll('.gucc-shell-trigger').forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
    };

    const openMenu = (key, trigger) => {
      const group = groups[key];
      if (!group) return;
      if (openKey === key && !menu.hidden) {
        closeMenu();
        return;
      }
      openKey = key;
      menu.dataset.group = key;
      menu.innerHTML = `
        <div class="gucc-shell-menu-head">
          <strong>${escapeHtml(group.title)}</strong>
          <span>${escapeHtml(group.hint)}</span>
        </div>
        <div class="gucc-shell-menu-grid">
          ${group.items.map((item) => `
            <a class="gucc-shell-menu-item${item.active ? ' is-active' : ''}" href="${item.href}"${item.command?' data-gucc-command':''}${item.active ? ' aria-current="page"' : ''}>
              <b aria-hidden="true">${escapeHtml(item.icon)}</b>
              <span><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.note)}</small></span>
            </a>`).join('')}
        </div>`;
      menu.hidden = false;
      dock.querySelectorAll('.gucc-shell-trigger').forEach((item) => item.setAttribute('aria-expanded', String(item === trigger)));
    };

    dock.addEventListener('click', (event) => {
      if(event.target.closest('[data-gucc-command]')){closeMenu();return;}
      const trigger = event.target.closest('.gucc-shell-trigger');
      if (!trigger) return;
      event.preventDefault();
      openMenu(trigger.dataset.shellMenu, trigger);
    });

    document.addEventListener('click', (event) => {
      if (!dock.contains(event.target)) closeMenu();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && openKey) {
        const trigger = dock.querySelector(`[data-shell-menu="${openKey}"]`);
        closeMenu();
        trigger?.focus();
      }
    });

    dock.addEventListener('keydown', (event) => {
      if (event.key === ' ' && event.target.matches('.gucc-shell-trigger')) {
        event.preventDefault();
        event.target.click();
      }
    });

    window.addEventListener('resize', closeMenu, { passive: true });
    bindKeyboardAwareNav(closeMenu);
  };

  ensureStyles();
  ensureViewportFit();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhance, { once: true });
  } else {
    enhance();
  }
})();
