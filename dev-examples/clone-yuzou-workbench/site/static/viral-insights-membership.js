/* Shared viral-insights membership state and purchase UI. */
(() => {
  const state = { data: null, packages: [] };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const modal = () => document.querySelector('#viral-insights-membership-modal');
  const fmt = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('zh-CN', {hour12:false}); };
  const text = (status, d) => {
    if (d?.pending_order && status === 'trial_active') return `试用中 · ${fmt(d?.trial_expires_at)} 到期（订单待支付）`;
    if (d?.pending_order && !['member_active', 'owner_permanent'].includes(status)) return '订单待支付 · 尚未开通会员';
    return ({logged_out:'登录后可试用',trial_available:'开启 5 小时试用',
      trial_active:`试用中 · ${fmt(d?.trial_expires_at)} 到期`,trial_expired:'试用已结束',
      member_active:`会员有效 · ${fmt(d?.membership_expires_at)} 到期`,owner_permanent:'管理员 · 永久会员',member_expired:'会员已过期'}[status] || '开通爆款情报会员');
  };
  // 60 秒会话缓存：站点每个页面（含 iframe 页）加载都会拉一次会员状态，
  // 高峰期就是 1.5+ req/s 的重复查询（2026-11-28 CPU 排查结论）。
  // 只允许「页面初始渲染」用缓存；open() / account-changed / 支付相关永远拉最新。
  const STATUS_CACHE_KEY = 'vi-status-cache';
  // 账号指纹：与 app.js 的 account-changed 信号同源。登录/退出/切号会改写它，
  // 缓存绑定指纹后，换账号即使还没触发 account-changed 也不会读到上一个账号的会员态。
  function accountFingerprint() {
    try { return localStorage.getItem('universe.account.changed') || ''; } catch { return ''; }
  }
  function readStatusCache() {
    try {
      const c = JSON.parse(sessionStorage.getItem(STATUS_CACHE_KEY) || 'null');
      if (c && c.data && c.account === accountFingerprint() && Date.now() - c.t < 60000) return c.data;
    } catch { /* 缓存坏了就当没有 */ }
    return null;
  }
  function writeStatusCache(d) {
    try { sessionStorage.setItem(STATUS_CACHE_KEY, JSON.stringify({ t: Date.now(), account: accountFingerprint(), data: d })); } catch { /* 隐身模式等写不进就算了 */ }
  }
  function clearStatusCache() { try { sessionStorage.removeItem(STATUS_CACHE_KEY); } catch { /* 忽略 */ } }
  async function status(allowCache = false, retry = 0) {
    let data;
    if (allowCache) {
      data = readStatusCache();
    }
    // 缓存命中时绝不再写缓存：否则每次页面加载都会把 60s 有效期往后推，
    // 多标签页叠加就变成永不失效（2026-11-28 CPU 排查结论）。
    if (!data) {
      const sentFor = accountFingerprint();
      data = await fetchStatus();
      // 请求发出后账号可能已切换（含跨标签页登录/退出）：旧响应一律丢弃，
      // 不能写进新账号的缓存，也不能 paint 到新账号的界面上。
      if (accountFingerprint() !== sentFor) {
        if (retry < 2) return status(false, retry + 1);
        throw new Error('账号已切换，会员状态未更新');
      }
      writeStatusCache(data);
    }
    paintStatus(data);
    return data;
  }
  async function fetchStatus() {
    const r = await fetch('/api/viral-insights/membership', {credentials:'same-origin', cache:'no-store'});
    if (!r.ok) throw new Error('会员状态读取失败');
    return r.json();
  }
  function paintStatus(data) {
    state.data = data;
    state.packages = state.data.packages || [];
    document.querySelectorAll('[data-viral-insights-state]').forEach(el => {
      el.textContent = text(state.data.status, state.data);
      el.dataset.status = state.data.status || '';
    });
    // 开关关闭时完全不展示会员入口，保持原有体验。
    document.querySelectorAll('.vi-membership-button').forEach(el => { el.hidden = !state.data.enabled; });
    renderMyMemberCard(state.data);
  }
  // 「我的」页会员卡：按登录态渲染状态徽章与转化 CTA（不改动支付/到账链路）。
  const MEMBER_ROW_ICONS = {
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 19V9m5 10V5m5 14v-7m5 7V8"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="m8 12 2.5 2.5L16 9"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.4 5.3 5.6.7-4.2 4 1.2 5.7L12 16l-5 2.7 1.2-5.7-4.2-4 5.6-.7z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="9"/></svg>'
  };
  const fmtExpire = (d) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  function renderMyMemberCard(d) {
    const card = document.querySelector('.my-member-card');
    const badge = document.getElementById('my-member-badge');
    const sub = document.getElementById('my-member-sub');
    const list = document.getElementById('my-member-list');
    const cta = document.getElementById('my-member-cta');
    if (!badge || !cta || !list || !sub) return;
    const st = d?.status;
    const exp = d?.membership_expires_at ? new Date(d.membership_expires_at) : null;
    const trial = d?.trial_expires_at ? new Date(d.trial_expires_at) : null;
    const now = new Date();
    let badgeText = '', badgeCls = '';
    if (st === 'owner_permanent') { badgeText = '永久会员'; badgeCls = 'on'; }
    else if (st === 'member_active') { const days = exp ? Math.ceil((exp - now) / 86400000) : null; badgeText = days != null ? `有效中 · 剩 ${days} 天` : '有效中'; badgeCls = (days != null && days <= 3) ? 'warn' : 'on'; }
    else if (st === 'trial_active') { const mins = trial ? Math.max(0, Math.round((trial - now) / 60000)) : null; badgeText = mins != null ? `试用中 · 剩 ${mins} 分` : '试用中'; badgeCls = (mins != null && mins <= 60) ? 'warn' : 'on'; }
    else if (st === 'member_expired') { badgeText = '已过期'; badgeCls = 'mute'; }
    else if (st === 'trial_expired') { badgeText = '试用已结束'; badgeCls = 'mute'; }
    else if (st === 'trial_available') { badgeText = '未开通'; badgeCls = 'mute'; }
    else if (st === 'logged_out') { badgeText = '未登录'; badgeCls = 'mute'; }
    badge.textContent = badgeText; badge.className = 'my-member-badge ' + badgeCls; badge.hidden = !badgeText;
    const isMember = st === 'member_active' || st === 'owner_permanent';
    const isTrial = st === 'trial_active';
    card?.classList.toggle('is-active', isMember);
    const row = (icon, label, meta, href) => href
      ? `<a class="my-member-item" href="${href}"><span class="my-member-ico">${MEMBER_ROW_ICONS[icon]}</span>${label}<span class="my-member-meta">${meta}</span></a>`
      : `<div class="my-member-item"><span class="my-member-ico">${MEMBER_ROW_ICONS[icon]}</span>${label}<span class="my-member-meta">${meta}</span></div>`;
    if (isMember) {
      const days = exp ? Math.ceil((exp - now) / 86400000) : null;
      sub.textContent = st === 'owner_permanent'
        ? '管理员账号已开通全部权益，长期有效'
        : exp ? `${fmtExpire(exp)} 到期 · 剩余 ${Math.max(0, days)} 天` : '会员权益生效中';
      list.innerHTML = row('chart', '五项创作权益全部解锁', '已生效');
      cta.innerHTML = `<div class="my-renew-row"><span class="my-renew-days">${st === 'owner_permanent' ? '感谢一路支持' : '续费年卡，权益不中断'}</span><button type="button" class="btn-renew" data-viral-insights-open>续费</button></div>`;
    } else if (isTrial) {
      const mins = trial ? Math.max(0, Math.round((trial - now) / 60000)) : null;
      sub.textContent = trial ? `试用剩余 ${mins} 分钟，开通不中断权益` : '免费试用进行中';
      list.innerHTML = row('chart', '五项创作权益临时解锁', '试用中');
      cta.innerHTML = '<button type="button" class="my-member-cta-btn" data-viral-insights-open>开通会员<small>解锁全部权益</small></button>';
    } else {
      sub.textContent = '已解锁免费预览，开通后看完整榜单与选题';
      list.innerHTML = row('chart', '低粉爆文榜', '免费仅 5 条', '/lowfans')
        + row('check', '低粉爆图榜', '免费仅 5 条', '/image-board')
        + row('star', '爆款选题库', '10 万+ 选题', '/topic-library');
      cta.innerHTML = '<button type="button" class="my-member-cta-btn" data-viral-insights-open>开通会员<small>五项创作权益免费用</small></button>';
    }
  }
  function dismissedRecently() {
    try {
      if (sessionStorage.getItem('vi-dismissed')) return true;
      const t = Number(localStorage.getItem('vi-dismissed-at') || 0);
      return t && (Date.now() - t) < 24 * 3600 * 1000;
    } catch { return false; }
  }
  function dismissModal() {
    const n = modal(); if (n) n.hidden = true;
    try { sessionStorage.setItem('vi-dismissed', '1'); localStorage.setItem('vi-dismissed-at', String(Date.now())); } catch {}
  }
  async function open(reason = '') {
    // 以 in-app 模态呈现开通页：内容已与 /pricing 对齐（三榜单名 / 积分永久有效 / 不自动续费），
    // 各榜单锁定、筛选点击与「我的」会员按钮都复用此弹窗，不整页跳走、关掉即回原页。
    // 嵌在选题灵感库 iframe 里时直接交给父窗口：遮罩能盖住整个工作台，样式也只有一份，
    // 免得独立页自己带一份过期的弹窗壳/文案（2026-11-13）。
    try {
      if (window.parent !== window && window.parent.ViralInsightsMembership) {
        window.parent.ViralInsightsMembership.open(reason);
        return;
      }
    } catch { /* 跨域 iframe 用不了父窗口，退回页内弹窗 */ }
    // 触发时机收敛：软拦截(reason==='filter')在用户关闭后进入冷却，24h 内不自动再弹、每会话至多一次。
    if (reason === 'filter' && dismissedRecently()) return;
    try { await status(); } catch { alert('会员状态读取失败，请检查网络后重试'); return; }
    const node = modal(); if (!node) return;
    node.hidden = false; window.trackWorkbenchBehavior?.(reason ? 'membership_filter' : 'membership_view');
    const isMember = ['member_active','owner_permanent','trial_active'].includes(state.data?.status);
    // 当前会员/试用仍生效时，开通会把时长顺延累加（后端 _recompute 按支付时间顺序链式续接窗口）。
    const extendNote = ['member_active','trial_active'].includes(state.data?.status)
      ? '<p class="vi-member-note">当前会员仍生效，开通后时长自动顺延累加，积分立即到账。</p>' : '';
    node.querySelector('[data-vi-modal-title]').textContent = isMember ? text(state.data.status, state.data) : (reason ? '开通会员，解锁分类筛选' : '一次开通，五项创作权益全解锁');
    const body = node.querySelector('[data-vi-modal-body]');
    const d = state.data || {};
    const plans = [...state.packages].sort((a, b) => (b.days || 0) - (a.days || 0)); // 年 / 半年 / 月 / 日
    const priceText = p => Number(p.price).toString();
    // v9：积分一次性发放、不再按月返还；年卡≈12个月费用，不再有「省钱」对比。
    // 角标只表态度（最推荐 / 最受欢迎），不再写「省 ¥X」（会算出 ¥0 很尴尬）。
    const badgeOf = p => p.id === 'year' ? '最推荐' : p.id === 'half' ? '最受欢迎' : p.id === 'month' ? '尝鲜版' : p.id === 'day' ? '先试一天' : '';
    const subOf = p => p.id === 'day'
      ? '一天会员权益 · 赠送 <b>10</b> 积分'
      : `赠送 <b>${Number(p.credits).toLocaleString()}</b> 积分`;
    const spanOf = p => p.id === 'year' ? '全年' : p.id === 'half' ? '半年' : p.id === 'day' ? '1 天' : '每月';
    // 行式卡片，对齐 UI 稿：左「名称+角标+副文案」右「价格+计费周期」，选中态右上角 ✓ 三角
    const planCard = p => `<button type="button" class="vi-plan" data-vi-package="${esc(p.id)}" aria-pressed="false">
        <span class="vi-p-main"><span class="vi-p-top"><b>${esc(p.name)}</b>${badgeOf(p) ? `<span class="vi-plan-badge${p.id === 'year' ? ' best' : ' hot'}">${badgeOf(p)}</span>` : ''}</span><span class="vi-p-sub">${subOf(p)}</span></span>
        <span class="vi-p-price"><b><i>¥</i>${priceText(p)}</b><span>${spanOf(p)}</span></span>
        <span class="vi-tick" aria-hidden="true"></span>
      </button>`;
    const benefitsRow = '<div class="vi-benefits">'
      + '<div class="vi-benefit"><span class="vi-bico">✧</span><b>一键起号</b><span>会员免费不限次</span></div>'
      + '<div class="vi-benefit"><span class="vi-bico"><svg class="icon" viewBox="0 0 24 24"><path d="M4 19V9m5 10V5m5 14v-7m5 7V8"/></svg></span><b>低粉爆文榜</b><span>含原文与数据</span></div>'
      + '<div class="vi-benefit"><span class="vi-bico"><svg class="icon" viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg></span><b>低粉爆图榜</b><span>配图参考灵感</span></div>'
      + '<div class="vi-benefit"><span class="vi-bico"><svg class="icon" viewBox="0 0 24 24"><path d="M12 3l2.4 5.3 5.6.7-4.2 4 1.2 5.7L12 16l-5 2.7 1.2-5.7-4.2-4 5.6-.7z"/></svg></span><b>爆款选题库</b><span>全量可收藏</span></div>'
      + '<div class="vi-benefit"><span class="vi-bico"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M8 15v-3M12 15V8M16 15v-5"/></svg></span><b>爆款对标</b><span>月度账号库</span></div>'
      + '</div>';
    body.innerHTML = d.status === 'owner_permanent'
      ? '<p>管理员账号已拥有低粉爆文榜、低粉爆图榜、爆款选题库、爆款对标和一键起号权益。导出仍按积分计费。</p>'
      : d.status === 'logged_out'
      ? '<p>登录后可选择开启一次 5 小时免费试用；不点击不会开始计时，也不会自动扣费。</p><button class="vi-primary" data-vi-login>登录 / 注册</button>'
      : `         ${d.pending_order ? `<p class="vi-pending">已有订单待支付；支付成功后会员才会生效。</p>` : ''}
         ${extendNote}
         ${benefitsRow}
         <div class="vi-plans">${plans.map(planCard).join('')}</div>
         ${d.status === 'trial_available' ? '<button type="button" class="vi-trial" data-vi-trial>先免费体验 5 小时</button><small class="vi-trial-note">点击开启后开始计时</small>' : ''}
         <div class="vi-buy-wrap">
           <button type="button" class="vi-primary vi-buy" data-vi-buy>开通会员</button>
           <p class="vi-agree">开通即赠送所选套餐积分，可用于写作与生图；会员期内一键起号免费不限次</p>
         </div>`;
    // 购买区搬出滚动区：卡片 flex 布局下它固定在底部，内容从上方滚过不遮挡
    const cardEl = node.querySelector('.vi-card');
    const footEl = node.querySelector('.vi-foot');
    cardEl?.querySelectorAll(':scope > .vi-buy-wrap').forEach(el => el.remove());
    const buyWrap = body.querySelector('.vi-buy-wrap');
    if (buyWrap && footEl) footEl.parentNode.insertBefore(buyWrap, footEl);
    const packageButtons = [...node.querySelectorAll('[data-vi-package]')];
    const pkgOf = b => state.packages.find(p => p.id === b.dataset.viPackage);
    let selected = packageButtons.find(b => b.dataset.viPackage === 'year') || packageButtons[0];
    const selectPackage = b => {
      selected = b;
      packageButtons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const buyButton = node.querySelector('[data-vi-buy]');
      if (buyButton && b) { const pkg = pkgOf(b); buyButton.disabled = false; buyButton.textContent = '立即开通' + pkg.name + ' · ¥' + priceText(pkg); }
    };
    packageButtons.forEach(b => b.onclick = () => { selectPackage(b); if (['day','week','month','half','year'].includes(b.dataset.viPackage)) window.trackWorkbenchBehavior?.('membership_' + b.dataset.viPackage); });
    selectPackage(selected);
    node.querySelector('[data-vi-buy]')?.addEventListener('click', () => selected && buy(selected.dataset.viPackage));
    node.querySelector('[data-vi-login]')?.addEventListener('click', () => {
      node.hidden = true;
      if (typeof showAuth === 'function') { showAuth(true); setAuthMode('login'); }
      else if (window.parent !== window) window.top.location.href = '/?register=1';
      else location.href = '/?register=1';
    });
    node.querySelectorAll('[data-vi-trial]').forEach(b => b.onclick = async () => {
      b.disabled = true; window.trackWorkbenchBehavior?.('trial_click');
      try {
      const r = await fetch('/api/viral-insights/trial/activate', {method:'POST', credentials:'same-origin'});
      if (!r.ok) { const p = await r.json().catch(() => ({})); alert(p.detail || '试用激活失败'); b.disabled = false; return; }
      window.trackWorkbenchBehavior?.('trial_success'); await status(); node.hidden = true;
      window.LowfansView?.reload?.(); window.ImageBoardView?.reload?.(); window.TopicLibraryView?.reload?.();
      } catch { alert('网络异常，请稍后重试'); b.disabled = false; }
    });
  }
  async function buy(packageId) {
    if (state.buying) return;
    state.buying = true; window.trackWorkbenchBehavior?.('membership_order');
    try {
    const r = await fetch('/api/viral-insights/orders', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({package_id:packageId})});
    const data = await r.json();
    if (!r.ok) { alert(data.detail || '暂时无法创建订单'); return; }
    const holder = document.createElement('div'); holder.innerHTML = data.form_html; document.body.appendChild(holder); const form = holder.querySelector('form'); if (form && window.parent !== window) form.target = '_top'; form?.submit();
    } catch { alert('网络异常，请稍后重试'); } finally { state.buying = false; }
  }
  window.ViralInsightsMembership = { status, open, promptPreview() { /* 首次进入不再自动弹窗：价值未建立就报价转化最低；各页内已有软墙呈现，不在此打断。 */ } };
  document.addEventListener('click', e => { if (e.target.closest('[data-viral-insights-open]')) open(); if (e.target.closest('[data-vi-close]')) dismissModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal() && !modal().hidden) dismissModal(); });
  document.addEventListener('DOMContentLoaded', () => { status(true).catch(() => {}); });
  window.addEventListener('account-changed', () => { clearStatusCache(); status().then(() => {
    window.LowfansView?.reload?.(); window.ImageBoardView?.reload?.(); window.TopicLibraryView?.reload?.();
    // 弹窗体只在 open() 时渲染一次：登录/退出若发生在弹窗开着的时候，
    // 旧的「登录 / 注册」按钮会一直挂在屏上。开着就用最新登录态重绘。
    const node = modal();
    if (node && !node.hidden) open();
  }).catch(() => {}); });
})();
