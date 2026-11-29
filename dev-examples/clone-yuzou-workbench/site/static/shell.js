/* Shared navigation behavior for the app and standalone resource pages. */
(() => {
  const nav = document.querySelector('.v3-topbar .app-tabs');
  if (!nav) return;
  // 清单来自 /static/routes.js：不再在本文件维护第二份路由表。
  const NAV = window.APP_NAV;
  if (!NAV) return;
  const routes = NAV.shellRoutes;
  const menu = document.createElement('dialog');
  menu.className = 'shell-menu'; menu.id = 'shell-more-menu';
  menu.setAttribute('aria-labelledby', 'shell-more-title');
  const mobileQuery = matchMedia('(max-width: 760px)');
  const heading = document.createElement('h2'); heading.id = 'shell-more-title'; heading.textContent = '全部功能';
  heading.tabIndex = -1;
  const close = document.createElement('button'); close.type = 'button'; close.className = 'shell-menu-close'; close.textContent = '关闭';
  const list = document.createElement('nav'); list.setAttribute('aria-label', '全部功能');
  const mobileAccount = document.createElement('section');
  mobileAccount.className = 'shell-mobile-account';
  mobileAccount.hidden = true;
  mobileAccount.innerHTML = '<div><span>我的积分</span><strong id="shell-mobile-balance">—</strong></div><a href="/pricing#points" data-shell-recharge>充积分 <span aria-hidden="true">→</span></a><button type="button" data-shell-wallet>积分明细</button>';
  mobileAccount.querySelector('[data-shell-wallet]').addEventListener('click', () => {
    menu.close();
    document.querySelector('#wallet-settings-button')?.click();
  });
  const mobileList = document.createElement('nav');
  mobileList.className = 'shell-menu-mobile-nav';
  mobileList.setAttribute('aria-label', '手机端功能分组');
  mobileList.hidden = true;
  menu.append(heading, close, mobileAccount, list, mobileList); document.body.append(menu);
  const ordered = document.createDocumentFragment();
  let mobileGroup = null;
  const mobileGroups = new Map();
  for (const [href, label, short] of routes) {
    let link = nav.querySelector(`a[href="${href}"]`);
    const spec = NAV.itemFor(href);
    if (!link && spec && spec.fallback) {
      link = document.createElement('a'); link.href = href;
      // 独立页面不能挂 data-view：app.js 会把它当应用内视图处理，导致白屏。
      if (spec.view && !spec.page) link.dataset.view = spec.view;
      link.innerHTML = `${spec.icon}<span>${spec.label}</span>`;
    }
    if (!link) continue;
    if (spec && spec.group) {
      if (!mobileGroups.has(spec.group)) {
        const caption = document.createElement('div'); caption.className = 'nav-group-label';
        caption.textContent = spec.group; ordered.append(caption);
        mobileGroup = document.createElement('details'); mobileGroup.className = 'shell-menu-group';
        mobileGroup.open = spec.group === '创作';
        const menuCaption = document.createElement('summary'); menuCaption.className = 'nav-group-label';
        menuCaption.textContent = spec.group;
        const groupLinks = document.createElement('div'); groupLinks.className = 'shell-menu-group-links';
        mobileGroup.append(menuCaption, groupLinks); mobileList.append(mobileGroup);
        mobileGroups.set(spec.group, mobileGroup);
      } else {
        mobileGroup = mobileGroups.get(spec.group);
      }
    }
    // 未完工的内测功能：入口先按隐藏渲染，再由 app.js 的 syncAdminVisibility()
    // 按站长身份解除。宁可闪一下，也不要先给普通用户看到入口。
    if (spec?.adminOnly) { link.dataset.ownerOnly = 'true'; link.hidden = true; }
    ordered.append(link);
    link.setAttribute('aria-label', label); link.title = label;
    const text = link.querySelector('span'); if (text) text.textContent = label;
    if (short) {
      link.dataset.shellPrimary = 'true';
      const compact = document.createElement('span'); compact.className = 'nav-short';
      compact.textContent = short; compact.setAttribute('aria-hidden', 'true'); link.append(compact);
    }
    const isMobilePrimary = ['/', '/hotspots', '/wechat-plus', '/viral-remix'].includes(href);
    const choice = document.createElement('a'); choice.href = href; choice.textContent = label;
    if (spec?.adminOnly) { choice.dataset.ownerOnly = 'true'; choice.hidden = true; }
    choice.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault(); menu.close(); link.click();
    });
    list.append(choice);
    if (!isMobilePrimary) {
      const mobileChoice = document.createElement('a'); mobileChoice.href = href; mobileChoice.textContent = label;
      if (spec?.adminOnly) { mobileChoice.dataset.ownerOnly = 'true'; mobileChoice.hidden = true; }
      mobileChoice.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault(); menu.close(); link.click();
      });
      (mobileGroup?.querySelector('.shell-menu-group-links') || mobileList).append(mobileChoice);
    }
  }
  const community = document.createElement('button');
  community.type = 'button'; community.className = 'shell-community-entry';
  community.textContent = '社区 · 反馈与群聊';
  community.addEventListener('click', () => { menu.close(); document.querySelector('.community-trigger')?.click(); });
  list.append(community);
  const mobileCommunity = community.cloneNode(false);
  mobileCommunity.textContent = community.textContent;
  mobileCommunity.addEventListener('click', () => { menu.close(); document.querySelector('.community-trigger')?.click(); });
  mobileList.append(mobileCommunity);
  mobileList.querySelectorAll('.shell-menu-group').forEach(group => {
    if (!group.querySelector('.shell-menu-group-links a')) group.remove();
  });
  const more = document.createElement('button'); more.type = 'button'; more.className = 'shell-mobile-more';
  more.dataset.view = 'more';
  const moreMarkup = {
    desktop: '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="8" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r=".8" fill="currentColor" stroke="none"/></svg><span>创作中心</span>',
    mobile: '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v8M8 12h8"/></svg>',
  };
  const desktopMoreLabel = more.getAttribute('aria-label');
  const desktopMoreTitle = more.getAttribute('title');
  more.setAttribute('aria-controls', menu.id); more.setAttribute('aria-expanded', 'false');
  const syncMenuMode = (isMobile) => {
    heading.textContent = isMobile ? '账户与功能' : '全部功能';
    mobileAccount.hidden = !isMobile;
    list.hidden = isMobile;
    mobileList.hidden = !isMobile;
    more.innerHTML = isMobile ? moreMarkup.mobile : moreMarkup.desktop;
    if (isMobile) {
      more.setAttribute('aria-label', '创作');
      more.title = '创作';
    } else {
      if (desktopMoreLabel === null) more.removeAttribute('aria-label');
      else more.setAttribute('aria-label', desktopMoreLabel);
      if (desktopMoreTitle === null) more.removeAttribute('title');
      else more.setAttribute('title', desktopMoreTitle);
    }
  };
  syncMenuMode(mobileQuery.matches);
  more.addEventListener('click', event => {
    if (mobileQuery.matches && window.AppNav?.setActiveView) {
      event.preventDefault();
      window.AppNav.setActiveView('more', true);
      event.stopImmediatePropagation();
      return;
    }
    syncMenuMode(mobileQuery.matches); menu.showModal(); heading.focus({preventScroll:true}); more.setAttribute('aria-expanded', 'true');
    event.stopImmediatePropagation();
  });
  close.addEventListener('click', () => menu.close());
  menu.addEventListener('close', () => more.setAttribute('aria-expanded', 'false'));
  menu.addEventListener('click', event => {
    const rect = menu.getBoundingClientRect();
    if (event.target === menu && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) menu.close();
  });
  const my = document.createElement('button'); my.type = 'button'; my.className = 'shell-mobile-my';
  my.dataset.view = 'my'; my.setAttribute('aria-label', '我的'); my.title = '我的';
  my.innerHTML = '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.1" r="3.1"/><path d="M5.1 19.8c.9-3.1 3.2-4.8 6.9-4.8s6 1.7 6.9 4.8"/><path d="M7.2 20.1h9.6"/></svg><span>我的</span>';
  my.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault(); window.AppNav?.setActiveView('my', true); event.stopImmediatePropagation();
  });
  nav.replaceChildren(ordered, more, my);
  // Mark the final footer only after all links and inline SVG icons are ready.
  // CSS hides the pre-rebuild list on small screens, preventing a one-frame
  // icon swap while deferred shell.js is executing.
  nav.dataset.shellReady = 'true';

  /* ---------- 找灵感：底栏 tab 从直跳热点广场改为弹层入口 ----------
     五个灵感功能（热点广场 / 选题灵感库 / 爆款对标 / 低粉爆文 / 低粉爆图）原来散在
     「更多」页，底栏「找灵感」只通向其中一个。手机端点击先弹底部面板，
     四张液态玻璃卡片竖排，选完再进对应视图；桌面端保持原直跳不变。 */
  const hotspotsTab = nav.querySelector('a[data-view="hotspots"]');
  if (hotspotsTab) {
    const INSPIRE_ENTRIES = [
      ['hotspots', '热点广场', '免费 · 实时热点',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s5 4.3 5 8.8a5 5 0 0 1-10 0c0-1.6.7-3 1.6-4.2.4.9 1 1.6 1 1.6C10.2 6.6 12 3 12 3z"/></svg>'],
      ['topic-library', '选题灵感库', '持续发现选题',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0-4 10.4c.7.7 1 1.6 1 2.6h6c0-1 .3-1.9 1-2.6A6 6 0 0 0 12 3z"/><path d="M9.5 19.5h5M10.5 21.5h3"/></svg>'],
      ['benchmark', '爆款对标', '完整账号榜单与领域筛选',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8 15v-3M12 15V8M16 15v-5"/></svg>'],
      ['lowfans', '低粉爆文', '热门图文参考',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10.5 12h5M10.5 16h5"/></svg>'],
      ['image-board', '低粉爆图', '贴图内容灵感',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9.5" cy="10" r="1.4"/><path d="m5.5 17 4-4 3 3 2.5-2.5 3.5 3.5"/></svg>'],
      ['video-board', '低粉爆款视频', '抖音各行业小号爆款',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="m10 9 5 3-5 3z"/></svg>'],
    ];
    const inspireSheet = document.createElement('dialog');
    inspireSheet.className = 'inspiration-sheet';
    inspireSheet.setAttribute('aria-label', '找灵感');
    inspireSheet.innerHTML = `
      <div class="insp-head">
        <div><h2>找灵感</h2><p>热点、选题、对标、爆文、爆图、视频，六个入口都在这</p></div>
        <button type="button" class="insp-close" aria-label="关闭">✕</button>
      </div>
      <div class="insp-cards">${INSPIRE_ENTRIES.map(([view, label, desc, icon]) => `
        <button type="button" class="insp-card" data-insp-view="${view}">
          <span class="insp-icon">${icon}</span>
          <span class="insp-text"><strong>${label}</strong><small>${desc}</small></span>
          <span class="insp-arrow" aria-hidden="true">→</span>
        </button>`).join('')}
      </div>`;
    document.body.append(inspireSheet);
    inspireSheet.addEventListener('click', event => {
      const card = event.target.closest('[data-insp-view]');
      if (card) {
        inspireSheet.close();
        window.AppNav?.setActiveView(card.dataset.inspView, true);
        return;
      }
      if (event.target === inspireSheet) {
        const rect = inspireSheet.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) inspireSheet.close();
      }
    });
    inspireSheet.querySelector('.insp-close').addEventListener('click', () => inspireSheet.close());
    /* 挂在 nav 上的捕获监听：app.js 在链接节点上挂了直跳监听（先注册），
       同一节点上后注册的捕获拦不住它，必须在父节点捕获阶段截停。 */
    nav.addEventListener('click', event => {
      if (!mobileQuery.matches) return;
      if (!event.target.closest || !event.target.closest('a[data-view="hotspots"]')) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault(); event.stopImmediatePropagation();
      inspireSheet.showModal();
    }, true);
    /* 四个灵感视图中的任何一个激活时，底栏「找灵感」保持高亮；
       body 的 *-body class 由 app.js setActiveView 维护，是现成的信号源。
       桌面端不参与（侧栏里四个功能各有自己的入口，不能双高亮）。 */
    const INSPIRE_BODIES = ['hotspots-body', 'topic-library-body', 'benchmark-body', 'lowfans-body', 'image-board-body', 'video-board-body'];
    const syncInspireTab = () => {
      if (mobileQuery.matches) hotspotsTab.classList.toggle('active', INSPIRE_BODIES.some(c => document.body.classList.contains(c)));
      else hotspotsTab.classList.toggle('active', document.body.classList.contains('hotspots-body'));
    };
    new MutationObserver(syncInspireTab).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    syncInspireTab();
  }

  /* 「更多资源」不再从路由表自动回填。自动补全把内测功能 / 创作 / 工具 /
     账户四种语义混进同一个网格，排序还由 routes.js 的数组顺序决定，结果是
     一屏十个没有分组、没有主次的大字块。页面清单已改为 index.html 手写分组，
     新增功能时请同时补一条静态节点，不要再打开这段自动补全。 */
  // Keep permission-driven account/admin actions reachable on the mobile More page.
  // The original settings menu remains the source of truth for visibility and handlers.
  const accountGrid = document.querySelector('.more-account-actions .more-link-grid');
  const myAccountGrid = document.querySelector('.my-account-actions');
  const settingsSource = document.querySelector('#settings-menu');
  if ((accountGrid || myAccountGrid) && settingsSource) {
    // V2：站长后台入口已收敛为单个 owner-center-button，手机「我的」页只需映射它。
    // 其余旧 id 保留仅为兼容仍可能存在的旧 DOM，新增入口必须加进这个集合。
    const accountActionIds = new Set(['owner-center-button', 'api-settings-button', 'agent-center-button', 'bill-settings-button',
      'agent-admin-button', 'admin-users-button', 'owner-revenue-button', 'owner-behavior-button', 'owner-referral-growth-button']);
    const pairs = [...settingsSource.querySelectorAll(':scope > button')]
      .filter(source => accountActionIds.has(source.id))
      .map(source => {
      const links = [accountGrid, myAccountGrid].filter(Boolean).map(grid => {
        const link = document.createElement('button');
        link.type = 'button'; link.dataset.sourceId = source.id; link.innerHTML = source.innerHTML;
        link.addEventListener('click', () => { if (!source.hidden && !source.disabled) source.click(); });
        grid.append(link); return link;
      });
      return {source, links};
      });
    const syncAccount = () => pairs.forEach(({source, links}) => links.forEach(link => {
      link.hidden = source.hidden; link.disabled = source.disabled; link.innerHTML = source.innerHTML;
    }));
    new MutationObserver(syncAccount).observe(settingsSource, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['hidden','disabled']});
    syncAccount();
  }
  const mobileTargets = ['/', '/hotspots', '/viral-remix'];
  const mobileLabel = new Map([['/', '首页'], ['/hotspots', '找灵感'], ['/viral-remix', '复刻爆图']]);
  const desktopLabels = new Map([...nav.querySelectorAll('a')]
    .filter(link => mobileTargets.includes(link.getAttribute('href')))
    .map(link => [link.getAttribute('href'), {
      text: link.querySelector('span')?.textContent ?? '',
      ariaLabel: link.getAttribute('aria-label'),
      title: link.getAttribute('title'),
      primary: link.getAttribute('data-shell-primary'),
      compact: link.querySelector('.nav-short')?.textContent ?? null,
    }]));
  const syncMobileLabels = (isMobile) => {
    if (isMobile) {
      const plus = nav.querySelector('a[href="/wechat-plus"]');
      if (plus) {
        plus.dataset.mobileHidden = 'true'; plus.classList.add('shell-mobile-hidden');
        plus.setAttribute('aria-hidden', 'true');
        plus.tabIndex = -1;
        plus.style.display = 'none';
      }
    } else {
      const plus = nav.querySelector('a[href="/wechat-plus"]');
      if (plus?.dataset.mobileHidden === 'true') {
        plus.removeAttribute('aria-hidden'); plus.removeAttribute('tabindex'); plus.classList.remove('shell-mobile-hidden'); delete plus.dataset.mobileHidden;
      }
    }
    for (const link of nav.querySelectorAll('a')) {
      const href = link.getAttribute('href');
      if (!mobileTargets.includes(href)) continue;
      const original = desktopLabels.get(href);
      const label = mobileLabel.get(href);
      const text = link.querySelector('span');
      const compact = link.querySelector('.nav-short');
      if (isMobile) {
        if (text) text.textContent = label;
        link.dataset.shellPrimary = 'true';
        if (compact) compact.textContent = label;
        link.setAttribute('aria-label', label);
        link.title = label;
      } else {
        if (text) text.textContent = original.text;
        if (compact && original.compact !== null) compact.textContent = original.compact;
        for (const [name, value] of [['aria-label', original.ariaLabel], ['title', original.title], ['data-shell-primary', original.primary]]) {
          if (value === null) link.removeAttribute(name);
          else link.setAttribute(name, value);
        }
      }
    }
  };
  if (mobileQuery.matches) syncMobileLabels(true);
  const balance = document.querySelector('#wallet-balance');
  // 积分换算胶囊（我的页）：与爆款贴图 2 分/张、写作 10 分/篇 同口径
  const syncCreditConvert = () => {
    const chip = document.querySelector('#my-credit-convert');
    if (!chip) return;
    const n = parseInt((balance ? balance.textContent : '').replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(n)) { chip.hidden = true; return; }
    chip.textContent = `≈ 生成 ${Math.floor(n / 2)} 张图 · 写 ${Math.floor(n / 10)} 篇文章`;
    chip.hidden = false;
  };
  if (balance) mobileAccount.querySelector('#shell-mobile-balance').textContent = balance.textContent;
  if (balance) document.querySelector('#my-wallet-balance')?.replaceChildren(balance.textContent);
  syncCreditConvert();
  if (balance) new MutationObserver(() => {
    mobileAccount.querySelector('#shell-mobile-balance').textContent = balance.textContent;
    document.querySelector('#my-wallet-balance')?.replaceChildren(balance.textContent);
    syncCreditConvert();
    const moreBalance = document.querySelector('#more-wallet-balance');
    if (moreBalance) moreBalance.textContent = balance.textContent;
  }).observe(balance, {subtree:true, childList:true, characterData:true});
  const moreBalance = document.querySelector('#more-wallet-balance');
  if (moreBalance && balance) moreBalance.textContent = balance.textContent;
  const myBalance = document.querySelector('#my-wallet-balance');
  if (myBalance && balance) myBalance.textContent = balance.textContent;
  const sync = () => {
    for (const link of nav.querySelectorAll('a')) {
      if(link.classList.contains('active'))link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    const secondaryActive = more.classList.contains('active') || !!nav.querySelector('a.active:not([data-shell-primary])');
    if (more.classList.contains('active') !== secondaryActive) more.classList.toggle('active', secondaryActive);
    for (const choice of menu.querySelectorAll('nav a[href]')) {
      const source = nav.querySelector(`a[href="${choice.getAttribute('href')}"]`);
      if (source?.classList.contains('active')) choice.setAttribute('aria-current', 'page');
      else choice.removeAttribute('aria-current');
    }
  };
  new MutationObserver(sync).observe(nav, {subtree:true, attributes:true, attributeFilter:['class']}); sync();
  mobileQuery.addEventListener('change', event => {
    syncMenuMode(event.matches);
    syncMobileLabels(event.matches);
    if (!event.matches && menu.open) menu.close();
  });
})();
