/* Single source of truth for application navigation.
 *
 * Every renderer (notion-workspace.js, shell.js, app-navigation.js) derives its
 * list from here, so adding a module means editing this file only. Values are
 * kept identical to the previously hard-coded arrays: same order, same labels,
 * same short labels, same icons, so the rendered DOM does not change.
 */
window.APP_NAV = (() => {
  const svg = (inner) =>
    '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    inner + '</svg>';

  const home = {
    href: '/', view: 'home', label: '首页', short: '首页',
    icon: svg('<path d="M3.8 10.6 12 3.8l8.2 6.8v8.1a1.5 1.5 0 0 1-1.5 1.5H5.3a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9.2 20.2v-5.8h5.6v5.8"/>'),
  };

  const more = {
    href: '/more', view: 'more', label: '更多', short: '更多',
    icon: svg('<circle cx="12" cy="12" r="9"/><circle cx="8" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r=".8" fill="currentColor" stroke="none"/>'),
  };

  // order matters: it is the order every renderer emits.
  //
  // ⚠️ 应用内视图（带 view、非 page）必须在 index.html 的 .app-tabs 里有一份
  // 静态 <a data-view=...> 节点。app.js 的 tab 监听器是在初始化时对现有节点
  // 直接绑定的，只靠 fallback 动态创建会拿不到监听器；而 app-navigation.js 在
  // 捕获阶段已经 preventDefault，看到 data-view 又交还给应用 —— 结果是点击
  // 完全无响应。低粉爆文第一次上线就踩了这个坑。
  const items = [
    // 爆款成品库（/content-factory）已对登录用户开放购买入口，去掉 adminOnly；
    // 其余内测项仍只对站长本人渲染。判定与解除在 app.js 的 syncAdminVisibility()。
    {group: '资源', href: '/content-factory', view: 'content-factory', label: '爆款成品库', fallback: true,
     icon: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h7"/>')},
    {group: '内测功能', href: '/video-factory', view: 'video-factory', label: 'AI 视频工厂',
     fallback: true, adminOnly: true,
     icon: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m10 8 5 4-5 4z"/>' +
               '<path d="M7 7h1M16 7h1M7 17h1M16 17h1"/>')},
    {group: '内测功能', href: '/video-remix', view: 'video-remix', label: '爆款视频复刻',
     adminOnly: true, fallback: true,
     icon: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m9 9 4 3-4 3zM16 8v8"/>')},
    {group: '选题灵感', href: '/ops-tools', view: 'ops-tools', label: '一键起号', short: '起号',
     fallback: true,
     icon: svg('<path d="M12 2c2.5 1.8 4 4.6 4 7.5 0 1.7-.7 3.3-1.8 4.5L12 21l-2.2-7C8.7 13.7 8 12.1 8 10c0-2.9 1.5-5.7 4-8z"/><circle cx="12" cy="9.8" r="1.7"/>')},
    {group: '选题灵感', href: '/hotspots', view: 'hotspots', label: '热点广场', short: '热点',
     fallback: true,
     icon: svg('<path d="M4 18.6 8.7 13l3.2 2.8 5.3-7.1 2.8 3.5"/><path d="M4 20.5h16"/>')},
    {group: '选题灵感', href: '/topic-library', view: 'topic-library', label: '选题灵感库', fallback: true,
     icon: svg('<path d="M9 18h6M10 22h4M8 15a7 7 0 1 1 8 0c-.8.6-1.2 1.2-1.2 2H9.2c0-.8-.4-1.4-1.2-2z"/>')},
    {group: '选题灵感', href: '/benchmark', view: 'benchmark', label: '爆款对标', fallback: true,
     icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 15v-3M12 15V8M16 15v-5"/>')},
    // 低粉爆文：小体量账号的高爆发文章榜，是选题的上游入口。
    {group: '选题灵感', href: '/lowfans', view: 'lowfans', label: '低粉爆文',
     fallback: true,
     icon: svg('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 ' +
               '.5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>')},
    // 低粉爆图：资源库贴图（book）候选榜，和低粉爆文共用一套页面骨架。
    {group: '选题灵感', href: '/image-board', view: 'image-board', label: '低粉爆图',
     fallback: true,
     icon: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/>' +
               '<path d="m4 17 4.5-4.5 3.5 3.5 3-3 5 5"/><path d="M17 2.5l1 2 2 .5-2 .5-1 2-1-2-2-.5 2-.5z"/>')},
    {group: '选题灵感', href: '/video-board', view: 'video-board', label: '低粉爆款视频', fallback: true,
      icon: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 9 5 3-5 3z"/>')},
    // 公众号管理统一入口：放在「创作」组一键爆文之前。工作台内视图保留左侧导航。
    {group: '创作', href: '/wechat-accounts', view: 'wechat-accounts', label: '公众号管理',
     fallback: true, icon: svg('<rect x="4" y="4" width="16" height="16" rx="3"/>' +
       '<path d="M8 9h8M8 13h5M8 17h8"/>')},
    // 2026-11-21：一键爆文提到创作组首位（在共创爆文上方），两个入口紧挨着，
    // 先自动成稿再手动共创，符合使用顺序。
    {group: '创作', href: '/autopublish', view: 'autopublish', label: '一键爆文', fallback: true,
     icon: svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>')},
    // 一站式创作空间：六步线性流程，iframe 内独立样式与真实 API，
    // 与其它工具页完全隔离。2026-11-21 已全量开放（去掉 adminOnly），
    // 后端 /studio 与 /studio-frame 的 require_admin 同步移除。
    // 去掉 short 即不再拿 data-shell-primary，手机底栏自动隐藏；
    // 桌面侧栏入口不受影响（桌面不依赖 primary 标记）。
    {group: '创作', href: '/studio', view: 'studio', label: '共创爆文',
     fallback: true,
     icon: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M12 9h5M12 13h5"/>')},
    {group: '创作', href: '/wechat-plus', view: 'wechat-plus', label: '公众号创作 Plus', short: '公众号 Plus',
     fallback: true,
     icon: svg('<path d="M4 4h16v12H9l-5 4z"/><path d="M9 10h6M12 7v6"/>')},
    // 公众号排版：纯前端独立工具，粘贴 → 选版式配色 → 复制富文本贴公众号。不接创作流程。
    // 先只对站长本人（gelen5@163.com）开放；放在「创作」组是因为侧栏默认只展开
    // 选题灵感+创作两组，「内测功能」组收着会让人以为入口没上线。
    {group: '创作', href: '/mp-format', view: 'mp-format', label: '公众号排版',
     fallback: true,
     icon: svg('<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>' +
               '<path d="m2 2 7.586 7.586"/><circle cx="11" cy="11" r="2"/>')},
    {group: '创作', href: '/remove-ai-flavor', view: 'remove-ai-flavor', label: '去 AI 味', fallback: true,
     icon: svg('<path d="M4 20h16"/><path d="M6 16 15 7l3 3-9 9z"/><path d="m14 6 4 4"/>' +
               '<path d="M18 3v3M21 5h-3"/>')},
    {group: '创作', href: '/article-cover', view: 'article-cover', label: '文章封面生成',
     fallback: true,
     icon: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h7"/>')},
    // 爆文复刻：输入公开文章链接，换角度重写，可选表达层去 AI 味。
    {group: '内测功能', href: '/viral-article', view: 'viral-article', label: '爆文复刻',
     fallback: true, adminOnly: true,
     icon: svg('<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5"/>' +
               '<path d="M8 12h8M8 16h6"/><path d="m17 16 .8 1.7 1.7.8-1.7.8L17 21l-.8-1.7-1.7-.8 1.7-.8z"/>')},
    // 数据复盘：公众号文章阅读/在看/分享与涨粉的第 1/3/7 天同龄复盘（建设中，先挂入口）。
    {group: '内测功能', href: '/mp-stats', view: 'mp-stats', label: '数据复盘',
     fallback: true, adminOnly: true,
     icon: svg('<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx="1"/>' +
               '<rect x="11" y="7" width="3" height="10" rx="1"/><rect x="16" y="13" width="3" height="4" rx="1"/>')},
    {group: '创作', href: '/xiaohongshu', view: 'xiaohongshu', label: '小红书',
     icon: svg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/>' +
               '<polyline points="2 12 12 17 22 12"/>')},
    {group: '创作', href: '/tie-tu', view: 'tie-tu', label: '贴图号',
     icon: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>' +
               '<rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>')},
    {group: '创作', href: '/viral-remix', view: 'viral-remix', label: '爆款贴图复刻', short: '爆图复刻',
     icon: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m7.5 15.5 3.1-3.2 2.3 2.2 3.6-4.2 2 2.6"/>' +
               '<circle cx="8.5" cy="8.5" r="1.2"/><path d="M16 3v4M14 5h4"/>')},
    // 文章配图：应用内视图（SPA section #article-visual），点击不跳页。
    // index.html 的 .app-tabs 里有静态 <a data-view> 节点，app.js 才能绑上监听器。
    {group: '创作', href: '/article-visual', view: 'article-visual', label: '爆文转贴图',
     fallback: true,
     icon: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.6"/>' +
               '<path d="m4 17 5-5 4 4 3-3 4 4"/>')},
    {group: '创作', href: '/one-click-image', view: 'one-click-image', label: '一键生图',
     fallback: true,
     icon: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.4"/>' +
               '<path d="m4 17 5-5 3.5 3.5 3-3 5 5"/>')},
    {group: '工具', href: '/sticker-extract', view: 'sticker-extract', label: '贴图号内容提取', fallback: true,
     icon: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/>')},
    // 小红书内容提取：应用内视图，静态页面里没有节点，标记 fallback 让渲染器建出来。
    {group: '工具', href: '/xhs-extract', view: 'xhs-extract', label: '小红书内容提取',
     fallback: true,
     icon: svg('<rect x="2.5" y="3.5" width="12" height="17" rx="2.5"/><path d="M19 8.5v9a2.5 2.5 0 0 1-2.5 2.5H8"/>' +
               '<path d="M7 8h4.5M7 12h3"/>')},
    // 抖音内容提取：同上，应用内视图，靠 fallback 让渲染器建出节点。
    {group: '工具', href: '/douyin-extract', view: 'douyin-extract', label: '抖音内容提取',
     fallback: true,
     icon: svg('<path d="M15.5 3v9.2a3.6 3.6 0 1 1-3.1-3.57"/><path d="M15.5 5.4a5 5 0 0 0 4.3 4.2"/>' +
               '<rect x="2.5" y="2.5" width="19" height="19" rx="5.5" opacity=".35"/>')},
    // 早安祝福入口在页面上暂时隐藏，但清单保留（渲染器找不到节点会跳过）。
    {group: '内容创作', href: '/morning-generator', view: 'morning', label: '早安祝福',
     hidden: true,
     icon: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/>' +
               '<path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>' +
               '<path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/>' +
               '<path d="m19.07 4.93-1.41 1.41"/>')},
    // 账号诊断入口暂时隐藏：上游数据源（Redfox）额度用尽，任何查询都会失败，
    // 先不让人点进去。路由与 #diagnose 章节都保留，恢复时删掉 hidden: true，
    // 再把 index.html / bookshelf.html 里注释掉
    // 的导航节点放开即可。
    {group: '分析', href: '/diagnose', view: 'diagnose', label: '账号诊断',
     hidden: true,
     icon: svg('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>')},
    // 发布前复核入口按用户要求隐藏：侧栏和「更多」菜单不再出现，但路由与
    // #hit-detector 章节保留，直链照常打开。恢复时删掉 hidden 并放开各页面
    // 里被注释掉的静态锚点。
    {group: '工具', href: '/hit-detector', view: 'hit-detector', label: '发布前复核',
     hidden: true,
     icon: svg('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 ' +
               '1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>' +
               '<polyline points="9 12 11 14 15 10"/>')},
    {group: '资源', href: '/market', view: 'market', label: 'AI 超市',
     icon: svg('<path d="M3 7h18l-1.4 12.1a2 2 0 0 1-2 1.9H6.4a2 2 0 0 1-2-1.9z"/>' +
               '<path d="M8 7V5.5a4 4 0 0 1 8 0V7"/>')},
    // 技能库入口按用户要求隐藏：侧栏和「更多」菜单不再出现，但路由与
    // #skills 章节保留，直链照常打开。恢复时删掉 hidden 并放开 index.html
    // 里被注释掉的静态锚点。
    {group: '资源', href: '/skills', view: 'skills', label: '技能库', fallback: true,
     hidden: true,
     icon: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>' +
               '<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' +
               '<path d="M9 7h7M9 11h5"/>')},
    // 独立页面（服务端渲染），不是应用内视图：不能带 view，
    // 否则 app-navigation.js 会拦下点击、SPA 把内容区清空 → 白屏。
    {group: '资源', href: '/bookshelf', view: 'bookshelf', label: 'AI 书架', fallback: true,
     icon: svg('<path d="M4 4h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v15h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4z"/>' +
               '<path d="M12 5v15"/>')},
    // 创作记录：弹窗入口，不是应用内视图。href 带 hash 让 app-navigation 跳过
    // 路由拦截，由 creation-records.js 的点击委托直接弹窗（否则 setActiveView
    // 会切到不存在的视图 → 白屏）。桌面侧栏与「更多」菜单都能看到。
    {group: '账户', href: '#creation-records', label: '创作记录', fallback: true,
     icon: svg('<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18.5" cy="18" r="2.3"/>')},
    {group: '账户', href: '/pricing', label: '积分套餐', page: true,
     fallback: true,
     icon: svg('<rect x="2" y="6" width="20" height="13" rx="2.5"/><path d="M2 10h20"/><path d="M6 15h4"/>')},
    // 邀请好友领积分：服务端独立页面（page），不是应用内视图，不能带 view。
    // 不加 fallback：不在侧栏动态生成新入口，只在「我的」页现有链接与「更多」菜单复用。
    {group: '账户', href: '/invite', label: '邀请好友', page: true},
  ];

  // 账户类入口（积分套餐）留在「更多」与右上角菜单里，不再占用侧栏。
  // 「内容创作」「分析」虽然当前条目都隐藏（早安祝福 / 账号诊断），分组名要留在
  // 这里：一旦某天放开 hidden，notionPlan 才能正确归组（审计发现这两组漏登记）。
  const groups = ['选题灵感', '内容创作', '创作', '工具', '分析', '社区', '资源', '账户', '内测功能'];
  const all = [home, ...items];
  const normalize = (path) => (path || '/').replace(/\/+$/, '') || '/';
  /* 隐藏项不进任何渲染器的菜单，但路由照样能解析（可直接访问 URL、可被
     程序跳转）。早安祝福是历史遗留例外：它只在侧栏里保留条目。 */
  const inMenu = (item) => !item.hidden || item.href === '/morning-generator';

  return {
    home,
    more,
    items,
    groups,
    /* shell.js: [href, label, short?] in sidebar order (hidden entries dropped). */
    shellRoutes: all
      .filter(inMenu)
      .map((item) => (item.short ? [item.href, item.label, item.short] : [item.href, item.label])),
    /* notion-workspace.js: [[groupLabel, [href...]], ...] */
    notionPlan: groups
      .map((group) => [group, items
        .filter((i) => i.group === group && inMenu(i)).map((i) => i.href)])
      // 整组都被隐藏时（例如观察期的心愿广场），不要留下一个空分组标题。
      .filter(([, hrefs]) => hrefs.length > 0),
    /* notion-workspace.js: nodes to create when the page lacks them. */
    extras: items.filter((item) => item.fallback && inMenu(item)),
    /* 只有应用内视图才返回；独立页面返回 undefined，交给浏览器正常跳转。 */
    viewFor: (path) => {
      if (normalize(path) === '/more') return 'more';
      const match = all.find((item) => item.href === normalize(path));
      return (match && !match.page && match.view) || undefined;
    },
    itemFor: (href) => all.find((item) => item.href === href),
  };
})();

