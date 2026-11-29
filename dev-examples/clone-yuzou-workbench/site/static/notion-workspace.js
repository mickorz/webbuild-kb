/* Presentation only: reuse all existing navigation and Skill request handlers. */
(() => {
  const header = document.querySelector('.v3-topbar');
  const nav = header.querySelector('.app-tabs');
  // Keep this entry explicit: the sidebar is reconstructed below and older
  // cached/embedded shells may not contain the server-rendered link yet.
  function ensureViralRemixEntry() {
    let entry = nav.querySelector('[data-view="viral-remix"]');
    if (!entry) {
      entry = document.createElement('a');
      entry.href = '/viral-remix'; entry.dataset.view = 'viral-remix';
      entry.innerHTML = '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 15 3-3 2 2 3-4 2 3"/><circle cx="8.5" cy="8.5" r="1.2"/><path d="M16 3v4M14 5h4"/></svg><span>爆款贴图复刻</span>';
    }
    const tieTu = nav.querySelector('[data-view="tie-tu"]');
    if (tieTu) tieTu.insertAdjacentElement('afterend', entry);
  }
  ensureViralRemixEntry();
  nav.id = 'workspace-navigation';
  const menu = document.createElement('button');
  menu.type = 'button'; menu.className = 'workspace-menu-toggle';
  menu.textContent = '菜单'; menu.setAttribute('aria-controls', nav.id);
  menu.setAttribute('aria-expanded', 'false');
  header.prepend(menu);
  function closeMenu() { header.classList.remove('nav-open'); menu.setAttribute('aria-expanded','false'); }
  menu.addEventListener('click', () => {
    const open = header.classList.toggle('nav-open'); menu.setAttribute('aria-expanded', String(open));
  });
  // 菜单清单只有一个来源：/static/routes.js。这里不再写死分组与顺序。
  const NAV = window.APP_NAV;
  /* 手风琴分组（桌面侧栏，审计 D4/D17）：分组标题可点击收起/展开。
     - 用户手动收起过的组记在 localStorage，尊重偏好；
     - 首次访问（没有任何偏好）默认全部收起，只展开当前视图所在的组；
     - 切换视图时 app.js 的 setActiveView 会展开目标组并把当前项滚进视野，
       那是「跟随导航」的临时展开，不写偏好。 */
  const NAV_COLLAPSE_KEY = 'universe.nav-collapsed-groups';
  /* 首次访问（没有任何偏好）的默认展开面：选题灵感 + 创作两组常开，
     其余组收起 —— 全收起会让首页侧栏只剩结构，反而降低可发现性。 */
  // 「账户」默认展开：创作记录入口放在这一组，收起来就等于入口消失。
  const DEFAULT_COLLAPSED = ['内容创作', '工具', '分析', '社区', '资源', '内测功能'];
  const readCollapsedPrefs = () => {
    try {
      const raw = localStorage.getItem(NAV_COLLAPSE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  function buildSidebar() {
    if (!NAV) return;
    // 手机端沿用 shell.js 的扁平底栏，不做分组（分组只服务桌面侧栏）。
    if (window.matchMedia('(max-width: 760px)').matches) return;
    function buildNavItem(href, spec) {
      const a = document.createElement('a');
      a.href = href;
      // 独立页面不能挂 data-view：app.js 会把它当应用内视图处理，导致白屏。
      if (spec.view && !spec.page) a.dataset.view = spec.view;
      // adminOnly 的条目必须带 data-owner-only 且默认 hidden，交给
      // syncAdminVisibility 按身份收放（否则动态新建的节点会绕开站长开关）。
      if (spec.adminOnly) { a.dataset.ownerOnly = 'true'; a.hidden = true; }
      a.innerHTML = `${spec.icon}<span>${spec.label}</span>`;
      return a;
    }
    const extras = {};
    for (const spec of NAV.extras) extras[spec.href] = spec;
    const home = nav.querySelector('a[href="/"]');
    const moreBtn = nav.querySelector('.shell-mobile-more');
    const groups = document.createElement('div');
    groups.className = 'nav-groups';
    const storedPrefs = readCollapsedPrefs();
    // 老偏好里若含「账户」，清掉并回写：创作记录入口在这一组，必须常开。
    const hasPrefs = Array.isArray(storedPrefs);
    if (hasPrefs && storedPrefs.includes('账户')) {
      const cleaned = storedPrefs.filter(g => g !== '账户');
      try { localStorage.setItem(NAV_COLLAPSE_KEY, JSON.stringify(cleaned)); } catch {}
      storedPrefs.splice(0, storedPrefs.length, ...cleaned);
    }
    const collapsed = new Set(hasPrefs ? storedPrefs : DEFAULT_COLLAPSED);
    for (const [label, hrefs] of NAV.notionPlan) {
      const section = document.createElement('section');
      section.className = 'nav-group';
      section.dataset.group = label;
      const cap = document.createElement('button');
      cap.type = 'button';
      cap.className = 'nav-group-label';
      cap.textContent = label;
      cap.setAttribute('aria-expanded', 'true');
      section.appendChild(cap);
      for (const href of hrefs) {
        let el = nav.querySelector(`a[href="${href}"], a[data-view][href$="${href}"]`);
        if (!el && extras[href]) el = buildNavItem(href, extras[href]);
        if (el) section.appendChild(el);
      }
      // 组内一条可见条目都没有就不渲染整组（审计 D9：普通用户的
      // 「内测功能」组之前只剩标题，白占 181px 高度）。
      // 注意这里按 hidden 属性判断；管理员身份解锁发生在 syncAdminVisibility，
      // 本函数会在 initialAccountReady 之后重跑一次，届时可见条目就齐了。
      const visibleLinks = [...section.querySelectorAll('a')].filter(a => !a.hidden);
      if (!visibleLinks.length) continue;
      groups.appendChild(section);
      const applyCollapse = () => {
        const isCollapsed = collapsed.has(label);
        section.classList.toggle('nav-collapsed', isCollapsed);
        cap.setAttribute('aria-expanded', String(!isCollapsed));
      };
      applyCollapse();
      const toggle = () => {
        if (collapsed.has(label)) collapsed.delete(label); else collapsed.add(label);
        try { localStorage.setItem(NAV_COLLAPSE_KEY, JSON.stringify([...collapsed])); } catch {}
        applyCollapse();
      };
      cap.addEventListener('click', toggle);
      cap.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
      });
    }
    nav.innerHTML = '';
    if (home) nav.appendChild(home);
    nav.appendChild(groups);
    if (moreBtn) nav.appendChild(moreBtn);
    // 当前视图所在的组始终展开（跟随导航的临时展开，不写偏好）：
    // 其余组按用户偏好或默认展开面（选题灵感 / 创作）决定是否收起。
    const active = groups.querySelector('a.active') || nav.querySelector('a.active');
    const activeGroup = active?.closest('.nav-group');
    groups.querySelectorAll('.nav-group').forEach(section => {
      const isCurrent = section === activeGroup;
      const isCollapsed = !isCurrent && collapsed.has(section.dataset.group);
      section.classList.toggle('nav-collapsed', isCollapsed);
      section.querySelector('.nav-group-label')?.setAttribute('aria-expanded', String(!isCollapsed));
    });
  }

  // Nav anchors are optional now: a hidden module (e.g. /diagnose) has none,
  // and a bare querySelector would throw here and abort the whole script.
  const relabel = (view, label) => {
    const span = nav.querySelector(`[data-view=${view}] span`);
    if (span) span.textContent = label;
  };
  relabel('diagnose', '账号诊断');
  relabel('hit-detector', '发布前复核');
  function syncNav() {
    // Some legacy theme selectors highlight href="/" on every route.
    nav.querySelectorAll('a').forEach(a => {
      const active = a.classList.contains('active');
      if(active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
    });
  }
  new MutationObserver(syncNav).observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
  syncNav();
  nav.addEventListener('click', e => { if(e.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && header.classList.contains('nav-open')) { closeMenu(); menu.focus(); } });
  document.addEventListener('click',e=>{ if(!header.contains(e.target)) closeMenu(); });
  const names = {'/diagnose':'账号诊断','/hit-detector':'发布前复核'};
  document.querySelectorAll('#home .hc-card').forEach(a=>{ if(names[a.getAttribute('href')]) a.querySelector('.t').textContent=names[a.getAttribute('href')]; });

  // shell.js 是 defer 脚本，会在本文件之后重建一次导航，所以分组要等它跑完再收一次。
  // 另外账号身份解锁（syncAdminVisibility 解除 data-owner-only 的 hidden）发生在
  // loadAccount 之后 —— 站长要看到「内测功能」组，就必须在身份确认后再建一次。
  function scheduleSidebarBuild() {
    buildSidebar();
    window.setTimeout(buildSidebar, 0);
    if (typeof initialAccountReady !== 'undefined') {
      initialAccountReady.then(buildSidebar, buildSidebar);
    }
  }
  if (document.readyState === 'complete') scheduleSidebarBuild();
  else window.addEventListener('load', scheduleSidebarBuild, {once: true});
})();
