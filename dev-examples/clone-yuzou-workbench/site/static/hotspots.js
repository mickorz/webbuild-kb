(() => {
  'use strict';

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


  const page = document.querySelector('#hotspots');
  if (!page) return;

  const grid = page.querySelector('#hs-grid');
  const chips = page.querySelector('#hs-platforms');
  const search = page.querySelector('#hs-search');
  const updated = page.querySelector('#hs-updated');
  const banner = page.querySelector('#hs-banner');

  const ORDER = ['weibo', 'zhihu', 'douyin', 'toutiao', 'baidu', 'bilibili',
                 'juejin', 'tieba', 'douban', 'v2ex', 'hackernews', 'github'];
  const PAGE = 4;
  const FAV_KEY = 'hotspot:favorites';
  const state = { platform: '', q: '', loaded: false, favoritesOnly: false, rotate: {},
                  items: [], platforms: [], snapshotReady: false };
  let timer = null;
  let loadVersion = 0;
  let chipsKey = null;

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  }[char]));

  function formatTime(value) {
    if (!value) return '尚未同步';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '尚未同步';
    return date.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
  }

  async function api(path, options) {
    const response = await fetch(path, { credentials: 'same-origin', ...(options || {}) });
    if (!response.ok) throw new Error(`请求失败（${response.status}）`);
    return response.json();
  }

  // ---- 收藏（只存本地，不入库） ----
  function favorites() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  }
  function isFavorite(item) {
    return favorites().some((row) => row.url === item.url);
  }
  function toggleFavorite(item) {
    const rows = favorites();
    const index = rows.findIndex((row) => row.url === item.url);
    if (index >= 0) {
      rows.splice(index, 1);
      localStorage.setItem(FAV_KEY, JSON.stringify(rows));
      return false;
    }
    rows.unshift({ title: item.title, url: item.url, platform: item.platform,
                   platform_zh: item.platform_zh, hot: item.hot, rank: item.rank, id: item.id || '' });
    localStorage.setItem(FAV_KEY, JSON.stringify(rows.slice(0, 200)));
    return true;
  }

  function group(items) {
    const buckets = new Map();
    for (const item of items) {
      if (!buckets.has(item.platform)) buckets.set(item.platform, []);
      buckets.get(item.platform).push(item);
    }
    const known = ORDER.filter((pid) => buckets.has(pid));
    const extra = [...buckets.keys()].filter((pid) => !ORDER.includes(pid));
    return [...known, ...extra].map((pid) => ({ platform: pid, items: buckets.get(pid) }));
  }

  function renderChips() {
    const total = state.platforms.reduce((sum, item) => sum + (item.count || 0), 0);
    const favCount = favorites().length;
    const rows = [{ id: '', name: '全部', count: total, ok: true }, ...state.platforms];
    const fav = favCount
      ? `<button type="button" class="hs-chip hs-chip-fav" data-fav-view="1" aria-pressed="${state.favoritesOnly}">收藏 ${favCount}</button>`
      : '';
    const key = JSON.stringify([rows, favCount]);
    if (key === chipsKey) {
      chips.querySelectorAll('[data-platform]').forEach(button => button.setAttribute('aria-pressed', String(!state.favoritesOnly && button.dataset.platform === state.platform)));
      chips.querySelector('[data-fav-view]')?.setAttribute('aria-pressed', String(state.favoritesOnly));
      return;
    }
    chipsKey = key;
    chips.innerHTML = rows.map((item) => `
      <button type="button" class="hs-chip${item.ok === false ? ' is-off' : ''}"
              data-platform="${escapeHtml(item.id)}"
              aria-pressed="${!state.favoritesOnly && item.id === state.platform}">
        ${escapeHtml(item.name)} <span class="hs-chip-count">${item.count || 0}</span>
      </button>`).join('') + fav;
  }

  function itemHtml(item) {
    const meta = item.hot ? item.hot : `热搜 #${item.rank || 0}`;
    const starred = isFavorite(item) ? ' is-on' : '';
    return `
      <li class="hs-item">
        <a class="hs-item-title" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>
        <span class="hs-item-meta">${escapeHtml(meta)}</span>
        <span class="hs-item-tools">
          <button type="button" class="hs-mini" data-copy="${escapeHtml(item.title)}" title="复制标题" aria-label="复制标题：${escapeHtml(item.title)}">复制</button>
          <button type="button" class="hs-analyze" data-analyze="${escapeHtml(item.id || '')}" data-title="${escapeHtml(item.title)}"
                  data-platform="${escapeHtml(item.platform || '')}" title="分析这个选题，挑一个创作方向">分析选题</button>
          <button type="button" class="hs-go" data-create="${escapeHtml(item.title)}" data-url="${escapeHtml(item.url || '')}"
                  data-platform-zh="${escapeHtml(item.platform_zh || '')}" title="用公众号创作 Plus 写这篇">去创作</button>
          <button type="button" class="hs-mini hs-star${starred}" data-fav="${escapeHtml(item.url)}" title="${starred ? '取消收藏' : '收藏'}" aria-label="${starred ? '取消收藏' : '收藏'}：${escapeHtml(item.title)}" aria-pressed="${!!starred}">★</button>
        </span>
      </li>`;
  }

  function cardHtml(rows, options) {
    const head = rows[0] || {};
    const { offset = 0, pageSize = PAGE, showTools = true, title, subtitle } = options || {};
    const start = rows.length > pageSize ? offset % rows.length : 0;
    const visible = rows.slice(start, start + pageSize);
    if (visible.length < pageSize && rows.length > pageSize) {
      visible.push(...rows.slice(0, pageSize - visible.length));
    }
    const rest = rows.length - visible.length;
    const rotate = showTools && rows.length > pageSize
      ? `<button type="button" class="hs-card-btn" data-rotate="${escapeHtml(head.platform || '')}">换一批</button>` : '';
    const refresh = showTools && head.platform
      ? `<button type="button" class="hs-card-btn" data-refresh="${escapeHtml(head.platform)}">刷新</button>` : '';
    return `
      <section class="hs-card" data-platform="${escapeHtml(head.platform || '')}">
        <header class="hs-card-head">
          <span class="hs-dot hs-dot-${escapeHtml(head.platform || '')}" aria-hidden="true"></span>
          <h2>${showTools && head.platform ? `<button type="button" class="hs-platform-open" data-open-platform="${escapeHtml(head.platform)}" title="查看此平台更多热点">${escapeHtml(title || head.platform_zh || head.platform)}</button>` : escapeHtml(title || head.platform_zh || head.platform || '')}</h2>
          <span class="hs-card-count">${rows.length} 条</span>
        </header>
        <ol class="hs-card-list">${visible.map(itemHtml).join('')}</ol>
        <footer class="hs-card-foot">
          <span>${subtitle || (rest > 0 ? `还有 ${rest} 条` : '')}</span>
          <span class="hs-card-tools">${rotate}${refresh}</span>
        </footer>
      </section>`;
  }

  function renderGrid() {
    if (state.favoritesOnly) {
      const rows = favorites();
      if (!rows.length) {
        grid.innerHTML = `<div class="hs-empty"><strong>还没有收藏</strong>把常看的热点点上 ★，就会出现在这里。</div>`;
        return;
      }
      grid.innerHTML = cardHtml(rows, {
        pageSize: 30, showTools: false, title: '我的收藏',
        subtitle: `${rows.length} 条 · 只存在这台设备上`,
      });
      return;
    }
    const needle = state.q.toLocaleLowerCase();
    const filtered = state.items.filter(item => (!state.platform || item.platform === state.platform) && (!needle || `${item.title || ''} ${item.excerpt || ''}`.toLocaleLowerCase().includes(needle)));
    const groups = group(filtered);
    if (!groups.length) {
      grid.innerHTML = `<div class="hs-empty"><strong>这个筛选下没有热点</strong>换个平台，或清空搜索词。</div>`;
      return;
    }
    grid.innerHTML = groups.map((entry) => cardHtml(entry.items, {
      offset: state.rotate[entry.platform] || 0,
      pageSize: state.platform ? 30 : PAGE,
      showTools: !state.platform,
    })).join('');
  }

  function skeleton() {
    grid.innerHTML = Array.from({ length: 6 }, () => '<div class="hs-skeleton"></div>').join('');
  }

  async function load() {
    const version = ++loadVersion;
    if (!state.snapshotReady) skeleton();
    grid.setAttribute('aria-busy', 'true');
    const params = new URLSearchParams({ limit: '400' });
    try {
      const data = await api(`/api/hotspots?${params.toString()}`);
      if (version !== loadVersion) return;
      state.snapshotReady = true;
      state.items = data.items || [];
      state.platforms = data.platforms || [];
      renderChips();
      renderGrid();
      const when = formatTime(data.updated_at);
      updated.querySelector('span').textContent = `${state.platforms.length} 个平台 · ${when === '尚未同步' ? when : `更新于 ${when}`}`;
      updated.classList.toggle('is-stale', when === '尚未同步');
      banner.hidden = !data.degraded;
      if (data.degraded) banner.textContent = '上游暂时不可用，当前展示的是最近一份快照，可能不是最新。';
    } catch (error) {
      if (version !== loadVersion) return;
      if (state.snapshotReady) {
        banner.hidden = false;
        banner.textContent = '刷新暂时失败，已保留当前热点，请稍后重试。';
        return;
      }
      grid.innerHTML = `<div class="hs-empty"><strong>热榜暂时读不到</strong>${escapeHtml(error.message)}<br><button type="button" class="hs-card-btn" data-retry>重新加载</button></div>`;
      updated.querySelector('span').textContent = '读取失败';
      updated.classList.add('is-stale');
    } finally {
      if (version === loadVersion) grid.setAttribute('aria-busy', 'false');
    }
  }

  chips?.addEventListener('click', (event) => {
    const favView = event.target.closest('[data-fav-view]');
    if (favView) {
      state.favoritesOnly = !state.favoritesOnly;
      state.platform = '';
      state.q = '';
      if (search) search.value = '';
      renderChips();
      renderGrid();
      return;
    }
    const button = event.target.closest('[data-platform]');
    if (!button) return;
    state.favoritesOnly = false;
    state.platform = button.dataset.platform || '';
    renderChips();
    renderGrid();
  });

  search?.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.q = search.value.trim();
      state.favoritesOnly = false;
      renderChips();
      renderGrid();
    }, 250);
  });

  grid?.addEventListener('click', async (event) => {
    if(event.target.closest('[data-retry]')) {await load();return;}
    const openPlatform=event.target.closest('[data-open-platform]');
    if(openPlatform) {state.platform=openPlatform.dataset.openPlatform;state.favoritesOnly=false;renderChips();renderGrid();return;}

    const copy = event.target.closest('[data-copy]');
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy || '');
        copy.textContent = '已复制';
      } catch {
        copy.textContent = '失败';
      }
      setTimeout(() => { copy.textContent = '复制'; }, 1200);
      return;
    }

    const fav = event.target.closest('[data-fav]');
    if (fav) {
      const url = fav.dataset.fav;
      const row = state.items.find((item) => item.url === url)
        || favorites().find((item) => item.url === url);
      if (!row) return;
      const added = toggleFavorite(row);
      fav.classList.toggle('is-on', added);
      fav.setAttribute('aria-pressed', String(added));
      fav.title=added?'取消收藏':'收藏';
      fav.setAttribute('aria-label',`${added?'取消收藏':'收藏'}：${row.title}`);
      renderChips();
      if (state.favoritesOnly) renderGrid();
      return;
    }

    const rotate = event.target.closest('[data-rotate]');
    if (rotate) {
      const platform = rotate.dataset.rotate;
      state.rotate[platform] = (state.rotate[platform] || 0) + PAGE;
      renderGrid();
      return;
    }

    const refresh = event.target.closest('[data-refresh]');
    if (refresh) {
      const platform = refresh.dataset.refresh;
      refresh.textContent = '刷新中…';
      refresh.disabled = true;
      try {
        const result = await api(`/api/hotspots/refresh?platform=${encodeURIComponent(platform)}`,
                                { method: 'POST' });
        if (result.status === 'throttled') {
          refresh.textContent = `${result.retry_after}s 后再试`;
        } else {
          refresh.textContent = '已刷新';
          await load();
        }
      } catch {
        refresh.textContent = '刷新失败';
      }
      setTimeout(() => { refresh.textContent = '刷新'; refresh.disabled = false; }, 2200);
      return;
    }

    const analyze = event.target.closest('[data-analyze]');
    if (analyze) {
      openAnalysis({
        id: analyze.dataset.analyze || '',
        title: analyze.dataset.title || '',
        platform: analyze.dataset.platform || '',
      });
      return;
    }

    const create = event.target.closest('[data-create]');
    if (create) {
      const title = String(create.dataset.create || '').trim();
      if (!title) return;
      // 去创作 → 一站式创作空间 /studio：带上选题标题与来源上下文，
      // studio 读深链后自动建作品、填入选题、直接进写作步（AI 初稿走公众号写作能力）。
      // 参数沿用 topic/context/url/source，与低粉爆文、选题灵感库保持一致。
      const url = String(create.dataset.url || '').trim();
      const source = String(create.dataset.platformZh || '').trim();
      const context = [source ? `来源：${source}热榜` : '',
                       url ? `原文链接：${url}` : ''].filter(Boolean).join('\n');
      const query = new URLSearchParams({ topic: title });
      if (context) query.set('context', context);
      if (url) query.set('url', url);
      if (source) query.set('source', `${source}热榜`);
      // V4.1：来自极速发文则回填本页，不自动开始（原路径保持不变）
      askCreationTarget(query.toString());
    }
  });

  // ---- 选题分析抽屉：热点 → 历史选题 → 真实低粉证据 → 创作方向 → Plus ----
  // 抽屉挂在 body 层：#hotspots 切换视图时会被 hidden 整个吞掉，fixed 子元素一起消失。
  const HSD_HTML = `
    <div id="hsd-mask" class="hsd-mask"></div>
    <aside id="hsd" role="dialog" aria-modal="true" aria-label="选题分析">
      <header class="hsd-head">
        <div class="hsd-head-main">
          <span class="hsd-kicker">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 1v2M6 9v2M1 6h2M9 6h2M2.8 2.8l1.4 1.4M7.8 7.8l1.4 1.4M9.2 2.8L7.8 4.2M4.2 7.8L2.8 9.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
            选题分析 · <span id="hsd-kicker-platform">—</span>
          </span>
          <h2 id="hsd-title">—</h2>
        </div>
        <button type="button" class="hsd-close" id="hsd-close" title="关闭" aria-label="关闭分析抽屉">✕</button>
      </header>
      <div class="hsd-body" id="hsd-body"></div>
      <footer class="hsd-foot">
        <button type="button" class="hsd-go" id="hsd-go" disabled>去公众号创作</button>
        <span class="hsd-go-note">先选创作方向<br>只回填，不自动生成</span>
      </footer>
    </aside>`;
  document.body.insertAdjacentHTML('beforeend', HSD_HTML);
  const hsd = document.querySelector('#hsd');
  const hsdMask = document.querySelector('#hsd-mask');
  const hsdBody = document.querySelector('#hsd-body');
  const hsdGo = document.querySelector('#hsd-go');
  const hsdTitle = document.querySelector('#hsd-title');
  const hsdKickerPlatform = document.querySelector('#hsd-kicker-platform');

  const analysis = { item: null, data: null, angle: null, loading: false, error: '' };

  // 平台中文名：优先用 state.platforms（/api/hotspots 返回），收藏旧数据兜底平台 ID。
  function platformName(platform) {
    const row = state.platforms.find((entry) => entry.id === platform);
    return row?.name || platform || '—';
  }

  function openAnalysis(item) {
    analysis.item = item;
    analysis.data = null;
    analysis.angle = null;
    analysis.error = '';
    hsdTitle.textContent = item.title || '—';
    hsdKickerPlatform.textContent = platformName(item.platform);
    document.body.classList.add('hs-drawer-open');
    hsdBody.scrollTop = 0;
    renderAnalysis();
    loadAnalysis();
  }
  function closeAnalysis() { document.body.classList.remove('hs-drawer-open'); }

  async function loadAnalysis() {
    const params = new URLSearchParams({ platform: analysis.item.platform || '' });
    if (analysis.item.id) params.set('id', analysis.item.id);
    else params.set('title', analysis.item.title || '');
    analysis.loading = true;
    analysis.error = '';
    renderAnalysis();
    try {
      analysis.data = await api(`/api/hotspots/analyze?${params.toString()}`);
      // 缓存里可能有 items 上没有的完整字段（hot/excerpt），回填给简报用
      Object.assign(analysis.item, analysis.data.hotspot || {});
    } catch (error) {
      analysis.data = null;
      analysis.error = error.message || '分析请求失败';
    } finally {
      analysis.loading = false;
      renderAnalysis();
    }
  }

  function factsHtml(item) {
    const note = item.time_note || '采集时间为平台同步批次时间，不代表原文发布时间。';
    return `
      <div class="hsd-facts">
        <dl>
          <dt>平台</dt><dd>${escapeHtml(item.platform_zh || platformName(item.platform))}热榜</dd>
          <dt>排名</dt><dd>${item.rank ? `第 ${escapeHtml(item.rank)} 位` : '—'}${item.hot ? ` · ${escapeHtml(item.hot)}` : ''}</dd>
          <dt>采集时间</dt><dd>${item.collected_at ? `${escapeHtml(formatTime(item.collected_at))}（同步批次）` : '—'}</dd>
          <dt>原文</dt><dd>${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">查看原文 ↗</a>` : '未提供链接'}</dd>
        </dl>
        <p class="hsd-fact-note">${escapeHtml(note)}</p>
      </div>`;
  }

  function topicsHtml(rows) {
    if (!rows || !rows.length) {
      return `<div class="hsd-state"><strong>暂无相关历史选题</strong>选题库里没有匹配到相近的题目，可以放心做新选题。</div>`;
    }
    return rows.map((row) => `
      <div class="hsd-topic">
        <div class="hsd-topic-main">
          <div class="hsd-topic-title">${escapeHtml(row.title)}</div>
          <div class="hsd-topic-meta"><span class="hsd-track">${escapeHtml(row.track || '未分类')}</span><span>历史选题 · 仅作灵感，不保证传播数据</span></div>
        </div>
        <div class="hsd-score">匹配 ${(row.score * 100).toFixed(0)}%<span class="hsd-bar"><i style="width:${Math.round(row.score * 100)}%"></i></span></div>
      </div>`).join('');
  }

  function evidenceHtml(data) {
    if (data.evidence_locked) {
      return `<div class="hsd-state hsd-locked"><strong>真实低粉爆文证据是会员权益</strong>开通爆款情报会员后，这里会展示与这个热点相关的真实低粉爆文 / 爆图及可核验数据。<button type="button" class="hsd-lock-btn" data-viral-insights-open>开通会员</button></div>`;
    }
    const rows = [...(data.evidence?.articles || []), ...(data.evidence?.images || [])];
    if (!rows.length) {
      return `<div class="hsd-state"><strong>暂无真实案例</strong>后台低粉爆文 / 爆图快照里没有命中相关内容，查不到就不展示。</div>`;
    }
    return rows.map((row, index) => `
      <div class="hsd-evidence">
        <span class="hsd-case">案例 ${index + 1} · ${escapeHtml(row.source)}</span>
        <div class="hsd-evidence-main">
          <div class="hsd-evidence-title">${escapeHtml(row.title)}</div>
          <div class="hsd-evidence-meta">${escapeHtml(row.account || '未知账号')} · 阅读 ${row.read_num.toLocaleString('zh-CN')} · 赞 ${row.like_num.toLocaleString('zh-CN')} · ${escapeHtml(row.date)}</div>
        </div>
      </div>`).join('') +
      `<p class="hsd-evidence-note">以上数据来自后台真实快照，可在低粉爆文 / 爆图页核验。热点本身只是<b>线索</b>，不是已核实的事实，动笔前要自己查证。</p>`;
  }

  function anglesHtml(options, picked) {
    return `<div class="hsd-angles" role="group" aria-label="创作方向">` + options.map((option) => `
      <button type="button" class="hsd-angle" data-angle="${escapeHtml(option.id)}" aria-pressed="${option.id === picked}">
        <span class="hsd-check" aria-hidden="true">✓</span>
        <span class="hsd-angle-name">${escapeHtml(option.name)}</span>
        <span class="hsd-angle-desc">${escapeHtml(option.desc)}</span>
      </button>`).join('') + `</div>`;
  }

  function briefHtml(item, option) {
    return `
      <div class="hsd-brief">
        <h3>创作简报 · ${escapeHtml(option.name)}</h3>
        <ul>
          <li><b>主题</b>：${escapeHtml(item.title)}</li>
          <li><b>切入</b>：${escapeHtml(option.desc)}</li>
          <li><b>来源</b>：${escapeHtml(item.platform_zh || item.platform || '')}热榜${item.url ? ' · 原文链接会一并带过去' : ''}</li>
        </ul>
        <p class="hsd-brief-hint">会把热点标题、平台、原文链接、采集时间和这个方向带进公众号 Plus，由你确认后再生成，不会自动开跑。</p>
      </div>`;
  }

  function renderAnalysis() {
    const item = analysis.item || {};
    if (analysis.loading && !analysis.data) {
      hsdBody.innerHTML = `<div class="hsd-loading"><span class="hsd-skel" style="width:62%"></span><span class="hsd-skel"></span><span class="hsd-skel" style="width:88%"></span><span class="hsd-skel" style="width:74%"></span><span class="hsd-skel" style="width:40%"></span></div>`;
      return;
    }
    if (analysis.error) {
      hsdBody.innerHTML = `<div class="hsd-state hsd-error"><strong>分析暂时读不到</strong>${escapeHtml(analysis.error)}<br><button type="button" class="hsd-retry" data-hsd-retry>重新分析</button></div>`;
      return;
    }
    const data = analysis.data || {};
    const options = data.angle_options || [];
    const pickedOption = options.find((option) => option.id === analysis.angle);
    hsdBody.innerHTML = `
      <section class="hsd-sec"><p class="hsd-sec-title">热点来源 · 已核验</p>${factsHtml(data.hotspot || item)}</section>
      <section class="hsd-sec"><p class="hsd-sec-title">你的相关历史选题 · 最多 5 条</p>${topicsHtml(data.topics)}</section>
      <section class="hsd-sec"><p class="hsd-sec-title">真实低粉爆文证据 · 会员可核验</p>${evidenceHtml(data)}</section>
      <section class="hsd-sec"><p class="hsd-sec-title">选一个创作方向</p>${anglesHtml(options, analysis.angle)}</section>
      <section class="hsd-sec" id="hsd-brief-sec" ${pickedOption ? '' : 'hidden'}>${pickedOption ? briefHtml(data.hotspot || item, pickedOption) : ''}</section>`;
    hsdGo.disabled = !pickedOption;
    if (pickedOption) hsdGo.textContent = `去公众号创作（${pickedOption.name}）`;
    else hsdGo.textContent = '去公众号创作';
  }

  function buildHandoff(item, option) {
    // topic 是单行 input，只放标题；方向、来源、链接、采集时间放 context（写作要求）。
    const topic = `围绕这个热点写一篇公众号：${item.title || ''}`;
    const context = [];
    if (option) context.push(`创作方向：${option.name}（${option.desc}）`);
    context.push(`来源：${item.platform_zh || item.platform || ''}热榜${item.rank ? ` 第 ${item.rank} 位` : ''}${item.hot ? ` · ${item.hot}` : ''}`);
    if (item.url) context.push(`原文链接：${item.url}`);
    if (item.collected_at) context.push(`热点采集：${formatTime(item.collected_at)}（同步批次时间，非发布时间）`);
    context.push('注意：热点只是线索，动笔前先核实事实，不要引用没有出处的数据。');
    return { topic, context: context.join('\n') };
  }

  hsdBody.addEventListener('click', (event) => {
    if (event.target.closest('[data-hsd-retry]')) { loadAnalysis(); return; }
    const angle = event.target.closest('[data-angle]');
    if (angle) {
      analysis.angle = analysis.angle === angle.dataset.angle ? null : angle.dataset.angle;
      renderAnalysis();
    }
  });
  hsdGo.addEventListener('click', () => {
    const data = analysis.data || {};
    const option = (data.angle_options || []).find((item) => item.id === analysis.angle);
    if (!option) return;
    const handoff = buildHandoff(data.hotspot || analysis.item || {}, option);
    const query = new URLSearchParams({ topic: handoff.topic, context: handoff.context });
    location.href = '/wechat-plus?' + query.toString();
  });
  document.querySelector('#hsd-close').addEventListener('click', closeAnalysis);
  hsdMask.addEventListener('click', closeAnalysis);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('hs-drawer-open')) closeAnalysis();
  });

  async function ensureLoaded() {
    if (state.loaded) return;
    state.loaded = true;
    await load();
  }

  window.HotspotsView = { ensureLoaded };
  if (!page.hidden) ensureLoaded();
})();
