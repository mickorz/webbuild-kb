/* 低粉爆文榜：只读本地快照，赛道按 wx_type 本地分组。
   上游不支持按赛道过滤，所以「其他」是一个正常赛道（占近四成），不做二次打标。 */
(() => {
  // V4.3：去创作弹窗二选一（一键爆文/共创爆文），带选题参数进对应页面
  function askCreationTarget(queryString) {
    try {
      const mask = document.createElement('div');
      mask.className = 'cc-mask';
      mask.style.cssText = 'position:fixed;inset:0;background:rgba(20,50,34,.5);backdrop-filter:blur(3px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px';
      const dialog = document.createElement('div');
      dialog.className = 'cc-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.style.cssText = 'width:min(420px,100%);background:#fff;border-radius:20px;box-shadow:0 24px 70px rgba(15,50,30,.25);overflow:hidden;font-family:inherit';
      dialog.innerHTML =
        '<div style="padding:22px 24px 6px"><h2 style="margin:0;font-size:19px;color:#16382d">用哪种方式创作？</h2>' +
        '<p style="margin:6px 0 0;font-size:12px;color:#73887d">选题已带入，选一个入口继续，不会在这里开始生成或扣费。</p></div>' +
        '<div style="padding:14px 18px 20px;display:grid;gap:10px">' +
        '<button type="button" data-cc="autopublish" style="text-align:left;border:1.5px solid #dbece0;background:#f6fbf7;border-radius:13px;padding:14px 16px;cursor:pointer">' +
        '<b style="display:block;font-size:14px;color:#225b44">⚡ 一键爆文</b><small style="color:#6f8b79;font-size:12px">只选题，后台自动生成并存入公众号草稿箱</small></button>' +
        '<button type="button" data-cc="studio" style="text-align:left;border:1.5px solid #dbece0;background:#fff;border-radius:13px;padding:14px 16px;cursor:pointer">' +
        '<b style="display:block;font-size:14px;color:#225b44">✎ 共创爆文</b><small style="color:#6f8b79;font-size:12px">逐步确认标题、大纲、正文，自己掌控每一步</small></button>' +
        '<button type="button" data-cc="cancel" style="border:0;background:transparent;color:#8aa094;font-size:12px;padding:8px;cursor:pointer">取消</button>' +
        '</div>';
      mask.appendChild(dialog);
      const close = () => { try { document.removeEventListener('keydown', onKey); } catch (_) {} mask.remove(); };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
      dialog.querySelectorAll('[data-cc]').forEach((b) => b.onclick = () => {
        const kind = b.dataset.cc; close();
        if (kind === 'cancel') return;
        const target = (kind === 'autopublish' ? '/autopublish?' : '/studio?') + (queryString || '');
        try { if (window.top && window.top !== window) window.top.location.href = target; else location.href = target; }
        catch (_) { location.href = target; }
      });
      document.body.appendChild(mask);
      dialog.querySelector('[data-cc="autopublish"]').focus();
    } catch (_) {
      // 兜底：弹窗失败就直接回共创（深度共创是默认安全路径）
      try { if (window.top && window.top !== window) window.top.location.href = '/studio?' + (queryString || ''); else location.href = '/studio?' + (queryString || ''); } catch (__) {}
    }
  }

  const root = document.querySelector('#lowfans');
  if (!root) return;

  const state = {
    wx_type: '',
    q: '',
    sort: 'burst',
    date: '',
    page: 1,
    pageSize: 50,
    items: [],
    total: 0,
    pages: 1,
    categories: [],
    dates: [],
    stats: {},
    statDate: '',
    degraded: false,
    loading: false,
    loaded: false,
    readMin: 0,
    baseMax: 0,
    boostMin: 0,
    days: 0,
  };

  const el = {
    stamp: root.querySelector('#lf-stamp'),
    stats: root.querySelector('#lf-stats'),
    tracks: root.querySelector('#lf-tracks'),
    list: root.querySelector('#lf-list'),
    search: root.querySelector('#lf-search'),
    sort: root.querySelector('#lf-sort'),
    date: root.querySelector('#lf-date'),
    exportBtn: root.querySelector('#lf-export'),
    note: root.querySelector('#lf-note'),
    tail: root.querySelector('#lf-bar-tail'),
    more: root.querySelector('#lf-more'),
    shade: root.querySelector('#lf-shade'),
    drawer: root.querySelector('#lf-drawer'),
    days: root.querySelector('#lf-days'),
    read: root.querySelector('#lf-read'),
    base: root.querySelector('#lf-base'),
    boost: root.querySelector('#lf-boost'),
    extraBtn: root.querySelector('#lf-extra-btn'),
    extra: root.querySelector('#lf-extra'),
    reset: root.querySelector('#lf-reset'),
  };
  let detailSeq = 0;
  let guardUntil = 0; // 详情/返回保护期，期间禁止列表被重置回第一页

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  /* 微信把 10 万以上的阅读统一返回成 100001，这里还原成「10万+」。 */
  const fmtNum = (value) => {
    const n = Number(value) || 0;
    if (n <= 0) return '—';
    if (n >= 100000) return '10万+';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return n.toLocaleString('en-US');
  };

  const fmtBoost = (value) => {
    const n = Number(value) || 0;
    if (n >= 100) return n.toFixed(0);
    if (n >= 10) return n.toFixed(1);
    return n.toFixed(2);
  };

  const fmtTime = (value) => {
    const text = String(value || '');
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    return match ? `${match[2]}-${match[3]} ${match[4]}:${match[5]}` : '';
  };

  function setStatus(text, warn) {
    if (!el.stamp) return;
    el.stamp.innerHTML = `<span class="${warn ? 'is-warn' : ''}">${esc(text)}</span>`;
  }

  /* 概览条：只反映当天全量，不受赛道/搜索筛选影响 */
  function renderStats() {
    if (!el.stats) return;
    if (state.preview) { el.stats.hidden = true; return; }
    const stats = state.stats || {};
    const rows = Number(stats.rows) || Number(state.total) || 0;
    const tracks = Number(stats.tracks) || (state.categories || []).length;
    if (!rows) { el.stats.hidden = true; return; }
    el.stats.hidden = false;
    el.stats.innerHTML = [
      `<article class="lf-stat"><k>入榜文章</k><v>${rows.toLocaleString('en-US')}<small>篇</small></v><s>7 天窗口 · 全赛道</s></article>`,
      `<article class="lf-stat"><k>覆盖赛道</k><v>${tracks}<small>个</small></v><s>含「其他」未分类</s></article>`,
      `<article class="lf-stat"><k>最高爆发</k><v>${fmtBoost(stats.max_boost)}<small>×</small></v><s>本篇阅读 ÷ 账号基线</s></article>`,
    ].join('');
  }

  function renderTracks() {
    if (!el.tracks) return;
    const total = state.categories.reduce((sum, item) => sum + item.count, 0);
    const chips = [{ name: '', label: '全部', count: total }]
      .concat(state.categories.map((item) => ({ name: item.name, label: item.label || item.name, count: item.count })));
    el.tracks.innerHTML = chips.map((chip) => {
      const active = (state.wx_type || '') === (chip.name || '');
      const empty = !chip.count && chip.name;
      return `<button type="button" class="lf-track${empty ? ' is-empty' : ''}" data-track="${esc(chip.name)}"
        aria-pressed="${active}" title="${esc(chip.label)} · ${chip.count} 篇">${esc(chip.label)}<n>${chip.count}</n></button>`;
    }).join('');
  }

  function renderList() {
    if (!el.list) return;
    if (state.preview) {
      const rows = state.items.map((item) => `<li class="lf-row">
        <span class="lf-rank${item.rank_no <= 3 ? ` is-top${item.rank_no > 1 ? item.rank_no : ''}` : ''}">${item.rank_no}</span>
        <span class="lf-title">${esc(item.title_preview || '无标题')}</span>
        <div class="lf-meta"><span class="lf-name">${esc(item.wx_name || '未知账号')}</span>
          <span class="lf-type">${esc(item.wx_type_label || item.wx_type || '其他')}</span>${item.is_new ? '<span class="lf-type">本期新入榜</span>' : ''}<span>${esc(item.publish_date || '')}</span></div>
        <div class="lf-metrics"><span>阅读 <b>${fmtNum(item.read_num)}</b></span></div>
        <div class="lf-side"><div class="lf-side-top"><span class="lf-boost">${Number(item.boost_ratio) > 0 ? `${fmtBoost(item.boost_ratio)}<small>× 爆发</small>` : '倍率暂无'}</span></div></div>
      </li>`).join('');
      el.list.innerHTML = `<div class="vi-preview"><ul class="lf-list">${rows}</ul>
        <div class="vi-lock"><strong>开启 5 小时免费试用，查看完整榜单</strong>
        <p>解锁原文、搜索、排序和赛道筛选。试用由你主动开启，未开启不计时、不扣费；导出另按积分计费。</p>
        <button type="button" class="vi-primary" data-viral-insights-open>查看试用权益</button></div></div>`;
      if (el.more) el.more.hidden = true;
      return;
    }
    if (!state.items.length) {
      // 搜索无结果 / 赛道内无结果 / 当天没更新，是三件不同的事，混用文案
      // 会让用户以为榜单没同步。
      const searching = Boolean(state.q);
      const inTrack = Boolean(state.wx_type);
      const narrow = searching && inTrack;
      el.list.innerHTML = `<div class="lf-empty">
        <strong>${narrow
          ? `「${esc(state.wx_type)}」赛道里没有匹配「${esc(state.q)}」的文章`
          : (searching
            ? `没有找到包含「${esc(state.q)}」的文章`
            : (inTrack ? `「${esc(state.wx_type)}」今天没有入榜文章` : '这批榜单还没有数据'))}</strong>
        <p>${narrow
          ? '换个关键词，或者清空赛道看全部结果。'
          : (searching
            ? '换个关键词试试，或者清空搜索看完整榜单。'
            : (inTrack
              ? '低粉爆文门槛是阅读 ≥ 1 万、账号基线 ≤ 5000、提升 ≥ 5 倍，长尾赛道每天可能只有个位数。换一个赛道，或直接搜索关键词。'
              : '榜单每天 11:00 更新。如果暂时没有数据，请稍后再来看看。'))}</p>
        ${narrow ? '<button type="button" class="lf-retry" data-clear-track>清空赛道</button>' : ''}
        ${searching && !inTrack ? '<button type="button" class="lf-retry" data-clear-search>清空搜索</button>' : ''}
      </div>`;
      if (el.more) el.more.hidden = true;
      return;
    }
    el.list.innerHTML = '<ul class="lf-list lf-table">' + state.items.map((item) => {
      const hot = Number(item.boost_ratio) >= 100;
      const type = item.wx_type || '其他';
      const rankCls = item.rank_no <= 3
        ? ` is-top${item.rank_no > 1 ? item.rank_no : ''}` : '';
      const typeCls = type === '其他' ? ' is-other' : '';
      return `<li class="lf-row">
        <span class="lf-rank${rankCls}">${String(item.rank_no).padStart(2, '0')}</span>
        <div class="lf-title-cell">
          <button class="lf-title" type="button" data-detail="${esc(item.art_id)}" title="${esc(item.title)}">${esc(item.title)}</button>
          <div class="lf-meta">
            <span class="lf-name">${esc(item.wx_name)}</span>
            <span class="lf-type${typeCls}">${esc(type)}</span>
            ${item.is_new ? '<span class="lf-type">新入榜</span>' : ''}
            <span class="lf-when">${esc(fmtTime(item.pub_time))}</span>
          </div>
        </div>
        <div class="lf-cell lf-cell-read"><b>${fmtNum(item.read_num)}</b><small>阅读量</small></div>
        <div class="lf-cell lf-cell-boost"><b class="${hot ? 'is-hot' : ''}">${fmtBoost(item.boost_ratio)}<i>×</i></b><small>爆发倍率</small></div>
        <div class="lf-cell lf-cell-base"><b>${fmtNum(item.account_read_base)}</b><small>历史阅读基线</small></div>
        <div class="lf-actions">
          <button class="lf-act" type="button" data-detail="${esc(item.art_id)}">查看分析</button>
          <button class="lf-act is-primary" type="button" data-write="${esc(item.title)}" data-type="${esc(type)}" data-url="${esc(item.art_url || '')}">去创作 ↗</button>
        </div>
      </li>`;
    }).join('') + '</ul>';
    if (el.more) {
      el.more.hidden = state.page >= state.pages;
      el.more.textContent = `加载更多（还有 ${state.total - state.items.length} 篇）`;
    }
  }

  function renderDates() {
    if (!el.date) return;
    if (!state.dates.length) { el.date.hidden = true; return; }
    el.date.hidden = state.dates.length <= 1;
    el.date.innerHTML = state.dates.map((date) =>
      `<option value="${esc(date)}"${date === state.statDate ? ' selected' : ''}>${esc(date)}</option>`
    ).join('');
  }

  function renderNote() {
    if (!el.note) return;
    el.note.hidden = false;
    el.note.className = 'lf-note';
    el.note.innerHTML = '榜单口径：阅读 ≥ 1 万、账号常态阅读基线 ≤ 5000、阅读提升 ≥ 5 倍。'
      + '<b>爆发倍率 = 本篇阅读 ÷ 账号基线</b>（是倍数，不是百分比）；基线取中位数与均值 35% 的较大者，窗口 90 天。';
  }

  function renderTail() {
    if (!el.tail) return;
    if (!state.total) { el.tail.textContent = ''; return; }
    const from = (state.page - 1) * state.pageSize + 1;
    const to = Math.min(state.total, from + state.items.length - 1);
    el.tail.textContent = `${from}–${to} / 共 ${state.total} 篇`;
  }

  /* 详情抽屉：复用后端 /api/lowfans/{art_id}，不新建数据系统。 */
  function closeDetail(byUser = true) {
    if (el.drawer) { el.drawer.hidden = true; el.drawer.innerHTML = ''; }
    if (el.shade) el.shade.hidden = true;
    document.body.style.overflow = '';
    if (byUser) guardUntil = 0; // 用户主动关抽屉后恢复正常刷新
  }

  async function openDetail(artId) {
    if (!el.drawer || !artId) return;
    saveListState(); // 点开抽屉常紧接「查看原文」跳出，先落盘当前进度
    guardUntil = Date.now() + 30 * 60 * 1000; // 抽屉打开期间及返回后 30 分钟保护
    const local = state.items.find(item => item.art_id === artId) || {};
    const seq = ++detailSeq;
    el.drawer.innerHTML = '<div class="lf-drawer-head"><span class="lf-drawer-badge">爆款情报 · 详情</span><button type="button" class="lf-drawer-close" data-detail-close aria-label="关闭">×</button></div><div class="lf-drawer-body"><p class="lf-drawer-loading">正在读取详情…</p></div>';
    if (el.shade) el.shade.hidden = false;
    el.drawer.hidden = false;
    document.body.style.overflow = 'hidden';
    try {
      const response = await fetch('/api/lowfans/' + encodeURIComponent(artId), { credentials: 'same-origin' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const d = await response.json();
      if (seq !== detailSeq) return;
      const title = d.title || local.title || '文章详情';
      const type = d.wx_type_label || d.wx_type_smart || d.wx_type || local.wx_type || '其他';
      const siblings = Array.isArray(d.account_siblings) ? d.account_siblings : [];
      el.drawer.innerHTML = `<div class="lf-drawer-head"><span class="lf-drawer-badge">爆款情报 · 详情</span><button type="button" class="lf-drawer-close" data-detail-close aria-label="关闭">×</button></div>
        <div class="lf-drawer-body">
          <h2>${esc(title)}</h2>
          <p class="lf-detail-sub">${esc(type)} · ${esc(d.wx_name || local.wx_name || '')} · ${esc(fmtTime(d.pub_time || local.pub_time || ''))}</p>
          <div class="lf-detail-metrics">
            <section><small>阅读量</small><b>${fmtNum(d.read_num ?? local.read_num)}</b></section>
            <section><small>爆发倍率</small><b>${fmtBoost(d.boost_ratio ?? local.boost_ratio)}×</b></section>
            <section><small>历史阅读基线</small><b>${fmtNum(d.account_read_base ?? local.account_read_base)}</b></section>
            <section><small>爆文分</small><b>${fmtBoost(d.burst_score ?? local.burst_score)}</b></section>
          </div>
          <p class="lf-detail-note">爆发倍率 = 本篇阅读 ÷ 账号历史阅读基线，不是阅读粉丝比。真实粉丝数不可用时，不做粉丝维度判断。</p>
          ${siblings.length ? `<div class="lf-detail-siblings"><h3>同账号其他入榜</h3>${siblings.map(s =>
            `<button type="button" class="lf-sibling" data-detail="${esc(s.art_id)}">${esc((s.title || '').slice(0, 40))} <n>${fmtNum(s.read_num)}</n></button>`).join('')}</div>` : ''}
          <div class="lf-detail-actions">
            ${(d.art_url || local.art_url) ? `<a class="lf-act lf-act-source" href="${esc(d.art_url || local.art_url)}" target="_blank" rel="noopener noreferrer">查看原文 ↗</a>` : ''}
            <button class="lf-act" type="button" data-detail-close>返回榜单</button>
            <button class="lf-act is-primary" type="button" data-write="${esc(title)}" data-type="${esc(type)}" data-url="${esc(d.art_url || local.art_url || '')}">以此选题去创作 ↗</button>
          </div>
        </div>`;
    } catch (error) {
      if (seq !== detailSeq) return;
      const body = el.drawer.querySelector('.lf-drawer-body');
      if (body) body.innerHTML = `<p class="lf-drawer-loading">详情读取失败：${esc(error.message)}</p><button type="button" class="lf-act" data-detail-close>关闭</button>`;
    }
  }

  /* 会话内记住翻页进度和滚动位置：点「查看原文」在微信里常新开 WebView，
     返回时原页面会被回收重载。URL 只存筛选不存页码，重载后会退回第一条。
     这里把已加载的条目一起缓存，返回时直接还原，不用重跑 N 次加载。 */
  const STATE_KEY = 'lowfans.list.v1';
  const stateSig = () => JSON.stringify([
    state.wx_type, state.q, state.sort, state.date,
    state.days, state.readMin, state.baseMax, state.boostMin,
  ]);
  function saveListState() {
    if (state.preview || !state.items.length) return;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        sig: stateSig(), items: state.items, page: state.page,
        total: state.total, pages: state.pages, statDate: state.statDate,
        categories: state.categories, dates: state.dates, stats: state.stats,
        degraded: state.degraded, scrollY: window.scrollY, ts: Date.now(),
      }));
    } catch { /* 存储被禁用或超配额时静默降级，不影响榜单本身 */ }
  }
  function restoreListState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      // 10 分钟内、同筛选、有条目才还原，避免榜单换日后展示旧数据
      if (!saved || saved.sig !== stateSig() || !Array.isArray(saved.items)
          || !saved.items.length || Date.now() - saved.ts > 10 * 60 * 1000) return false;
      state.items = saved.items;
      state.page = saved.page || 1;
      state.total = saved.total || saved.items.length;
      state.pages = saved.pages || 1;
      state.statDate = saved.statDate || '';
      state.categories = saved.categories || [];
      state.dates = saved.dates || [];
      state.stats = saved.stats || {};
      state.degraded = !!saved.degraded;
      state.preview = false;
      state.loaded = true;
      renderStats(); renderTracks(); renderDates(); renderList(); renderNote(); renderTail();
      setStatus(state.statDate ? `榜单日期 ${state.statDate}` : '暂无数据', state.degraded);
      const y = Number(saved.scrollY) || 0;
      // app.js 切视图时会 scrollTo(0)，必须等它跑完再还原滚动。
      requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' }));
      return true;
    } catch { return false; }
  }

  function syncUrl() {
    const params = new URLSearchParams();    if (state.wx_type) params.set('track', state.wx_type);
    if (state.q) params.set('q', state.q);
    if (state.sort !== 'burst') params.set('sort', state.sort);
    if (state.date) params.set('date', state.date);
    if (state.days) params.set('days', String(state.days));
    if (state.readMin) params.set('read', String(state.readMin));
    if (state.baseMax) params.set('base', String(state.baseMax));
    if (state.boostMin) params.set('boost', String(state.boostMin));
    const query = params.toString();
    // 保留 history.state：app.js 在里面存了 {view}，用来判断下一次切视图
    // 该 push 还是 replace。这里传 null 会把它冲掉，导致返回键再次失效。
    history.replaceState(history.state, '', '/lowfans' + (query ? '?' + query : ''));
  }

  function readUrl() {
    const params = new URLSearchParams(location.search);
    state.wx_type = params.get('track') || '';
    state.q = params.get('q') || '';
    state.sort = params.get('sort') || 'burst';
    state.date = params.get('date') || '';
    state.days = Number(params.get('days')) || 0;
    state.readMin = Number(params.get('read')) || 0;
    state.baseMax = Number(params.get('base')) || 0;
    state.boostMin = Number(params.get('boost')) || 0;
    if (el.search) el.search.value = state.q;
    if (el.sort) el.sort.value = state.sort;
    if (el.days) el.days.value = String(state.days);
    if (el.read) el.read.value = String(state.readMin);
    if (el.base) el.base.value = String(state.baseMax);
    if (el.boost) el.boost.value = String(state.boostMin);
  }

  async function load({ append = false, force = false } = {}) {
    // 详情抽屉打开或刚从原文返回的短时间内，拒绝任何「重置到第 1 页」的加载。
    // 微信里点原文返回会触发 visibilitychange/popstate，checkLatest 若发现
    // 榜单日期变化就 load()，把用户翻了很久的列表打回第一条。
    const detailOpen = el.drawer && !el.drawer.hidden;
    if (!force && !append && (detailOpen || Date.now() < guardUntil)) return;
    if (state.loading) { state.reloadPending = true; return; }
    state.loading = true;
    if (!append) {
      state.page = 1;
      if (el.list) el.list.innerHTML = '<div class="lf-loading">正在读取榜单…</div>';
    }
    const params = new URLSearchParams({
      sort: state.sort, page: String(state.page), page_size: String(state.pageSize),
    });
    if (state.wx_type) params.set('wx_type', state.wx_type);
    if (state.q) params.set('q', state.q);
    if (state.date) params.set('date', state.date);
    if (state.days) params.set('days', String(state.days));
    if (state.readMin) params.set('read_min', String(state.readMin));
    if (state.baseMax) params.set('base_max', String(state.baseMax));
    if (state.boostMin) params.set('boost_min', String(state.boostMin));
    try {
      const response = await fetch('/api/lowfans?' + params.toString(), { credentials: 'same-origin' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      state.items = append ? state.items.concat(data.items || []) : (data.items || []);
      state.total = data.total || 0;
      state.pages = data.pages || 1;
      state.categories = data.categories || [];
      state.dates = data.dates || [];
      state.stats = data.stats || {};
      state.statDate = data.stat_date || '';
      state.degraded = !!data.degraded;
      state.preview = !!data.preview;
      [el.search, el.sort, el.date, el.days, el.read, el.base, el.boost].forEach(node => { if (node) node.disabled = false; });
      renderStats();
      renderTracks();
      if (state.preview) window.ViralInsightsMembership?.promptPreview();
      renderDates();
      renderList();
      renderNote();
      renderTail();
      saveListState();
      setStatus(state.statDate ? `榜单日期 ${state.statDate}` : '暂无数据', state.degraded);
    } catch (error) {
      if (append) {
        // 追加失败绝不能动已渲染的列表：用户可能已经翻了十几页，
        // 清空等于把他刚看完的内容全删掉。这里只回退页码，并在按钮处提示。
        state.page = Math.max(1, state.page - 1);
        if (el.more) { el.more.hidden = false; el.more.textContent = '加载失败，点击重试'; }
        setStatus('加载更多失败，已保留已加载内容', true);
      } else {
        if (el.list) {
          el.list.innerHTML = `<div class="lf-empty"><strong>榜单读取失败</strong><p>${esc(error.message)}，请稍后重试。</p><button type="button" class="lf-retry" data-retry>重新加载</button></div>`;
        }
        setStatus('读取失败', true);
      }
    } finally {
      state.loading = false;
      state.loaded = true;
      if (state.reloadPending) { state.reloadPending = false; load(); }
    }
  }

  /* ---------------------------------------------------------------- 事件 */
  let searchTimer = 0;
  [el.search, el.sort, el.date, el.days, el.read, el.base, el.boost].forEach(node => node?.addEventListener('pointerdown', event => { if (state.preview) { event.preventDefault(); window.ViralInsightsMembership?.open('filter'); } }));
  [el.search, el.sort, el.date, el.days, el.read, el.base, el.boost].forEach(node => node?.addEventListener('keydown', event => { if (state.preview && !['Tab', 'Escape', 'Shift'].includes(event.key)) { event.preventDefault(); window.ViralInsightsMembership?.open('filter'); } }));
  el.search?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const next = el.search.value.trim();
      // 不再静默清空赛道：那是用户自己选的筛选条件，悄悄改掉会让结果范围
      // 和预期不符，而且清空搜索也不会还原。改成保留赛道，搜不到时在空态里
      // 给一个「清空赛道」的明确出路。
      state.q = next;
      state.page = 1;
      syncUrl();
      load({ force: true });
    }, 320);
  });

  el.sort?.addEventListener('change', () => {
    state.sort = el.sort.value;
    state.page = 1;
    syncUrl();
    load({ force: true });
  });

  el.date?.addEventListener('change', () => {
    state.date = el.date.value;
    state.page = 1;
    syncUrl();
    load({ force: true });
  });

  // 扩展筛选全部走服务端全榜过滤，重置会清空所有条件。
  const filterBindings = [
    [el.days, 'days'], [el.read, 'readMin'], [el.base, 'baseMax'], [el.boost, 'boostMin'],
  ];
  filterBindings.forEach(([node, key]) => node?.addEventListener('change', () => {
    state[key] = Number(node.value) || 0;
    state.page = 1;
    syncUrl();
    load({ force: true });
  }));
  el.extraBtn?.addEventListener('click', () => {
    const expanded = el.extra.hidden;
    el.extra.hidden = !expanded;
    el.extraBtn.setAttribute('aria-expanded', String(expanded));
    el.extraBtn.textContent = expanded ? '收起筛选 ⌃' : '扩展筛选 ⌄';
  });
  el.reset?.addEventListener('click', () => {
    state.wx_type = ''; state.q = ''; state.sort = 'burst'; state.date = '';
    state.days = 0; state.readMin = 0; state.baseMax = 0; state.boostMin = 0;
    state.page = 1;
    if (el.search) el.search.value = '';
    if (el.sort) el.sort.value = 'burst';
    if (el.date) el.date.value = '';
    filterBindings.forEach(([node, key]) => { if (node) node.value = String(state[key]); });
    renderTracks();
    syncUrl();
    load({ force: true });
  });

  el.tracks?.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-track]');
    if (!chip) return;
    if (state.preview) { window.ViralInsightsMembership?.open('filter'); return; }
    const next = chip.dataset.track || '';
    state.wx_type = state.wx_type === next ? '' : next;
    state.page = 1;
    syncUrl();
    load({ force: true });
  });

  el.list?.addEventListener('click', (event) => {
    const detail = event.target.closest('[data-detail]');
    if (detail) { openDetail(detail.dataset.detail); return; }
    const button = event.target.closest('[data-write]');
    if (!button) return;
    // 去创作 → 一站式创作空间 /studio：带选题标题 + 来源链接 + 文章类型。
    // studio 读深链后自动建作品、填选题、进写作步，来源信息不丢。
    const topic = button.dataset.write || '';
    const type = button.dataset.type || '';
    const source = button.dataset.url || '';
    const query = new URLSearchParams({ topic });
    if (source) { query.set('url', source); query.set('context', '来源：低粉爆文榜\n原文链接：' + source); query.set('source', '低粉爆文榜'); }
    if (type) query.set('type', type);
    askCreationTarget(query.toString());
  });

  // 详情抽屉里的按钮委托：切换同账号文章、关闭、从抽屉去创作。
  [el.drawer, el.shade].forEach(node => node?.addEventListener('click', event => {
    if (event.target === el.shade || event.target.closest('[data-detail-close]')) { closeDetail(); return; }
    const detail = event.target.closest('[data-detail]');
    if (detail) { openDetail(detail.dataset.detail); return; }
    const write = event.target.closest('[data-write]');
    if (write) {
      const query = new URLSearchParams({ topic: write.dataset.write || '' });
      if (write.dataset.url) {
        query.set('url', write.dataset.url);
        query.set('context', '来源：低粉爆文榜\n原文链接：' + write.dataset.url);
        query.set('source', '低粉爆文榜');
      }
      if (write.dataset.type) query.set('type', write.dataset.type);
      askCreationTarget(query.toString());
    }
  }));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && el.drawer && !el.drawer.hidden) closeDetail();
  });

  // 失败态与空态里的按钮用事件委托，避免每次重渲染都要重新绑定。
  el.list?.addEventListener('click', event => {
    if (event.target.closest('[data-retry]')) { load({ force: true }); return; }
    if (event.target.closest('[data-clear-track]')) {
      state.wx_type = '';
      state.page = 1;
      renderTracks();
      syncUrl();
      load({ force: true });
      return;
    }
    if (event.target.closest('[data-clear-search]') && el.search) {
      el.search.value = '';
      state.q = '';
      state.page = 1;
      syncUrl();
      load({ force: true });
    }
  });

  el.more?.addEventListener('click', () => {
    // 加载中再点时直接忽略：原来没有守卫，连点两下会跳过一整页。
    if (state.loading) return;
    state.page += 1;
    if (el.more) { el.more.disabled = true; el.more.textContent = '加载中…'; }
    load({ append: true }).finally(() => { if (el.more) el.more.disabled = false; });
  });

  el.exportBtn?.addEventListener('click', async () => {
    el.exportBtn.disabled = true;
    const original = el.exportBtn.textContent;
    el.exportBtn.textContent = '导出中…';
    try {
      const response = await fetch('/api/lowfans/export', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wx_type: state.wx_type, q: state.q, sort: state.sort, date: state.date,
          read_min: state.readMin, base_max: state.baseMax,
          boost_min: state.boostMin, days: state.days,
        }),
      });
      if (response.status === 401) { if (typeof showAuth === 'function') showAuth(true); else location.href = '/?register=1'; return; }
      if (response.status === 403) {
        let payload = null;
        try { payload = await response.clone().json(); } catch { /* 非 JSON */ }
        if (payload?.detail?.code === 'INSIGHTS_MEMBERSHIP_REQUIRED') {
          window.ViralInsightsMembership?.open();
          return;
        }
      }
      if (response.status === 402) {
        // 和全站一致：能弹套餐窗就弹套餐窗（带支付入口），拿不到再退回原生提示。
        let detail = '积分不足：导出低粉爆文 CSV 需要 20 积分。';
        try {
          const payload = await response.clone().json();
          if (typeof payload?.detail === 'string' && payload.detail.trim()) detail = payload.detail;
        } catch { /* 非 JSON 响应就用默认文案 */ }
        if (window.PointsNotice?.open) { window.PointsNotice.open(detail); return; }
        alert(detail);
        return;
      }
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lowfans-${state.statDate || 'export'}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (error) {
      alert('导出失败：' + error.message);
    } finally {
      el.exportBtn.disabled = false;
      el.exportBtn.textContent = original;
    }
  });

  let scrollSaveTimer = 0;
  window.addEventListener('scroll', () => {
    if (root.hidden) return;
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(saveListState, 200);
  }, { passive: true });

  window.addEventListener('popstate', () => {
    // 点原文在新 WebView 打开，返回会触发 popstate。此时若还是本视图且
    // 已有会话进度，直接还原，绝不能无条件 load() 把用户送回第一条。
    if (!root.hidden) {
      readUrl();
      if (restoreListState()) {
        closeDetail(false); // 从原文返回后关抽屉，保留保护期防止后续 load 重置
        return;
      }
    }
    readUrl();
    load();
  });

  function ensureLoaded() {
    if (state.loaded) { checkLatest(); return; }
    if (state.loading) return;
    readUrl();
    // 返回/重载时先还原上次翻页进度；没有可还原的再走正常加载。
    if (restoreListState()) return;
    load();
  }

  let checkingLatest = false;
  async function checkLatest() {
    if (checkingLatest || !state.loaded || state.date || root.hidden || document.hidden) return;
    checkingLatest = true;
    try {
      const response = await fetch('/api/lowfans/meta', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (data.stat_date && data.stat_date !== state.statDate && !state.date && !root.hidden) load();
    } catch { /* Keep the current snapshot visible until the next check. */ }
    finally { checkingLatest = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLatest(); });
  setInterval(checkLatest, 60000);

  window.LowfansView = { ensureLoaded, reload: () => load(), restore: restoreListState };

  // 无条件先尝试还原会话进度：app.js 在更早的脚本里就会调 ensureLoaded，
  // 但那时本模块可能还没注册；这里自行还原，保证返回时列表和滚动位置都在。
  readUrl();
  if (!restoreListState() && !root.hidden) ensureLoaded();
})();
