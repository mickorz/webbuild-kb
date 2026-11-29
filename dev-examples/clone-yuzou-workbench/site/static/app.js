const form = document.querySelector('#diagnose-form');
const input = document.querySelector('#account-name');
const button = document.querySelector('#submit-button');
const reportRoot = document.querySelector('#report');
const downloadButton = document.querySelector('#download-report');
const appShell = document.querySelector('.app-shell');
const morningGenerator = document.querySelector('#morning-generator');
const ownerCenterButton = document.querySelector('#owner-center-button');
const settingsButton = document.querySelector('#settings-button');
const settingsMenu = document.querySelector('#settings-menu');
const apiSettingsButton = document.querySelector('#api-settings-button');
const apiSettingsModal = document.querySelector('#api-settings-modal');
const adminUsersButton = document.querySelector('#admin-users-button');
const adminUsersModal = document.querySelector('#admin-users-modal');
const sharedTextKeyInput = document.querySelector('#shared-text-api-key');
const sharedImageKeyInput = document.querySelector('#shared-image-api-key');
const sharedTextBaseUrlInput = document.querySelector('#shared-text-base-url');
const sharedImageBaseUrlInput = document.querySelector('#shared-image-base-url');
const sharedTextModelInput = document.querySelector('#shared-text-model');
const sharedImageModelInput = document.querySelector('#shared-image-model');
const morningFrame = document.querySelector('.generator-frame');
const textConfigStatus = document.querySelector('#text-config-status');
const imageConfigStatus = document.querySelector('#image-config-status');
const configDot = document.querySelector('#settings-config-dot');
const xiaohongshuPage = document.querySelector('#xiaohongshu');
const tieTuPage = document.querySelector('#tie-tu');
const viralRemixPage = document.querySelector('#viral-remix');
const xhsExtractPage = document.querySelector('#xhs-extract');
const articleVisualPage = document.querySelector('#article-visual');
const viralArticlePage = document.querySelector('#viral-article');
const douyinExtractPage = document.querySelector('#douyin-extract');
const hitDetectorPage = document.querySelector('#hit-detector');
const authModal = document.querySelector('#auth-modal');
const walletModal = document.querySelector('#wallet-modal');
const walletSettingsButton = document.querySelector('#wallet-settings-button');
const billSettingsButton = document.querySelector('#bill-settings-button');
const logoutButton = document.querySelector('#logout-button');
let currentAccount = null;
let emailVerificationRequired = false;
const agentCodeKey = 'universe.agent.code';
const agentFromUrl = new URLSearchParams(location.search).get('agent');
if (agentFromUrl && /^[A-F0-9]{24}$/.test(agentFromUrl)) { try { localStorage.setItem(agentCodeKey, agentFromUrl); } catch {} }
let registrationToken = '';
const linkMatch = location.hash.match(/^#register=([a-f0-9]{64})$/);
if (linkMatch) { registrationToken = linkMatch[1]; history.replaceState(null, '', location.pathname + location.search); }
fetch('/api/auth/config').then(response => response.ok ? response.json() : {}).then(config => {
  emailVerificationRequired = Boolean(config.email_verification_required);
  window.AuthChallenge?.configure(config);
  window.AuthChallenge?.mode(document.querySelector('#auth-form').dataset.mode || 'login');
  document.querySelector('#auth-email-code-field').hidden = !emailVerificationRequired || document.querySelector('#auth-form').dataset.mode !== 'register' || Boolean(registrationToken);
  if (registrationToken) {
    fetch('/api/auth/registration-link', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({registration_token:registrationToken})})
      .then(readApiResponse).then(data => {
        document.querySelector('#auth-email').value = data.email;
        setAuthMode('register'); showAuth();
        document.querySelector('#auth-description').textContent = '验证链接已载入，设置密码后完成注册。';
      }).catch(error => { registrationToken=''; showAuth(); const message=document.querySelector('#auth-error');message.textContent=error.message;message.hidden=false; });
  }
}).catch(() => {});
let accountReadSequence = 0;
let publishedAccountId;
let resolveInitialAccount;
const initialAccountReady = new Promise(resolve => { resolveInitialAccount = resolve; });
window.AccountLifecycle = {
  async checkResponse(response) {
    const owner = response.headers.get('X-Account-ID');
    if (!owner) return;
    await initialAccountReady;
    if (owner !== currentAccount?.id) throw new Error('账号已切换，已忽略之前的响应');
  },
};
const accountSignalKey = 'universe.account.changed';
window.addEventListener('account-changed', () => {
  ++accountReadSequence;
  const next = currentAccount?.id || null;
  if (next === publishedAccountId) return;
  const previous = publishedAccountId;
  publishedAccountId = next;
  if (previous !== undefined) {
    document.querySelectorAll('#wallet-modal, #api-settings-modal, #admin-users-modal').forEach(node => { node.hidden = true; });
    document.querySelectorAll('#wallet-transactions, #admin-users-list, #admin-user-detail, #xhs-result, #tie-result, #hit-result').forEach(node => { node.textContent = ''; });
    document.querySelectorAll('#xhs-result, #tie-result, #hit-result').forEach(node => { node.hidden = true; });
    document.querySelectorAll('#api-settings-modal input').forEach(node => { node.value = ''; });
  }
  try { localStorage.setItem(accountSignalKey, globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`); } catch { /* Storage may be disabled. */ }
});
// 标签页切回只刷新账号态；加最小间隔，避免多标签页同时可见时把 /api/auth/me 打爆。
// 登录/退出等显式动作仍走 account-changed，不受此节流影响。
let _lastBgAccountRefresh = 0;
function refreshAccountOnVisible() {
  const now = Date.now();
  if (now - _lastBgAccountRefresh < 15000) return;
  _lastBgAccountRefresh = now;
  loadAccount();
}
window.addEventListener('storage', event => {
  if (event.key === accountSignalKey) refreshAccountOnVisible();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshAccountOnVisible();
});
let currentWallet = { balance: 0, trial: 0, bonus: 0, paid: 0 };
const sharedKeys = {
  text: 'shared_text_api_key_v1',
  image: 'shared_image_api_key_v1',
  textBaseUrl: 'shared_text_base_url_v1',
  imageBaseUrl: 'shared_image_base_url_v1',
};

const esc = (value) => String(value ?? '无').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
const number = (value) => new Intl.NumberFormat('zh-CN').format(Number(value || 0));
const one = (value) => Number(value || 0).toFixed(1);
const safeUrl = (value) => {
  const raw = String(value || '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/api\/creator-tools\/assets\/[a-zA-Z0-9_./-]+$/.test(raw)) return raw;
  if (/^\/\//.test(raw)) return `https:${raw}`;
  return '';
};
const cleanApiKey = (value) => String(value || '').replace(/[\s\u00a0\u200b-\u200d\ufeff]/g, '');
const getSharedTextKey = () => cleanApiKey(localStorage.getItem(sharedKeys.text) || '');
const getSharedImageKey = () => cleanApiKey(localStorage.getItem(sharedKeys.image) || '');
const getStored = (key, fallback = '') => String(localStorage.getItem(key) ?? fallback);
const sharedApiPayload = () => ({});

function syncAdminVisibility() {
  if (logoutButton) logoutButton.textContent = currentAccount ? '退出登录' : '登录 / 注册';
  // 「我的」账号行的文字跟着登录态走；只换 span，保住两侧图标。
  const mySessionLabel = document.querySelector('#my-session-button span');
  if (mySessionLabel) mySessionLabel.textContent = currentAccount ? '退出登录' : '登录 / 注册';
  const isAdmin = currentAccount?.role === 'admin' && currentAccount?.email?.toLowerCase() === 'gelen5@163.com';
  if (apiSettingsButton) apiSettingsButton.hidden = !isAdmin;
  const agentButton = document.querySelector('#agent-center-button');
  if (agentButton) { const accountId = currentAccount?.id; agentButton.hidden = true; if (accountId) fetch('/api/agent/me').then(r => { if (r.ok && currentAccount?.id === accountId) agentButton.hidden = false; }).catch(() => {}); }
  // 账单页含平台经营收入，只对站长本人（gelen5@163.com 且为管理员）开放入口。
  // 后端 /bill 另有独立拦截，这里只负责不给其他人看到这个按钮。
  if (billSettingsButton) billSettingsButton.hidden = !isAdmin;
  // 站长后台入口收敛为单个「站长中心」，严格仅站长本人（非代管）可见。
  // 进入后由共享二级导航切换经营总览/用户/会员/收益/代理/行为/活动各模块。
  if (ownerCenterButton) ownerCenterButton.hidden = !isAdmin || Boolean(currentAccount?.impersonation?.active);
  if (!isAdmin && apiSettingsModal) apiSettingsModal.hidden = true;
  if (!isAdmin && adminUsersModal) adminUsersModal.hidden = true;
  // 未完工的内测功能（爆文复刻 / AI 视频工厂）入口只给站长本人；爆款成品库已开放购买。
  // 静态节点和 shell.js 生成的菜单项都带 data-owner-only 且默认 hidden，
  // 这里统一按 isAdmin 解除或收回；组内全隐藏时连分组标题一起藏，不留孤立标题。
  document.querySelectorAll('[data-owner-only]').forEach(el => { el.hidden = !isAdmin; });
  // 兜底：notion-workspace / shell / 静态节点之后新建的同路径入口，只要漏了
  // data-owner-only，也在这里补上标记并按身份收放，避免某个渲染器绕开这套开关。
  // 2026-11-21：共创爆文 /studio 已全量开放，从内测隐藏列表移除。
  ['/video-factory', '/video-remix', '/viral-article'].forEach(href => {
    document.querySelectorAll(`a[href="${href}"]`).forEach(el => {
      if (el.dataset.ownerOnly) return;
      el.dataset.ownerOnly = 'true';
      el.hidden = !isAdmin;
    });
  });
  // 旧版本可能已把 /studio 链接打上 ownerOnly 标记，开放后主动复原。
  document.querySelectorAll('a[href="/studio"][data-owner-only]').forEach(el => {
    delete el.dataset.ownerOnly; el.hidden = false;
  });
  document.querySelectorAll('.shell-menu-group').forEach(group => {
    const links = [...group.querySelectorAll('.shell-menu-group-links a')];
    if (links.length) group.hidden = links.every(a => a.hidden);
  });
  document.querySelectorAll('.app-tabs .nav-group-label').forEach(label => {
    let node = label.nextElementSibling;
    let visible = false;
    while (node && !node.classList.contains('nav-group-label')) {
      if (node.tagName === 'A' && !node.hidden) { visible = true; break; }
      node = node.nextElementSibling;
    }
    label.hidden = !visible;
    // 组内没有可见条目时，整个 section 一起收掉（审计 D9：非站长的
    // 「内测功能」空组之前只藏了标题，正文区域仍占 181px 高度）。
    label.closest('.nav-group')?.toggleAttribute('hidden', !visible);
  });
  // 「账号与管理」的空卡片判断改用 CSS :has()（见 mobile-fixes.css）。
  // 这里不能用 JS 判断：那些按钮由 shell.js 克隆生成，且 hidden 状态由
  // MutationObserver 异步同步 —— 本函数执行时它们往往还是全 hidden，
  // 会被误判成"没有可见项"，把整个模块隐藏掉，连站长的权限入口一起藏了。
  const impersonating = Boolean(currentAccount?.impersonation?.active);
  const banner = document.querySelector('#impersonation-banner');
  if (banner) banner.hidden = !impersonating;
  if (impersonating) document.querySelector('#impersonation-user-name').textContent = `${currentAccount.display_name}（${currentAccount.email}）`;
}

const formatDate = value => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '从未登录';

async function loadAdminUsers(query = '') {
  const overviewData = await readApiResponse(await fetch('/api/admin/overview'));
  const usersData = await readApiResponse(await fetch(`/api/admin/users?query=${encodeURIComponent(query)}`));
  const overview = overviewData.overview;
  const cards = [
    ['累计注册', overview.users], ['今日新增', overview.registered_today],
    ['近 7 天', overview.registered_7d], ['30 天活跃', overview.active_30d],
  ];
  document.querySelector('#admin-stats').innerHTML = cards.map(([label, value]) => `<article><span>${label}</span><strong>${number(value)}</strong></article>`).join('');
  const body = document.querySelector('#admin-users-list');
  body.innerHTML = usersData.users.map(user => `<tr data-user-row="${esc(user.id)}"><td><strong>${esc(user.display_name)}</strong><small>${esc(user.email)}</small></td><td>${esc(formatDate(user.created_at))}</td><td>${esc(formatDate(user.last_login_at))}</td><td><b>${number(user.balance)}</b></td><td>${number(user.completed_tasks)}</td><td><button type="button" data-view-user="${esc(user.id)}">详情</button></td></tr>`).join('') || '<tr><td colspan="6" class="admin-empty-row">没有找到用户</td></tr>';
  body.querySelectorAll('[data-view-user]').forEach(button => button.addEventListener('click', () => loadAdminUserDetail(button.dataset.viewUser)));
}

async function loadAdminTasks() {
  const data = await readApiResponse(await fetch('/api/admin/tasks?limit=100'));
  const body = document.querySelector('#admin-tasks-list');
  body.innerHTML = data.tasks.map(task => `<tr><td>${esc(task.type)}</td><td>${esc(task.lane)}</td><td><b>${esc(task.status)}</b></td><td>${esc(formatDate(task.created_at))}</td><td>${task.status === 'queued' || task.status === 'running' ? `<button type="button" data-refund-task="${esc(task.id)}">退款</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="admin-empty-row">暂无任务</td></tr>';
  body.querySelectorAll('[data-refund-task]').forEach(button => button.addEventListener('click', async () => {
    // 资金操作防连点：提交即禁用，成功后整表重渲染自然恢复，失败时还原按钮。
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = '退款中…';
    try {
      await readApiResponse(await fetch(`/api/admin/tasks/${encodeURIComponent(button.dataset.refundTask)}/refund`, { method: 'POST' }));
      await loadAdminTasks();
    } catch (error) {
      button.disabled = false;
      button.textContent = '退款';
      showToast(error.message, 'error');
    }
  }));
}

async function loadAdminUserDetail(userId) {
  const data = await readApiResponse(await fetch(`/api/admin/users/${encodeURIComponent(userId)}`));
  const user = data.user;
  document.querySelectorAll('[data-user-row]').forEach(row => row.classList.toggle('selected', row.dataset.userRow === userId));
  const transactions = user.transactions.map(item => `<li><span>${esc(formatDate(item.created_at))}</span><strong>${item.amount > 0 ? '+' : ''}${number(item.amount)} 分</strong><small>${esc(item.note || item.feature || item.kind)}</small></li>`).join('') || '<li class="empty">暂无积分记录</li>';
  document.querySelector('#admin-user-detail').innerHTML = `<div class="admin-detail-user"><span>${esc(user.display_name.slice(0, 1).toUpperCase())}</span><div><h3>${esc(user.display_name)}</h3><p>${esc(user.email)}</p></div></div><dl><div><dt>注册时间</dt><dd>${esc(formatDate(user.created_at))}</dd></div><div><dt>最后登录</dt><dd>${esc(formatDate(user.last_login_at))}</dd></div><div><dt>可用积分</dt><dd>${number(user.balance)}</dd></div><div><dt>完成任务</dt><dd>${number(user.usage.completed)}</dd></div></dl><div class="admin-balance-detail"><span>试用 ${number(user.trial_balance)}</span><span>赠送 ${number(user.bonus_balance)}</span><span>付费 ${number(user.paid_balance)}</span></div>${user.role === 'admin' ? '<p class="admin-owner-note">当前为管理员账号，不能切换。</p>' : `<button class="admin-switch-user" type="button" data-switch-user="${esc(user.id)}"><i data-lucide="arrow-right-left"></i>切换到该用户视角</button>`}<section class="admin-recent"><h4>最近积分记录</h4><ul>${transactions}</ul></section>`;
  document.querySelector('[data-switch-user]')?.addEventListener('click', event => switchToUser(event.currentTarget.dataset.switchUser));
  window.lucide?.createIcons();
}

async function openAdminUsers() {
  toggleSettingsMenu(false);
  adminUsersModal.hidden = false;
  try { await loadAdminUsers(); await loadAdminTasks(); } catch (error) { adminUsersModal.hidden = true; showToast(error.message, 'error'); }
}

async function switchToUser(userId) {
  if (!window.confirm('切换后将以该用户的积分和权限使用工作台。所有切换行为都会记录，是否继续？')) return;
  try {
    await prepareAccountChange();
    const data = await readApiResponse(await fetch('/api/admin/impersonate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: userId }) }));
    currentAccount = data.user;
    window.dispatchEvent(new Event('account-changed'));
    renderWallet(data.wallet);
    adminUsersModal.hidden = true;
    syncAdminVisibility();
    showToast(`已切换到 ${currentAccount.display_name} 的用户视角`);
  } catch (error) { showToast(error.message, 'error'); }
}

async function stopImpersonation() {
  try {
    await prepareAccountChange();
    const data = await readApiResponse(await fetch('/api/auth/stop-impersonation', { method: 'POST' }));
    currentAccount = data.user;
    window.dispatchEvent(new Event('account-changed'));
    renderWallet(data.wallet);
    syncAdminVisibility();
    showToast('已返回管理员账号');
  } catch (error) { showToast(error.message, 'error'); }
}

function syncMorningApiKey() {
  morningFrame?.contentWindow?.postMessage({
    type: 'shared-api-keys',
    serverManaged: true,
    useRealImage: true,
  }, window.location.origin);
}

function refreshConfigStatus() {
  const hasText = true;
  const hasImage = true;
  if (textConfigStatus) {
    textConfigStatus.textContent = '服务器托管';
    textConfigStatus.classList.toggle('ready', hasText);
  }
  if (imageConfigStatus) {
    imageConfigStatus.textContent = '服务器托管';
    imageConfigStatus.classList.toggle('ready', hasImage);
  }
  configDot?.classList.toggle('ready', hasText && hasImage);
  configDot?.classList.toggle('partial', hasText !== hasImage);
  document.querySelector('.api-live-dot')?.classList.toggle('offline', !currentAccount);
}

function showToast(message, type = 'success') {
  if (type === 'error' && window.TaskFailure?.shouldShow(message)) {
    window.TaskFailure.show(message);
    return;
  }
  const toast = document.createElement('div');
  toast.className = `app-toast ${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  toast.innerHTML = `<i data-lucide="${type === 'success' ? 'check-circle-2' : 'circle-alert'}"></i><span>${esc(message)}</span>`;
  document.body.appendChild(toast);
  window.lucide?.createIcons();
  requestAnimationFrame(() => toast.classList.add('visible'));
  // 错误提示留久一点：2.6 秒不够读完「请先选择1—8张参考图」这类句子，
  // 用户还没看清就消失，会反复点同一个按钮。
  setTimeout(() => { toast.classList.remove('visible'); setTimeout(() => toast.remove(), 220); }, type === 'error' ? 5200 : 2600);
}

async function readApiResponse(response, { promptAuth = false } = {}) {
  await window.AccountLifecycle.checkResponse(response);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if ([502, 503, 504].includes(response.status)) {
      throw new Error('AI 生成时间超过网关等待上限，任务可能仍在服务器继续执行。请先等待一分钟并刷新页面，避免重复提交。');
    }
    throw new Error(`服务器响应格式异常（HTTP ${response.status}，${contentType || '未知格式'}），请刷新页面后重试`);
  }
  const data = await response.json();
  window.PointsNotice?.fromResponse(response, data);
  const headerBalance = response.headers.get('X-Points-Balance');
  if (headerBalance !== null) setWalletBalance(Number(headerBalance));
  if (response.status === 401 && promptAuth) {
    // 全站强制登录：会话过期后任何 API 401 都整页回登录页，不给「先逛逛」绕过。
    // 只在顶层窗口跳，避免把 iframe 子页塞成登录页；/login 自身不跳防死循环。
    if (window.top === window && location.pathname !== '/login') {
      location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));
      throw new Error('登录状态已失效，请重新登录');
    }
    showAuth('登录后可继续操作，当前页面会保留。');
  }
  if (!response.ok) {
    // 422 校验错误的 detail 是 Pydantic 对象数组，直接塞进 Error 会显示 [object Object]。
    const detail = data.detail ?? data.message;
    const raw = typeof detail === 'string' ? detail
      : Array.isArray(detail) && detail[0]?.msg
        ? String(detail[0].msg).replace(/^Value error, /, '').replace(/String should have at least (\d+) characters/i, '长度至少需要 $1 位')
        : (detail && typeof detail === 'object' && (detail.message || detail.msg)) || '';
    throw new Error(raw || `请求失败（HTTP ${response.status}）`);
  }
  return data;
}

function setWalletBalance(balance) {
  if (balance === null || balance === undefined || String(balance).trim() === '' || !Number.isFinite(Number(balance))) return;
  currentWallet.balance = Number(balance);
  const top = document.querySelector('#wallet-balance');
  const modal = document.querySelector('#wallet-modal-balance');
  if (top) top.textContent = number(currentWallet.balance);
  if (modal) modal.textContent = number(currentWallet.balance);
}

function renderWallet(wallet = {}) {
  window.dispatchEvent(new Event('creator-account-changed'));
  currentWallet = { ...currentWallet, ...wallet };
  setWalletBalance(currentWallet.balance);
  document.querySelector('#wallet-trial').textContent = number(currentWallet.trial);
  document.querySelector('#wallet-bonus').textContent = number(currentWallet.bonus);
  document.querySelector('#wallet-paid').textContent = number(currentWallet.paid);
}

let authTrigger = null;
// 全站强制登录：落在 /login 的会话不允许关闭登录框（X 和「先逛逛」都失效）。
function isForceLogin() { return location.pathname === '/login'; }
function showAuth(reason = '') {
  if (currentAccount) return;
  if (authModal && authModal.hidden) {
    authTrigger = document.activeElement;
    const close=document.querySelector('#auth-close');
    // 原来无条件 close.hidden=false 会把 enforceLoginMode 隐藏的 X 又显示出来，
    // 用户点 X 就能关掉登录框绕过强制登录（手机/电脑端都中招）。
    if(close) close.hidden = isForceLogin();
    const browse=document.querySelector('#auth-browse');
    if(browse) browse.hidden = isForceLogin();
    for(const child of appShell?.children||[])if(!child.contains(authModal)&&child!==authModal)child.inert=true;
    authModal.hidden = false;
    document.body.classList.add('auth-open');
    // Keep the keyboard closed on touch devices until a field is chosen.
    authModal.querySelector('[data-auth-mode].active')?.focus({ preventScroll: true });
  }
  const prompt = document.querySelector('#auth-action-reason');
  prompt.textContent = typeof reason === 'string' ? reason : '';
  prompt.hidden = !prompt.textContent;
}

function hideAuth() {
  const wasOpen = authModal && !authModal.hidden;
  if (authModal) authModal.hidden = true;
  document.body.classList.remove('auth-open');
  for(const child of appShell?.children||[])child.inert=false;
  if (wasOpen) authTrigger?.focus({preventScroll:true});
  authTrigger = null;
}

function setAuthMode(mode) {
  const register = mode === 'register';
  const reset = mode === 'reset';
  window.AuthChallenge?.mode(mode);
  document.querySelectorAll('[data-auth-mode]').forEach(button => {
    button.classList.toggle('active', button.dataset.authMode === mode);
    button.setAttribute('aria-pressed', String(button.dataset.authMode === mode));
  });
  // 重置密码时隐藏登录/注册 tab，给一条「返回登录」的退路，避免停在既非登录也非注册的界面。
  document.querySelector('.auth-tabs').hidden = reset;
  const backLogin = document.querySelector('#auth-back-login');
  if (backLogin) backLogin.hidden = !reset;
  document.querySelector('#display-name-field').hidden = !register;
  // 旧版「昵称选填」折叠区的占位残留，昵称已改为置顶必填，永久隐藏。
  document.querySelector('#auth-optional').hidden = true;
  updateAuthNameCount();
  document.querySelector('#auth-email-code-field').hidden = !(register ? (!emailVerificationRequired ? false : !registrationToken) : reset);
  document.querySelector('#auth-title').textContent = reset ? '重置密码' : register ? '创建你的账号' : '欢迎回来';
  document.querySelector('#auth-description').textContent = reset ? '输入注册邮箱和验证码，设置一个新密码。' : register ? '注册后开始创作，体验贴图复刻、爆文转贴图和内容提取。' : '登录，继续你的创作。';
  const passwordLabel = document.querySelector('#auth-password-label');
  if (passwordLabel) passwordLabel.textContent = reset ? '新密码' : '密码';
  const forgotLink = document.querySelector('#auth-forgot-link');
  if (forgotLink) forgotLink.hidden = mode !== 'login';
  document.querySelector('#auth-submit').textContent = reset ? '重置密码' : register ? '注册并进入工作台' : '登录';
  document.querySelector('#auth-password').autocomplete = register || reset ? 'new-password' : 'current-password';
  document.querySelector('#auth-password').placeholder = reset ? '至少 8 位新密码' : '至少 8 位';
  document.querySelector('#auth-form').dataset.mode = mode;
  document.querySelector('#auth-error').hidden = true;
  document.querySelectorAll('#auth-form [aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
}

// 昵称按字素计数（emoji、组合字符算 1 个字），与后端 Intl.Segmenter 校验保持一致。
function authNameGraphemeCount(value) {
  try {
    const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
    return [...segmenter.segment(value)].length;
  } catch { return [...value].length; }
}
function updateAuthNameCount() {
  const input = document.querySelector('#auth-display-name');
  const counter = document.querySelector('#auth-name-count');
  if (!input || !counter) return;
  const count = authNameGraphemeCount(input.value.trim());
  counter.textContent = `${count}/10`;
  counter.classList.toggle('over', count > 10);
}
document.querySelector('#auth-display-name')?.addEventListener('input', updateAuthNameCount);

function validAuthNickname() {
  const input = document.querySelector('#auth-display-name');
  const nickname = input.value.trim();
  if (!nickname) { authError('请先给自己起个昵称。', input); return false; }
  if (authNameGraphemeCount(nickname) > 10) { authError('昵称最多 10 个字，请改短一些。', input); return false; }
  input.removeAttribute('aria-invalid'); return true;
}

function authError(message, input) {
  const error = document.querySelector('#auth-error');
  error.textContent = message; error.hidden = false;
  if (input) { input.setAttribute('aria-invalid', 'true'); input.focus({preventScroll:true}); input.scrollIntoView({block:'nearest'}); }
}
function validAuthEmail() {
  const email = document.querySelector('#auth-email');
  if (!email.value.trim()) { authError('请先输入邮箱地址。', email); return false; }
  if (!email.validity.valid) { authError('邮箱格式不正确，请检查后重试。', email); return false; }
  email.removeAttribute('aria-invalid'); return true;
}
document.querySelectorAll('#auth-form input').forEach(input => input.addEventListener('input', () => input.removeAttribute('aria-invalid')));
document.querySelector('#auth-email')?.addEventListener('input', () => { document.querySelector('#auth-code-status').textContent = ''; });

function dismissAuth() {
  if (isForceLogin()) return;  // 强制登录模式下 X / 先逛逛 / ESC 都不能关
  hideAuth();
}
document.querySelector('#auth-close')?.addEventListener('click', dismissAuth);
document.querySelector('#auth-browse')?.addEventListener('click', dismissAuth);

document.querySelectorAll('[data-auth-mode]').forEach(button => button.addEventListener('click', () => setAuthMode(button.dataset.authMode)));

document.querySelector('#auth-forgot-link')?.addEventListener('click', () => {
  setAuthMode('reset');
  document.querySelector('#auth-email')?.focus({preventScroll: true});
});
document.querySelector('#auth-back-login')?.addEventListener('click', () => {
  setAuthMode('login');
  document.querySelector('#auth-password')?.focus({preventScroll: true});
});

document.querySelector('#auth-send-code')?.addEventListener('click', async event => {
  const button = event.currentTarget;
  const error = document.querySelector('#auth-error');
  error.hidden = true;
  if (!validAuthEmail()) return;
  const sentEmail = document.querySelector('#auth-email').value.trim();
  const resetMode = (document.querySelector('#auth-form').dataset.mode || 'login') === 'reset';
  button.disabled = true;
  try {
    const challenge = await window.AuthChallenge?.getToken(resetMode ? 'reset_email' : 'register_email');
    const response = await fetch(resetMode ? '/api/auth/reset-code' : '/api/auth/email-code', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: sentEmail, ...(challenge ? {turnstile_token: challenge} : {}) }),
    });
    await readApiResponse(response);
    document.querySelector('#auth-code-status').textContent = resetMode
      ? `如果该邮箱已注册，重置验证码将发送至 ${sentEmail}，请检查收件箱和垃圾邮件。`
      : `如果该邮箱可用于注册，验证码将发送至 ${sentEmail}，请检查收件箱和垃圾邮件。`;
    let seconds = 60;
    button.textContent = `${seconds} 秒后重发`;
    const cooldown = setInterval(() => {
      seconds -= 1;
      button.textContent = seconds > 0 ? `${seconds} 秒后重发` : '重新发送';
      if (seconds <= 0) { clearInterval(cooldown); button.disabled = false; }
    }, 1000);
  } catch (exception) {
    error.textContent = exception instanceof TypeError ? '网络连接异常，请检查网络后重试。' : exception.message;
    error.hidden = false;
    button.disabled = false;
  } finally { window.AuthChallenge?.reset(); }
});

document.querySelector('#auth-password-toggle')?.addEventListener('click', event => {
  const input = document.querySelector('#auth-password');
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  event.currentTarget.textContent = visible ? '隐藏' : '显示';
  event.currentTarget.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
  event.currentTarget.setAttribute('aria-pressed', String(visible));
});
authModal?.addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); dismissAuth(); return; }
  if (event.key !== 'Tab') return;
  const controls = [...authModal.querySelectorAll('a[href], summary, button:not(:disabled), input:not(:disabled)')].filter(el => el.getClientRects().length);
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
});

document.querySelector('#auth-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const mode = event.currentTarget.dataset.mode || 'login';
  const submit = document.querySelector('#auth-submit');
  const error = document.querySelector('#auth-error');
  error.hidden = true;
  if (mode === 'register' && !validAuthNickname()) return;
  if (!validAuthEmail()) return;
  const password = document.querySelector('#auth-password');
  if (!password.value || (mode === 'register' && password.value.length < 8)) { authError(mode === 'register' ? '密码至少需要 8 位，请检查后重试。' : '请输入密码。', password); return; }
  const code = document.querySelector('#auth-email-code');
  if (mode === 'register' && emailVerificationRequired && !registrationToken && !/^\d{6}$/.test(code.value.trim())) {
    authError('请输入邮箱收到的 6 位验证码。', code); return;
  }
  if (mode === 'reset') {
    if (!/^\d{6}$/.test(code.value.trim())) { authError('请输入邮箱收到的 6 位验证码。', code); return; }
    if (password.value.length < 8) { authError('新密码至少需要 8 位，请检查后重试。', password); return; }
    const finishReset = beginButton(submit, '正在重置…');
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: document.querySelector('#auth-email').value.trim(),
          email_code: code.value.trim(),
          password: password.value,
        }),
      });
      await readApiResponse(response);
      // 重置成功不自动登录（后端不下发会话 cookie），清空表单回到登录页。
      password.value = '';
      code.value = '';
      hideAuth();
      showToast('密码已重置，用新密码登录吧。');
      setAuthMode('login');
    } catch (exception) {
      error.textContent = exception instanceof TypeError ? '网络连接异常，请检查网络后重试。' : exception.message;
      error.hidden = false;
    } finally { finishReset(); }
    return;
  }
  const finish = beginButton(submit, mode === 'register' ? '正在注册…' : '正在登录…');
  try {
    const challenge = mode === 'register' ? await window.AuthChallenge?.getToken('register') : '';
    const response = await fetch(`/api/auth/${mode}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.querySelector('#auth-email').value.trim(),
        password: document.querySelector('#auth-password').value,
        display_name: document.querySelector('#auth-display-name').value.trim(),
        ...(mode === 'register' ? {agent: (() => { try { return localStorage.getItem(agentCodeKey) || ''; } catch { return ''; } })(), behavior_visitor: (() => { try { return sessionStorage.getItem('behavior-visitor') || ''; } catch { return ''; } })(), ref: pendingInviteCode(), email_code: document.querySelector('#auth-email-code').value.trim(), hp: document.querySelector('#auth-hp')?.value || '', ...(registrationToken ? {registration_token: registrationToken} : {})} : {}),
        ...(challenge ? {turnstile_token: challenge} : {}),
      }),
    });
    const data = await readApiResponse(response);
    ++accountReadSequence;
    currentAccount = data.user;
    window.dispatchEvent(new Event('account-changed'));
    syncAdminVisibility();
    renderWallet(data.wallet);
    hideAuth();
    document.querySelector('#wallet-user-line').textContent = `${currentAccount.display_name} · ${currentAccount.email}`;
    document.querySelector('.api-live-dot')?.classList.remove('offline');
    registrationToken = '';
    rememberInviteCode('');
    if (mode === 'register') { try { localStorage.removeItem(agentCodeKey); } catch {} }
    showToast(data.agent_attribution === 'error' ? '注册成功，推广归属未记录，请联系管理员核对。' : inviteToast(mode, data.referral));
    // 新注册的人是活动最强的传播源：当场把邀请码摆到他面前，而不是等他去翻设置。
    if (mode === 'register') { window.trackWorkbenchBehavior?.('register_success'); }
  } catch (exception) {
    error.textContent = exception instanceof TypeError ? '网络连接异常，请检查网络后重试。' : exception.message;
    error.hidden = false;
  } finally { finish(); window.AuthChallenge?.reset(); }
});

// ---- 拉新活动：邀请码 ----

const INVITE_CODE_KEY = 'universe-invite-code';

function normalizeInviteCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

function rememberInviteCode(code) {
  try {
    if (code) localStorage.setItem(INVITE_CODE_KEY, code);
    else localStorage.removeItem(INVITE_CODE_KEY);
  } catch { /* 隐私模式下 localStorage 会抛错，邀请码只是便利功能 */ }
}

function pendingInviteCode() {
  // URL 上的 ?ref= 优先，其次是上次点进来时记住的那一个。
  const fromUrl = new URLSearchParams(location.search).get('ref');
  if (fromUrl) { const code = normalizeInviteCode(fromUrl); rememberInviteCode(code); return code; }
  try { return normalizeInviteCode(localStorage.getItem(INVITE_CODE_KEY)); } catch { return ''; }
}

// 邀请链接（?ref=）进来就先记下来：注册表单已经没有手填邀请码的入口，
// 归属全靠这里预存 + 提交时 pendingInviteCode() 回读，邀请关系照旧能绑定。
(function seedInviteCode() { pendingInviteCode(); })();

/* 全站强制登录门禁会把 /?agent=xxx&ref=yyy 整页 302 到 /login?next=<编码后的原地址>，
   落地 /login 时 location.search 里只有 next，没有直接的 agent/ref。
   若不从 next 里解出来补种，syncPhoneLoginHref 拼出的手机号登录链接就是裸的，
   Authing 回调建号时拿不到归属，代理/邀请人一个都绑不上。 */
(function seedAttributionFromNext() {
  if (location.pathname !== '/login') return;
  let raw = '';
  try { raw = new URLSearchParams(location.search).get('next') || ''; } catch { return; }
  if (!raw.startsWith('/') || raw.startsWith('//')) return;
  let target;
  try { target = new URL(raw, location.origin); } catch { return; }
  if (target.origin !== location.origin) return;  // 防开放跳转，只认本站相对路径
  const nextAgent = target.searchParams.get('agent');
  if (nextAgent && /^[A-F0-9]{24}$/.test(nextAgent)) {
    try { localStorage.setItem(agentCodeKey, nextAgent); } catch {}
  }
  const nextRef = target.searchParams.get('ref');
  if (nextRef) rememberInviteCode(normalizeInviteCode(nextRef));
})();

/* 手机号登录是整页跳转到 Authing，注册归属必须在跳转前拼进链接，
   回调建号时才绑得上邀请关系（后端从 Redis 记录里取，见 authing_oidc.py）。 */
(function syncPhoneLoginHref() {
  const link = document.querySelector('.auth-phone-login');
  if (!link) return;
  const params = new URLSearchParams();
  const ref = pendingInviteCode();
  if (ref) params.set('ref', ref);
  let agent = '';
  try { agent = localStorage.getItem(agentCodeKey) || ''; } catch {}
  if (agent) params.set('agent', agent);
  try {
    const visitor = sessionStorage.getItem('behavior-visitor') || '';
    if (/^[a-f0-9]{32}$/.test(visitor)) params.set('visitor', visitor);
  } catch {}
  if (params.size) link.href = '/api/auth/authing/login?' + params.toString();
  link.addEventListener('click', () => {
    try {
      // 全站强制登录：从 /login 发起手机号登录时，记住 ?next= 的真实目标，
      // 回调落地首页后 resumePhoneLogin 直接回到那里，而不是又弹回登录页。
      let returnPath = location.pathname + location.search + location.hash;
      if (location.pathname === '/login') {
        const raw = new URLSearchParams(location.search).get('next') || '/';
        returnPath = (raw.startsWith('/') && !raw.startsWith('//')) ? raw : '/';
      }
      sessionStorage.setItem('universe.authing-return', JSON.stringify({
        path: returnPath,
        expires: Date.now() + 10 * 60 * 1000,
      }));
    } catch {}
  });
})();

// Authing already returns to the homepage. Resume the route in the originating tab.
function resumePhoneLogin(error = '') {
  if (location.pathname !== '/') return;
  try {
    const key = 'universe.authing-return';
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    sessionStorage.removeItem(key);
    if (!saved || saved.expires < Date.now() || !saved.path.startsWith('/')) return;
    const target = new URL(saved.path, location.origin);
    if (target.origin !== location.origin) return;
    if (error === 'authing') target.searchParams.set('auth_error', error);
    if (target.href === location.href) return;
    location.replace(target.href);
    return true;
  } catch {}
}

function inviteToast(mode, referral) {
  if (mode !== 'register' || !referral || referral.status !== 'bound') {
    return mode === 'register' ? '账号创建成功' : '登录成功';
  }
  return '账号创建成功，邀请关系已绑定';
}

let walletTransactions = [];
let walletFilter = 'all';

function transactionKind(item) {
  const kind = String(item.kind || '').toLowerCase();
  if (kind === 'recharge') return 'recharge';
  if (kind === 'refund') return 'refund';
  if (kind === 'consume') return 'consume';
  return item.amount > 0 ? 'recharge' : 'consume';
}

function alipayOrderNo(item) {
  const ref = String(item.request_id || '');
  const match = ref.match(/^alipay(?:-refund)?:([^:]+)/);
  return match ? match[1] : '';
}

function paintTransactions() {
  const root = document.querySelector('#wallet-transactions');
  if (!root) return;
  const list = walletFilter === 'all'
    ? walletTransactions
    : walletTransactions.filter(item => transactionKind(item) === walletFilter);
  if (!list.length) {
    root.innerHTML = `<p>${walletTransactions.length ? '该分类暂无记录' : '暂无积分记录'}</p>`;
    return;
  }
  root.innerHTML = list.map(item => {
    const orderNo = alipayOrderNo(item);
    const orderLine = orderNo ? `<span class="tx-order">订单 ${esc(orderNo)}</span>` : '';
    return `<article><span class="transaction-icon ${item.amount > 0 ? 'in' : 'out'}"><i data-lucide="${item.amount > 0 ? 'plus' : 'sparkles'}"></i></span><div><strong>${esc(item.feature || item.note || (item.amount > 0 ? '积分充值' : '功能消费'))}</strong><small>${esc(item.note || item.source)} · ${new Date(item.created_at).toLocaleString('zh-CN')}</small>${orderLine}</div><b class="${item.amount > 0 ? 'in' : 'out'}">${item.amount > 0 ? '+' : ''}${number(item.amount)}</b></article>`;
  }).join('');
  window.lucide?.createIcons();
}

function renderTransactions(items = []) {
  walletTransactions = Array.isArray(items) ? items : [];
  paintTransactions();
}

document.querySelector('#wallet-filters')?.addEventListener('click', event => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  walletFilter = button.dataset.filter;
  document.querySelectorAll('#wallet-filters button').forEach(node => node.classList.toggle('active', node === button));
  paintTransactions();
});

async function refreshWallet(open = false) {
  if (!currentAccount) return;
  const response = await fetch('/api/wallet');
  const data = await readApiResponse(response);
  renderWallet(data.wallet);
  renderTransactions(data.transactions);
  if (open) walletModal.hidden = false;
}

async function openWallet() {
  toggleSettingsMenu(false);
  if (!currentAccount) { showAuth(true); return; }
  try {
    await refreshWallet(true);
    const isOwnerAdmin = currentAccount?.role === 'admin' && currentAccount?.email?.toLowerCase() === 'gelen5@163.com';
    if (isOwnerAdmin) {
      document.querySelector('#admin-recharge-panel').hidden = false;
      await searchAdminUsers();
    }
    // 邀请好友入口已下掉，不再加载邀请面板。
  } catch (error) { showToast(error.message, 'error'); }
}

async function searchAdminUsers() {
  if (currentAccount?.role !== 'admin') return;
  const query = encodeURIComponent(document.querySelector('#admin-user-query').value.trim());
  const response = await fetch(`/api/admin/users?query=${query}`);
  const data = await readApiResponse(response);
  const root = document.querySelector('#admin-user-results');
  root.innerHTML = data.users.map(user => `<button type="button" data-admin-user="${esc(user.id)}" data-admin-name="${esc(user.display_name)}" data-admin-email="${esc(user.email)}"><span><strong>${esc(user.display_name)}</strong><small>${esc(user.email)}</small></span><b>${number(user.balance)} 分</b></button>`).join('') || '<p>没有找到用户</p>';
  root.querySelectorAll('[data-admin-user]').forEach(button => button.addEventListener('click', () => {
    document.querySelector('#admin-user-id').value = button.dataset.adminUser;
    document.querySelector('#admin-selected-user').textContent = `正在给 ${button.dataset.adminName}（${button.dataset.adminEmail}）充值`;
    document.querySelector('#admin-recharge-form').hidden = false;
  }));
}

document.querySelector('#admin-user-query')?.addEventListener('input', () => {
  clearTimeout(window.adminSearchTimer);
  window.adminSearchTimer = setTimeout(searchAdminUsers, 250);
});

document.querySelector('#admin-recharge-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  const finish = beginButton(button, '正在充值…');
  try {
    const response = await fetch('/api/admin/recharge', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: document.querySelector('#admin-user-id').value,
        points: Number(document.querySelector('#admin-points').value),
        bucket: document.querySelector('#admin-bucket').value,
        note: document.querySelector('#admin-note').value.trim(),
      }),
    });
    await readApiResponse(response);
    showToast('积分充值成功');
    document.querySelector('#admin-note').value = '';
    await searchAdminUsers();
    await refreshWallet();
  } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
});

walletSettingsButton?.addEventListener('click', () => { window.location.href = '/wallet'; });
ownerCenterButton?.addEventListener('click', () => { window.location.href = '/owner-dashboard'; });
billSettingsButton?.addEventListener('click', () => { window.location.href = '/bill'; });
document.querySelector('#wallet-chip')?.addEventListener('click', openWallet);
document.querySelector('#wallet-close')?.addEventListener('click', () => { walletModal.hidden = true; });
document.querySelector('#wallet-refresh')?.addEventListener('click', () => refreshWallet());
walletModal?.addEventListener('click', event => { if (event.target === walletModal) walletModal.hidden = true; });
async function prepareAccountChange() {
  const pending = [];
  window.dispatchEvent(new CustomEvent('before-account-change', { detail: { pending } }));
  await Promise.all(pending);
}

logoutButton?.addEventListener('click', async () => {
  if (!currentAccount) { toggleSettingsMenu(false); showAuth(true); return; }
  try {
    await prepareAccountChange();
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    // A previous server release can answer 401 when this session has already
    // expired. That is an unauthenticated state, not a failed logout.
    if (!response.ok && response.status !== 401) throw new Error('退出未确认，请稍后重试');
  } catch (error) { showToast(error.message, 'error'); return; }
  currentAccount = null;
  window.dispatchEvent(new Event('account-changed'));
  syncAdminVisibility();
  renderWallet({ balance: 0, trial: 0, bonus: 0, paid: 0 });
  walletModal.hidden = true;
  hideAuth();
  // 全站强制登录：退出后必须整页回登录页。只 hideAuth 会停留在 SPA 当前视图，
  // 之后切 tab 走前端路由不重新请求 HTML，后端门禁拦不到，看起来像没强制。
  if (location.pathname !== '/login') location.replace('/login');
});
// 手机端「我的」里的账号行：复用同一条退出 / 登录逻辑，不另写一套状态处理。
document.querySelector('#my-session-button')?.addEventListener('click', () => { logoutButton?.click(); });

async function loadAccount() {
  const sequence = ++accountReadSequence;
  try {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    if (sequence !== accountReadSequence) return;
    if (!response.ok) {
      if (response.status === 401) {
        currentAccount = null;
        window.dispatchEvent(new Event('account-changed'));
        syncAdminVisibility();
        renderWallet({ balance: 0, trial: 0, bonus: 0, paid: 0 });
        // 全站强制登录：能打开非 /login 页面说明进入时是登录态，此刻 401 是
        // 会话过期。整页跳登录页（带 next），不能只弹框让用户「先逛逛」绕过。
        // /login 自身的 401 是预期的，交给 enforceLoginMode 弹框，避免自跳死循环。
        if (location.pathname !== '/login') {
          const next = location.pathname + location.search;
          location.replace('/login?next=' + encodeURIComponent(next));
          return;
        }
      }
      return;
    }
    const data = await readApiResponse(response);
    if (sequence !== accountReadSequence) return;
    currentAccount = data.user;
    if (currentAccount && resumePhoneLogin()) return;
    const frame = document.querySelector('#ops-tools-frame');
    if (frame?.contentWindow) frame.contentWindow.postMessage({type:'creator-account', authenticated:true}, location.origin);
    if (currentAccount) hideAuth();
    window.dispatchEvent(new Event('account-changed'));
    syncAdminVisibility();
    renderWallet(data.wallet);
    document.querySelector('#wallet-user-line').textContent = `${currentAccount.display_name} · ${currentAccount.email}`;
    document.querySelector('.api-live-dot')?.classList.remove('offline');
  } catch { /* Allow browsing if the account service is unavailable. */ }
  finally { resolveInitialAccount(); }
}

function toggleSettingsMenu(force) {
  const next = typeof force === 'boolean' ? force : settingsMenu.hidden;
  settingsMenu.hidden = !next;
  settingsButton?.setAttribute('aria-expanded', String(next));
}

async function openApiSettings() {
  if (apiSettingsButton?.hidden) return;
  toggleSettingsMenu(false);
  try {
    const data = await readApiResponse(await fetch('/api/admin/provider-settings'));
    const settings = data.settings || {};
    sharedTextKeyInput.value = '';
    sharedImageKeyInput.value = '';
    // 不回填任何写死的默认地址：曾经空值会填上 huoxingapi.com 这类过期中转，
    // 保存一次就把线上真实的 base_url 覆盖掉，全站模型同时连不上。
    sharedTextBaseUrlInput.value = settings.text_base_url || '';
    sharedImageBaseUrlInput.value = settings.image_base_url || '';
    sharedTextModelInput.value = settings.text_model || '';
    sharedImageModelInput.value = settings.image_model || '';
    textConfigStatus.textContent = settings.text_configured ? '已配置' : '未配置';
    imageConfigStatus.textContent = settings.image_configured ? '已配置' : '未配置';
    textConfigStatus.classList.toggle('ready', Boolean(settings.text_configured));
    imageConfigStatus.classList.toggle('ready', Boolean(settings.image_configured));
    apiSettingsModal.hidden = false;
    sharedTextKeyInput.focus();
  } catch (error) { showToast(error.message, 'error'); }
}

function closeApiSettings() {
  apiSettingsModal.hidden = true;
}

async function saveApiSettings() {
  try {
    const response = await fetch('/api/admin/provider-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      text_api_key: cleanApiKey(sharedTextKeyInput.value), image_api_key: cleanApiKey(sharedImageKeyInput.value),
      text_base_url: sharedTextBaseUrlInput.value.trim(), image_base_url: sharedImageBaseUrlInput.value.trim(),
      text_model: sharedTextModelInput.value.trim(), image_model: sharedImageModelInput.value.trim(),
    }) });
    await readApiResponse(response);
    closeApiSettings();
    showToast('API 配置已安全保存到服务器');
  } catch (error) { showToast(error.message, 'error'); }
}

settingsButton?.addEventListener('click', async (event) => {
  event.stopPropagation();
  if (!apiSettingsButton?.hidden) {
    await openApiSettings();
    return;
  }
  openWallet();
});
apiSettingsButton?.addEventListener('click', openApiSettings);
document.querySelector('#admin-users-close')?.addEventListener('click', () => { adminUsersModal.hidden = true; });
document.querySelector('#admin-users-refresh')?.addEventListener('click', () => loadAdminUsers(document.querySelector('#admin-users-search').value.trim()));
document.querySelector('#admin-users-search')?.addEventListener('input', event => { clearTimeout(window.adminUsersTimer); window.adminUsersTimer = setTimeout(() => loadAdminUsers(event.target.value.trim()), 250); });
document.querySelector('#admin-tasks-refresh')?.addEventListener('click', () => loadAdminTasks().catch(error => showToast(error.message, 'error')));
document.querySelector('#stop-impersonation')?.addEventListener('click', stopImpersonation);
document.querySelector('#api-settings-close')?.addEventListener('click', closeApiSettings);
document.querySelector('#api-settings-save')?.addEventListener('click', saveApiSettings);
function modalApiPayload() {
  return {
    textApiKey: cleanApiKey(sharedTextKeyInput.value),
    imageApiKey: cleanApiKey(sharedImageKeyInput.value),
    textBaseUrl: sharedTextBaseUrlInput.value.trim(),
    imageBaseUrl: sharedImageBaseUrlInput.value.trim(),
    textModel: sharedTextModelInput.value.trim(),
    imageModel: sharedImageModelInput.value.trim(),
  };
}

async function testProvider(kind, button) {
  const original = button.innerHTML;
  button.disabled = true;
  button.textContent = '正在测试…';
  try {
    const response = await fetch('/api/providers/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) });
    const data = await readApiResponse(response);
    const target = kind === 'text' ? textConfigStatus : imageConfigStatus;
    target.textContent = '连接成功';
    target.classList.add('ready');
    showToast(data.message || `${kind === 'text' ? '文字' : '图片'}连接成功`);
  } catch (error) {
    const target = kind === 'text' ? textConfigStatus : imageConfigStatus;
    target.textContent = '连接失败';
    target.classList.remove('ready');
    showToast(error.message, 'error');
  } finally {
    button.disabled = false;
    button.innerHTML = original;
    window.lucide?.createIcons();
  }
}

document.querySelector('#test-text-provider')?.addEventListener('click', event => testProvider('text', event.currentTarget));
document.querySelector('#test-image-provider')?.addEventListener('click', event => testProvider('image', event.currentTarget));
apiSettingsModal?.addEventListener('click', (event) => {
  if (event.target === apiSettingsModal) closeApiSettings();
});
document.addEventListener('click', (event) => {
  if (!event.target.closest?.('.menu-wrap')) toggleSettingsMenu(false);
});
morningFrame?.addEventListener('load', syncMorningApiKey);

function scoreState(score) { return Number(score) < 45 ? ['偏低', 'low'] : Number(score) < 70 ? ['中等', 'mid'] : ['较好', 'good']; }

function renderWorks(works) {
  if (!works?.length) return '<p class="evidence-footnote">近 7 天暂未获取到作品数据。</p>';
  const rows = works.slice(0, 5).map((work) => {
    const title = work['标题'] || work.title || '未命名作品';
    const url = safeUrl(work.workUrl || work.url || work.link);
    const titleHtml = url
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`
      : `<span title="接口未返回文章链接">${esc(title)}</span>`;
    return `<tr><td>${titleHtml}</td><td>${esc(work['发布时间'] || work.publishTime || '暂无')}</td><td>${number(work['阅读数'])}</td><td>${number(work['在看数'])}</td><td>${number(work['评论数'])}</td><td>${number(work['点赞数'])}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>标题</th><th>发布时间</th><th>阅读数</th><th>在看数</th><th>评论数</th><th>点赞数</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderLenses(dimensions) {
  const classes = ['', 'sage', 'orange', 'red'];
  return (dimensions || []).map((item, index) => {
    const [label, state] = scoreState(item.score);
    return `<article class="lens ${classes[index] || ''}"><span class="lens-index">0${index + 1}</span><h3>${esc(item.name)}</h3><span class="lens-score">${one(item.score)}<small> / 100</small></span><span class="lens-status ${state}">${label}</span><p>${esc(item.description)}</p></article>`;
  }).join('');
}

function renderRoute(recommendations) {
  const items = (recommendations || []).slice(0, 5);
  const periods = ['第 1 周 · 建立基线', '第 1–2 周 · 提升互动', '第 2 周 · 收窄定位', '第 2–3 周 · 优化标题', '第 4 周 · 复盘迭代'];
  return items.map((item, index) => `<article class="route-item"><span class="route-number">${String(index + 1).padStart(2, '0')}</span><div class="route-copy"><div class="route-kicker">${esc(periods[index] || '持续执行')} · ${esc(item.priority || '重点')}</div><h3>${esc(item.title)}</h3><p class="route-evidence"><b>当前问题：</b>${esc(item.evidence || '根据当前账号数据制定执行动作。')}</p><p class="route-action"><b>执行动作：</b>${esc(item.action)}</p></div><div class="route-target"><strong>成功信号</strong>${esc(item.target)}</div></article>`).join('');
}

function renderTakeaways(items, emptyText) {
  const list = (items || []).map((item) => `<li>${esc(item)}</li>`).join('');
  return list || `<li>${esc(emptyText)}</li>`;
}

function renderBenchmarks(accounts) {
  return (accounts || []).map((account, index) => {
    const name = account['账号名称'] || account.name || '未命名账号';
    const id = account['账号ID'] || account.id || '';
    const url = account['账号链接'] || `https://open.weixin.qq.com/qr/code?username=${encodeURIComponent(id)}`;
    return `<a class="benchmark-item" href="${esc(safeUrl(url))}" target="_blank" rel="noreferrer"><span class="benchmark-index">0${index + 1}</span><span><strong>${esc(name)}</strong><small>${esc(id || '同赛道样本')}</small></span><span class="benchmark-arrow">↗</span></a>`;
  }).join('');
}

function renderReport(report, activate = true) {
  const header = report.header || {};
  const scores = report.scores || {};
  const insight = report.web_insights || {};
  const diagnosis = insight.diagnosis || {};
  const dimensions = insight.dimensions || [];
  const weakest = [...dimensions].sort((a, b) => a.score - b.score)[0];
  const score = Number(scores['综合评分'] || 0);
  const subtitle = header['账号简介'] || '接口暂未返回账号简介';
  document.querySelector('#report-id').textContent = `${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${String(header['账号ID'] || '').slice(-4)}`;
  document.querySelector('#hero-score').textContent = one(score);
  document.querySelector('#hero-score-line').style.setProperty('--score', `${Math.max(0, Math.min(100, score))}%`);
  const industryOverall = scores['行业对标']?.['综合评分']?.['行业均值'] || '行业均值暂缺';
  document.querySelector('#hero-compare').textContent = `行业均值 ${industryOverall}`;
  document.querySelector('#quote-copy').textContent = diagnosis.headline || insight.verdict || '先把数据做成连续样本，再判断长期方向。';
  document.querySelector('#diagnosis-title').textContent = diagnosis.headline || insight.verdict || '暂未形成诊断结论。';
  document.querySelector('#diagnosis-copy').textContent = diagnosis.evidence || insight.summary || `${weakest ? `${weakest.name}是当前最低分维度。` : ''}以上判断来自近期作品和账号数据。`;
  document.querySelector('#positioning-title').textContent = '优先行动';
  document.querySelector('#positioning-copy').textContent = diagnosis.action || insight.overview_judgment || `${subtitle} 当前需要继续用作品数据验证定位。`;
  document.querySelector('#overview-judgment').textContent = insight.overview_judgment || insight.summary || '暂未形成足够数据结论。';
  document.querySelector('#sample-size').textContent = number(insight.sample_size);
  document.querySelector('#avg-read').textContent = number(insight.avg_read);
  document.querySelector('#interaction-rate').textContent = `${one(insight.interaction_rate)}%`;
  document.querySelector('#profile-description').textContent = subtitle;
  document.querySelector('#profile-type').textContent = header['账号类型'] || header['认证信息'] || '未知';
  document.querySelector('#profile-frequency').textContent = scores['行业对标']?.['更新频率']?.['本账号'] || `${number(insight.sample_size)}篇/近期`;
  document.querySelector('#profile-confidence').textContent = insight.confidence || '低';
  document.querySelector('#benchmark-intro').textContent = `${header['账号名'] || '当前账号'}的对标重点不是照搬内容，而是比较相似账号的选题结构、标题方式和更新机制。`;
  document.querySelector('#lens-grid').innerHTML = renderLenses(dimensions);
  document.querySelector('#works-table').innerHTML = renderWorks(report.works);
  document.querySelector('#route-list').innerHTML = renderRoute(insight.recommendations);
  document.querySelector('#benchmark-list').innerHTML = renderBenchmarks(report.similar_accounts);
  document.querySelector('#strength-list').innerHTML = renderTakeaways(insight.strengths, '当前样本不足，暂未提炼优势。');
  document.querySelector('#weakness-list').innerHTML = renderTakeaways(insight.weaknesses, '当前样本不足，暂未提炼短板。');
  if (activate) setActiveView('report');
  appShell?.classList.remove('landing');
  appShell?.classList.add('has-report');
  document.title = `${header['账号名'] || '公众号'} · 诊断报告`;
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  button.querySelector('span').textContent = '…';
  try {
    const data = await submitQueuedTask('diagnose', { account_name: input.value.trim() });
    renderReport(data.report);
    reportRoot.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    showToast(error.message, 'error');
  } finally { button.disabled = false; button.querySelector('span').textContent = '↗'; }
});

downloadButton?.addEventListener('click', () => window.print());

const homePage = document.querySelector('#home');
const diagnosePage = document.querySelector('#diagnose');
function newIdempotencyKey() { return globalThis.crypto?.randomUUID?.() || `workbench-${Date.now()}-${Math.random().toString(16).slice(2)}`; }

async function postCreator(path, payload, signal, onAccepted) {
  const taskTypes = {
    '/api/xiaohongshu/package': 'xiaohongshu',
    '/api/tie-tu/plan': 'tie_tu',
    '/api/hit-detector/analyze': 'hit_detect',
    '/api/hit-detector/rewrite': 'hit_rewrite',
    '/api/creator-tools/image': 'creator_image',
  };
  if (taskTypes[path]) {
    const taskPayload = path === '/api/xiaohongshu/package' ? { topic: payload.topic, account: payload.account, audience: payload.audience, goal: payload.goal, evidence: payload.evidence, content_type: payload.contentType }
      : path === '/api/tie-tu/plan' ? { industry: payload.industry, topic: payload.topic, title: payload.title || '', content_type: payload.contentType || null, image_count: payload.imageCount, style: payload.style, audience: payload.audience, portrait_mode: payload.portraitMode, requirements: payload.requirements || '', portrait_consistency: payload.portraitConsistency || 'same', image_text_mode: payload.imageTextMode || 'auto' }
      : path === '/api/hit-detector/analyze' ? { title: payload.title, body: payload.body, track: payload.track, fans: payload.fans, open_rate: payload.openRate }
      : path === '/api/hit-detector/rewrite' ? { title: payload.title, body: payload.body, detector_result: payload.detectorResult }
      : { tool: payload.tool, session_id: payload.sessionId, card: payload.card, style: payload.style };
    return submitQueuedTask(taskTypes[path], taskPayload, signal, onAccepted);
  }
  // 长任务一律走 /api/tasks 或 /api/viral-remix/analysis 的「提交 + 轮询」，
  // 这里不再给任何接口挂 285 秒硬超时：移动网络会把长连接的响应吞掉，
  // 用户只会看到 “signal timed out”，看不出服务端其实已经结束。
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...sharedApiPayload(), ...payload }),
    signal,
  });
  return readApiResponse(response, {promptAuth: true});
}

async function submitQueuedTask(type, payload, signal, onAccepted) {
  const accepted = await readApiResponse(await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, idempotency_key: newIdempotencyKey(), payload }), signal }), {promptAuth: true});
  const jobId = accepted.job?.id;
  if (!jobId) throw new Error('任务未返回编号');
  onAccepted?.(accepted.job);
  const cancel = () => fetch(`/api/tasks/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }).catch(() => undefined);
  signal?.addEventListener('abort', cancel, { once: true });
  while (true) {
    try {
      await new Promise(resolve => setTimeout(resolve, 700));
      const state = await readApiResponse(await fetch(`/api/tasks/${encodeURIComponent(jobId)}`, { signal }));
      onAccepted?.(state.job);
      if (state.job.status === 'succeeded') return state.job.result;
      if (['failed', 'canceled'].includes(state.job.status)) throw new Error(state.job.error || '任务未完成');
    } finally {
      if (signal?.aborted) cancel();
    }
  }
}

function beginButton(button, label) {
  const original = button.innerHTML;
  const started = performance.now();
  if(button.nextElementSibling?.classList.contains('wait-elapsed'))button.nextElementSibling.remove();
  button.disabled = true;
  const status = document.createElement('p');status.className='wait-elapsed';status.setAttribute('role','status');
  button.after(status);
  const paint=()=>{const seconds=Math.floor((performance.now()-started)/1000);const time=`${Math.floor(seconds/60)}分${String(seconds%60).padStart(2,'0')}秒`;/* 转圈后面的空格是给普通 button 的间距；flex 按钮会忽略纯空白文本节点，仍然吃 gap */button.innerHTML=`<span class="button-spinner"></span> ${esc(label)} · ${time}`;status.textContent=label.includes('拆解') ? `已等待 ${time} · 参考范围1—4分钟，含视觉分析、方案组织及必要的数据核实。${seconds>180?'耗时偏长，请勿重复提交。':''}` : `已等待 ${time}${label.includes('原创图')?' · 图片一般每张约30—120秒，多张按顺序处理。':''}`;};
  paint();const timer=setInterval(paint,1000);
  return () => { clearInterval(timer);status.textContent=`本次用时 ${((performance.now()-started)/1000).toFixed(1)} 秒`;button.disabled = false; button.innerHTML = original; window.lucide?.createIcons(); };
}

function renderSkillProgress(root, total) {
  root.insertAdjacentHTML('afterbegin', `<div class="generation-progress"><div><strong>正在生成图片</strong><span class="progress-copy">0 / ${total}</span><span class="image-elapsed" role="status">已耗时 0 秒</span></div><div class="progress-track"><i style="width:0%"></i></div><button class="cancel-generation" type="button">取消</button></div>`);
  return root.querySelector('.generation-progress');
}

let imageGenerationController = null;
async function generateSkillImages(tool, sessionId, cards, style, grid, onImage = null) {
  imageGenerationController?.abort();
  imageGenerationController = new AbortController();
  grid.parentElement.querySelectorAll('.generation-progress').forEach(el => el.remove());
  const progress = renderSkillProgress(grid.parentElement, cards.length);
  const started = Date.now();
  const elapsed = () => { progress.querySelector('.image-elapsed').textContent = `已耗时 ${Math.floor((Date.now()-started)/1000)} 秒`; };
  const timer = setInterval(elapsed, 1000);
  progress.querySelector('.cancel-generation').addEventListener('click', () => imageGenerationController.abort());
  try {
    for (let index = 0; index < cards.length; index += 1) {
      const data = await postCreator('/api/creator-tools/image', { tool, sessionId, card: cards[index], style }, imageGenerationController.signal, job => {
        progress.querySelector('strong').textContent = job.status === 'queued' ? '排队中，等待图片服务' : '正在生成图片';
      });
      onImage?.(data.image);
      const target = grid.querySelector(`[data-card-index="${data.image.index}"]`);
      if (target) {
        target.classList.add('generated');
        renderCardImage(target.querySelector('.card-image-slot'), data.image);
        window.WechatNewspic?.refresh();
      }
      const done = index + 1;
      progress.querySelector('.progress-copy').textContent = `${done} / ${cards.length}`;
      progress.querySelector('.progress-track i').style.width = `${done / cards.length * 100}%`;
    }
    progress.classList.add('done');
    progress.querySelector('strong').textContent = '图片生成完成';
    progress.querySelector('.cancel-generation').remove();
    showToast(`已生成 ${cards.length} 张图片`);
    return true;
  } catch (error) {
    if (error.name === 'AbortError') {
      progress.querySelector('strong').textContent = '已取消生成';
      showToast('已取消后续图片生成', 'error');
    } else {
      progress.querySelector('strong').textContent = '生成中断';
      showToast(error.message, 'error');
    }
  } finally {
    clearInterval(timer); elapsed();
    progress.querySelector('.cancel-generation')?.remove();
    imageGenerationController = null;
  }
}

function renderXhsPackage(pkg) {
  const root = document.querySelector('#xhs-result');
  document.querySelector('#xhs-empty').hidden = true;
  root.hidden = false;
  const titles = pkg.titles || [];
  const cards = pkg.cards || [];
  const precheck = pkg.precheck || {};
  root.innerHTML = `<div class="output-head"><div><span class="result-status ${esc(precheck.status || 'revise')}">${esc(precheck.status || 'revise')}</span><h2>${esc(pkg.selected_title || '小红书内容包')}</h2><p>${esc(pkg.angle || '')}</p></div><button id="xhs-images" class="secondary-action" type="button"><i data-lucide="images"></i>生成 6 张图片</button></div>
    <section class="result-section"><div class="result-section-title"><strong>标题方案</strong><span>3 个版本</span></div><div class="title-options">${titles.map((item, i) => `<article class="title-option ${i === 0 ? 'selected' : ''}"><span>0${i + 1}</span><div><strong>${esc(item.text)}</strong><small>${esc(item.keyword)} · ${esc(item.reason)}</small></div></article>`).join('')}</div></section>
    <section class="result-section"><div class="result-section-title"><strong>图文页面</strong><span>1 张封面 + 5 张内容页</span></div><div class="creator-card-grid">${cards.map(card => `<article class="creator-output-card" data-card-index="${Number(card.index)}"><div class="card-image-slot"><span>${String(card.index).padStart(2, '0')}</span><small>等待生成</small></div><div class="creator-card-copy"><span>${esc(card.role)}</span><strong>${esc(card.headline)}</strong><p>${esc(card.message)}</p><small>${esc(card.action)}</small></div></article>`).join('')}</div></section>
    <section class="result-section"><div class="result-section-title"><strong>发布文案</strong><button class="copy-result" data-copy-target="xhs-body" type="button"><i data-lucide="copy"></i>复制</button></div><textarea id="xhs-body" class="result-editor">${esc(pkg.body || '')}</textarea><div class="result-meta-grid"><div><span>置顶评论</span><p>${esc(pkg.pinned_comment || '')}</p></div><div><span>低压 CTA</span><p>${esc(pkg.cta || '')}</p></div></div></section>
    <section class="result-section"><div class="result-section-title"><strong>发布前检查</strong><span>${esc(precheck.status || '')}</span></div><ul class="issue-list">${(precheck.issues || []).map(item => `<li>${esc(item)}</li>`).join('') || '<li class="ok">未发现明确阻断项，进入人工终审。</li>'}</ul></section>`;
  const imageButton = root.querySelector('#xhs-images');
  imageButton.textContent = `生成 ${cards.length} 张图片`;
  imageButton.hidden = cards.length === 0;
  const cardSection = root.querySelector('.creator-card-grid').closest('.result-section');
  cardSection.hidden = cards.length === 0;
  cardSection.querySelector('.result-section-title span').textContent = `${cards.length} 张`;
  imageButton.addEventListener('click', () => pkg.conversation_id
    ? window.dispatchEvent(new CustomEvent('creator-chat-send', {detail: {skill: 'xiaohongshu', message: '确认当前计划，生成全部未生成图片'}}))
    : generateSkillImages('xiaohongshu', pkg.session_id, cards, '真人贴纸爆款教程风，明亮蓝色创作者工作台，人物动作轮换', root.querySelector('.creator-card-grid')));
  renderConversationImages(root, pkg.images);
  bindCopyButtons(root);
  window.lucide?.createIcons();
}

document.querySelector('#xhs-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = document.querySelector('#xhs-generate');
  const finish = beginButton(button, '正在生成内容包…');
  try {
    const data = await postCreator('/api/xiaohongshu/package', {
      topic: document.querySelector('#xhs-topic').value.trim(),
      account: document.querySelector('#xhs-account').value.trim(),
      audience: document.querySelector('#xhs-audience').value.trim(),
      goal: document.querySelector('#xhs-goal').value,
      evidence: document.querySelector('#xhs-evidence').value.trim(),
      contentType: document.querySelector('#xhs-content-type').value,
    });
    renderXhsPackage(data.package);
  } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
});

function renderTiePlan(plan) {
  const root = document.querySelector('#tie-result');
  document.querySelector('#tie-empty').hidden = true;
  root.hidden = false;
  const cards = plan.cards || [];
  const completed = new Set((plan.images || []).map(image => Number(image.index)));
  let pilotDone = cards.length > 0 && completed.has(Number(cards[0].index));
  const remaining = () => cards.filter(card => !completed.has(Number(card.index)));
  const buttonLabel = () => pilotDone ? `确认试图并生成剩余 ${remaining().length} 张` : '确认计划并生成第 1 张试图';
  root.innerHTML = `<div class="output-head"><div><span class="result-status pending">${cards.length && !remaining().length ? '图片已生成' : pilotDone ? '试图待确认' : '计划待确认'}</span><h2>${esc(plan.title)}</h2><p>${esc(plan.content_type_label)} · ${esc(plan.angle)}</p></div><button id="tie-images" class="primary-action compact" type="button">${buttonLabel()}</button></div>
    ${plan.visual_fallback_notice ? `<p class="tie-mode-hint" role="status">${esc(plan.visual_fallback_notice)}</p>` : ''}
    <button type="button" id="tie-edit-people" class="secondary-action">修改人物设定</button><div class="plan-summary"><div><span>画幅</span><strong>${esc(plan.ratio)}</strong></div><div><span>图片</span><strong>${cards.length} 张</strong></div><div><span>图片文字</span><strong>${plan.image_text_mode === 'no_text' ? '不添加' : '添加标题及文案'}</strong></div><div><span>人物安排</span><strong>${plan.portrait_enabled ? ({same:'包含人物 · 保持同一人物',different:'包含人物 · 可以不同',auto:'包含人物 · 自行判断'}[plan.portrait_consistency] || '包含人物') : '不包含人物'}</strong></div></div>
    <section class="result-section"><div class="result-section-title"><strong>卡片计划</strong><span>先检查标题和画面，再确认生成</span></div><div class="creator-card-grid">${cards.map((card, position) => `<article class="creator-output-card" data-card-index="${Number(card.index)}"><div class="card-image-slot"><span>${String(card.index).padStart(2, '0')}</span><small>${position === 0 ? '首张试图 · 等待生成' : '等待生成'}</small></div><div class="creator-card-copy"><span>${position === 0 ? '封面 · 首张试图' : `内容卡片 ${String(card.index).padStart(2, '0')}`}</span><strong>${esc(card.overlay_text)}</strong><p><b>画面</b> ${esc(card.visual_subject)}</p><small>${esc([card.card_brief?.scene, card.card_brief?.action].filter(Boolean).join(' · '))}</small></div></article>`).join('')}</div></section>
    `;
  root.querySelector('#tie-edit-people').addEventListener('click', () => { document.querySelector('#tie-portrait').focus(); document.querySelector('#tie-form').scrollIntoView({behavior:'smooth',block:'start'}); });
  root.querySelector('#tie-images').hidden = cards.length === 0 || remaining().length === 0;
  root.querySelector('.plan-summary').hidden = cards.length === 0;
  root.querySelector('.creator-card-grid').closest('.result-section').hidden = cards.length === 0;
  root.querySelector('#tie-images').addEventListener('click', async event => {
    const selected = pilotDone ? remaining() : [cards[0]];
    if (!selected.length) return;
    if (plan.conversation_id) {
      const message = pilotDone ? '确认试图，生成剩余未生成的图片' : `确认当前卡片计划，只生成第 ${cards[0].index} 张试图`;
      window.dispatchEvent(new CustomEvent('creator-chat-send', {detail: {skill: 'tie-tu', message}}));
      return;
    }
    const button = event.currentTarget;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = '正在生成图片…';
    try {
    await generateSkillImages('tie-tu', plan.session_id, selected.map(card => ({...card, portrait_enabled: plan.portrait_enabled, portrait_consistency: plan.portrait_consistency, image_text_mode: plan.image_text_mode, visual_requirements: plan.visual_requirements})), document.querySelector('#tie-style').value.trim(), root.querySelector('.creator-card-grid'), image => completed.add(Number(image.index)));
    } finally { button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = buttonLabel(); }
    if (completed.size) {
      pilotDone = completed.has(Number(cards[0].index));
      button.hidden = !remaining().length;
      button.textContent = buttonLabel();
      root.querySelector('.result-status').textContent = remaining().length ? '试图待确认' : '图片已生成';
    }
  });
  renderConversationImages(root, plan.images);
  if (window.RemixPublication) {
    const context = JSON.stringify({title: plan.title, angle: plan.angle, copy: plan.copy, cards: cards.map(c => ({text:c.overlay_text, visual:c.visual_subject}))}).slice(0, 12000);
    const publication = window.RemixPublication.render({id: plan.session_id || 'current'}, {endpoint: '/api/tie-tu/publication', context});
    publication.classList.add('tie-publication');
    root.querySelector('.plan-summary').after(publication);
  }
  bindCopyButtons(root);
  window.lucide?.createIcons();
}

function syncTieConsistency(){const mode=document.querySelector('#tie-portrait')?.value; const count=Number(document.querySelector('#tie-count')?.value || 0); const el=document.querySelector('#tie-consistency-wrap');if(el)el.hidden=mode==='off'||count<=1;}
['#tie-portrait','#tie-count'].forEach(selector=>document.querySelector(selector)?.addEventListener('change',syncTieConsistency));syncTieConsistency();
document.querySelector('#tie-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const mode=document.querySelector('#tie-portrait').value; const req=document.querySelector('#tie-requirements').value;
  const noPeople=/(?:无|不含|不要|不需要|不用|没有|避免|禁止|排除|去掉|去除|不加|不出|避开)\s*(?:任何|真实|真人|多余的)?\s*(?:出现|包含|带有|放|有|需)?\s*(?:人物|人像|人体|人脸|人群|人影|真人|模特|手部|手掌|手指)/g;
  const hasNo=noPeople.test(req); noPeople.lastIndex=0; const hasYes=/(人物|人像|真人|出镜|露脸|肖像|写真|模特|背影|人群|美女|女性形象|人物故事)/.test(req.replace(noPeople,''));
  if ((mode==='off' && hasYes)||(mode==='required' && hasNo)){showToast('人物要求有冲突，请修改人物选择或补充要求后再生成计划。','error');return;}
  const button = document.querySelector('#tie-plan');
  const finish = beginButton(button, '正在策划卡片…');
  try {
    const data = await postCreator('/api/tie-tu/plan', {
      industry: document.querySelector('#tie-industry').value.trim(),
      topic: document.querySelector('#tie-topic').value.trim(),
      contentType: document.querySelector('#tie-content-type').value,
      imageCount: Number(document.querySelector('#tie-count').value),
      audience: document.querySelector('#tie-audience').value.trim(),
      style: document.querySelector('#tie-style').value.trim(),
      portraitMode: document.querySelector('#tie-portrait').value,
      portraitConsistency: document.querySelector('#tie-consistency').value,
      imageTextMode: document.querySelector('#tie-text-mode').value,
      requirements: document.querySelector('#tie-requirements')?.value.trim() || '',
    });
    renderTiePlan(data.plan);
  } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
});

function renderCardImage(slot, image) {
  const url = safeUrl(image.url);
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'card-image-preview';
  button.setAttribute('aria-label', `放大图片 ${image.index}`);
  const img = document.createElement('img'); img.src = url; img.alt = `图片 ${image.index}`;
  button.append(img);
  const download = document.createElement('a'); download.href = url;
  download.download = `card-${image.index}.png`; download.textContent = '下载图片';
  download.className = 'card-image-download';
  button.addEventListener('click', () => {
    const dialog = document.createElement('dialog'); dialog.className = 'card-image-lightbox';
    const close = document.createElement('button'); close.type = 'button'; close.textContent = '关闭';
    const large = img.cloneNode(); const save = download.cloneNode(true);
    const actions = document.createElement('div'); actions.append(save, close);
    dialog.append(large, actions); document.body.append(dialog);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); button.focus(); });
    dialog.showModal(); close.focus();
  });
  slot.replaceChildren(button, download);
}

function renderConversationImages(root, images = []) {
  for (const image of images) {
    const slot = root.querySelector(`[data-card-index="${Number(image.index)}"] .card-image-slot`);
    if (!slot) continue;
    renderCardImage(slot, image);
  }
}

function scoreRows(scores) {
  const names = { title: '标题', opening: '开头', content: '内容', structure: '结构', topic: '选题', readability: '阅读', visual: '视觉', interaction: '互动' };
  const full = { title: 18, opening: 16, content: 18, structure: 14, topic: 12, readability: 7, visual: 8, interaction: 7 };
  return Object.keys(names).map(key => `<div class="detector-score"><span>${names[key]}</span><div><i style="width:${Math.min(100, Number(scores[key] || 0) / full[key] * 100)}%"></i></div><strong>${Number(scores[key] || 0)}<small>/${full[key]}</small></strong></div>`).join('');
}

function renderHitReport(report) {
  const root = document.querySelector('#hit-result');
  document.querySelector('#hit-empty').hidden = true;
  root.hidden = false;
  const gate = report.editorial_gate || {};
  const suggestions = report.suggestions || [];
  root.innerHTML = `<div class="detector-hero"><div><span class="result-status ${gate.label === '暂缓发布' ? 'blocked' : gate.label === '修改后复核' ? 'revise' : 'ready'}">${esc(gate.label || '待复核')}</span><h2>${Number(report.scores?.total || 0)}</h2><p>结构参考分 / 100 · 不代表爆款概率</p></div><div class="detector-verdict"><strong>${esc(gate.summary || '')}</strong><p>${esc(report.track_name)} · ${esc(report.style_name)} · 置信度 ${esc(report.score_confidence)}</p><button id="hit-rewrite" class="secondary-action" type="button"><i data-lucide="file-pen-line"></i>按建议生成改稿</button></div></div>
    <section class="result-section"><div class="result-section-title"><strong>八维结构参考</strong><span>用于定位机械短板</span></div>${scoreRows(report.scores || {})}</section>
    <section class="result-section"><div class="result-section-title"><strong>优先修改</strong><span>P0 优先于总分</span></div><div class="suggestion-list">${suggestions.slice(0, 8).map(item => `<article><span>${esc(item.priority || item.level || 'P1')}</span><div><strong>${esc(item.title || item.issue || item.dimension || '编辑建议')}</strong><p>${esc(item.action || item.suggestion || item.detail || '')}</p></div></article>`).join('') || '<p class="muted-copy">当前没有生成额外建议，请进入人工终审。</p>'}</div></section>
    <section class="result-section"><div class="result-section-title"><strong>事实声明账本</strong><span>${(report.source_ledger || []).length} 条</span></div><div class="ledger-list">${(report.source_ledger || []).slice(0, 12).map(item => `<div><span>${esc(item.status || '待核验')}</span><p>${esc(item.claim || item.text || item.statement || item.title || JSON.stringify(item))}</p></div>`).join('') || '<p class="muted-copy">没有识别到需要单列的事实声明。</p>'}</div></section>`;
  root.querySelector('#hit-rewrite').addEventListener('click', async event => {
    const finish = beginButton(event.currentTarget, '正在改稿…');
    try {
      const data = await postCreator('/api/hit-detector/rewrite', { title: document.querySelector('#hit-title').value.trim(), body: document.querySelector('#hit-body').value, track: document.querySelector('#hit-track').value, detectorResult: report });
      document.querySelector('#hit-title').value = data.article.title;
      document.querySelector('#hit-body').value = data.article.body;
      showToast(data.article.change_summary || '改稿已回填，请再次复核');
    } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
  });
  window.lucide?.createIcons();
}

document.querySelector('#hit-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = document.querySelector('#hit-analyze');
  const finish = beginButton(button, '正在复核文章…');
  try {
    const data = await postCreator('/api/hit-detector/analyze', {
      title: document.querySelector('#hit-title').value.trim(),
      body: document.querySelector('#hit-body').value,
      track: document.querySelector('#hit-track').value,
      fans: document.querySelector('#hit-fans').value ? Number(document.querySelector('#hit-fans').value) : null,
    });
    renderHitReport(data.report);
  } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
});

document.querySelector('#auth-copy-contact')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const status = document.querySelector('#auth-copy-status');
  button.disabled = true;
  try {
    await navigator.clipboard.writeText('Gelen5');
    button.textContent = '✓ 已复制';
    status.textContent = '已复制 Gelen5';
    setTimeout(() => { button.textContent = '复制'; button.disabled = false; status.textContent = ''; }, 2000);
  } catch {
    button.disabled = false;
    status.textContent = '复制失败，请手动复制 Gelen5';
    showToast('复制失败，请手动复制 Gelen5', 'error');
  }
});

function bindCopyButtons(root = document) {
  root.querySelectorAll('.copy-result').forEach(button => button.addEventListener('click', async () => {
    const target = document.getElementById(button.dataset.copyTarget);
    const text = target?.value || target?.textContent || '';
    if (!text) { showToast('没有可复制的内容', 'error'); return; }
    // 微信内置浏览器经常禁用或直接拒绝 clipboard API。原来这里没有 catch，
    // Promise 一拒绝按钮就完全没反应，用户会以为「生成失败」而不是「没复制上」。
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); showToast('已复制到剪贴板'); return; } catch { /* 落到下面的兜底 */ }
    }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, text.length); // iOS 上不调这个，select() 常常选不中
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? '已复制到剪贴板' : '复制失败，请长按选中文字', ok ? 'success' : 'error');
    } catch {
      showToast('复制失败，请长按选中文字', 'error');
    }
  }));
}

const viralRemixForm = document.querySelector('#viral-remix-form');
const viralRemixImage = document.querySelector('#viral-remix-image');
const viralRemixPreview = document.querySelector('#viral-remix-preview');
let viralRemixPreviewUrl = '';
let viralFiles = [];
let viralOriginalCopy = [];
// 从贴图号提取页带入的原文（标题+整篇文案）：生成标题与文案时基于它二创
let viralSourceMeta = null;
function paintViralSourceNote() {
  const goal = document.querySelector('#viral-remix-goal');
  let note = document.querySelector('#viral-source-note');
  if (!viralSourceMeta) { note?.remove(); return; }
  if (!goal) return;
  if (!note) {
    note = document.createElement('div');
    note.id = 'viral-source-note';
    goal.closest('label')?.before(note);
  }
  const len = (viralSourceMeta.copy || '').length;
  note.innerHTML = `<b>已带入原文</b>${viralSourceMeta.title ? ` · ${esc(viralSourceMeta.title)}` : ''}${len ? ` · 文案 ${len} 字` : ''}<span>生成标题和文案时将基于原文二创，不照抄</span>`;
}
function paintViralFiles() {
  viralRemixPreview.replaceChildren(); viralRemixPreview.hidden = !viralFiles.length;
  viralFiles.forEach((file,index) => {
    const row = document.createElement('div'); row.className = 'viral-file';
    const img = document.createElement('img'); const url = URL.createObjectURL(file); img.src=url; img.onload=()=>URL.revokeObjectURL(url); img.alt=`参考图 ${index+1}`;
    const label=document.createElement('span');label.textContent=`${index+1}. ${file.name}`;
    const remove=document.createElement('button');remove.type='button';remove.textContent='移除';remove.onclick=()=>{viralFiles.splice(index,1);paintViralFiles();};
    row.append(img,label,remove);viralRemixPreview.append(row);
  });
}

function resetViralRemixImage() {
  if (viralRemixPreviewUrl) URL.revokeObjectURL(viralRemixPreviewUrl);
  viralRemixPreviewUrl = '';
  viralFiles.length = 0;
  viralOriginalCopy.length = 0;
  viralSourceMeta = null;
  paintViralSourceNote();
  if (viralRemixImage) viralRemixImage.value = '';
  if (viralRemixPreview) { viralRemixPreview.hidden = true; viralRemixPreview.replaceChildren(); }
}

window.importStickerReferenceFiles = (files, copies = [], meta = null) => {
  // 从提取页主动导入就是明确要换图，旧参考图直接覆盖，不能再拿 viralFiles 非空拦住用户（否则报「请先选择图片」误导）。
  if (!files.length) throw new Error('图片读取失败，请重新提取');
  if (files.some(f => f.size > 10 * 1024 * 1024 || !['image/png','image/jpeg','image/webp'].includes(f.type))) throw new Error('复刻仅支持每张小于 10MB 的 PNG、JPG 或 WebP');
  // 后端拆解只支持 1 张参考图：提取页选多图时取第 1 张，不报错卡住用户。
  viralFiles = [files[0]]; viralOriginalCopy = copies.length ? [copies[0]] : [];
  viralSourceMeta = meta && (meta.title || meta.copy) ? {title: meta.title || '', copy: meta.copy || ''} : null;
  paintViralFiles(); paintViralSourceNote(); setActiveView('viral-remix', true);
  if (files.length > 1) showToast(`贴图复刻以第 1 张为参考，已忽略另外 ${files.length - 1} 张`, 'success');
};
viralRemixImage?.addEventListener('change', () => {
  const files = [...(viralRemixImage.files || [])];
  if (!files.length) { showToast('请选择 1 张参考图', 'error'); viralRemixImage.value = ''; return; }
  if (files.length !== 1) { showToast('贴图复刻每次只用第 1 张，请选 1 张参考图', 'error'); viralRemixImage.value = ''; return; }
  if(files.some(f=>f.size>10*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(f.type))){showToast('请选择每张小于10MB的PNG、JPG或WebP','error');viralRemixImage.value='';return;}
  viralFiles = [files[0]]; viralOriginalCopy = []; viralRemixImage.value='';paintViralFiles();
});
document.querySelector('#viral-remix-clear')?.addEventListener('click', resetViralRemixImage);
let remixSelectPanel = null;
let remixRenderedSession = null;
let remixRenderedOwner = null;
// 生成原创图时立刻切到「成图交付」并在该面板里跑计时器，避免停在拆解报告看不到进度。
// 文案分三层：标题（在做什么）→ 进度行（做到第几张）→ 计时与提示（还要多久）。
// 进度行和计时分开两个节点，轮询覆盖进度时不会把「已等待」刷掉。
function startRemixOutputWait(label, plan) {
  const root = document.querySelector('#viral-remix-result');
  const output = document.querySelector('#remix-output-panel');
  if (!root || !output) return () => {};
  remixSelectPanel?.(2);
  output.querySelector('.remix-output-placeholder')?.remove();
  let box = output.querySelector('.remix-output-wait');
  if (!box) {
    box = document.createElement('div');
    box.className = 'remix-output-wait';
    box.innerHTML = [
      '<div class="remix-wait-head">',
      '<span class="remix-wait-pulse" aria-hidden="true"></span>',
      '<div class="remix-wait-copy">',
      '<h3 class="remix-wait-title"></h3>',
      '<p class="remix-wait-plan" hidden></p>',
      '</div></div>',
      '<div class="remix-wait-track" hidden><i></i></div>',
      '<p class="remix-wait-progress" role="status"></p>',
      '<p class="wait-elapsed"></p>',
      '<p class="remix-wait-hint">单张约 30–120 秒，多张按顺序生成。可以先切到别的菜单，回来会自动接上。</p>',
    ].join('');
    output.prepend(box);
  }
  box.querySelector('.remix-wait-title').textContent = label;
  const planNode = box.querySelector('.remix-wait-plan');
  if (plan && planNode) {
    planNode.textContent = `方案 · ${plan}`;
    planNode.hidden = false;
  }
  const progress = box.querySelector('.remix-wait-progress');
  const elapsed = box.querySelector('.wait-elapsed');
  const track = box.querySelector('.remix-wait-track');
  const bar = track.querySelector('i');
  progress.textContent = '正在提交任务…';
  const started = performance.now();
  const paint = () => {
    const seconds = Math.floor((performance.now() - started) / 1000);
    elapsed.textContent = `已等待 ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  };
  paint();
  const timer = setInterval(paint, 1000);
  root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    output.querySelector('.remix-output-wait')?.remove();
    if (!output.querySelector('.viral-generated')) {
      const placeholder = document.createElement('div');
      placeholder.className = 'remix-output-placeholder';
      placeholder.innerHTML = '<h3>成图与配文会放在这里</h3><p>选择翻新方案后生成，完成后可下载图片、查看配文方向和标签。</p>';
      output.append(placeholder);
    }
  };
  stop.setStatus = text => { progress.textContent = text; };
  stop.setProgress = (made, total) => {
    if (!total) return;
    track.hidden = false;
    const ratio = Math.max(0.06, Math.min(1, made / total));
    bar.style.width = `${Math.round(ratio * 100)}%`;
  };
  return stop;
}

async function pollRemixJob(jobId, onJob) {
  const deadline = Date.now() + 20 * 60 * 1000;
  while (true) {
    const response = await fetch(`/api/viral-remix/image/${encodeURIComponent(jobId)}`, { headers: { Accept: 'application/json' } });
    const data = await readApiResponse(response);
    const job = data.job;
    onJob?.(job);
    if (job.status === 'succeeded') return job;
    if (['failed', 'canceled'].includes(job.status)) {
      throw new Error(job.error || '出图没有完成，积分已按实际张数退回');
    }
    if (Date.now() > deadline) throw new Error('生成时间过长，已转为后台继续；稍后回到本页可查看结果');
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
}

/* 单张图优化：图上的字是生图模型画进像素的，错字/模糊只能整张重画。
   state 按「出图任务 id + 第几张」存所有版本，active=0 是原图，可随时对比还原。 */
const remixRefineState = new Map();
const remixRefineLoaded = new Set();
const refineKeyOf = (jobId, ordinal) => `${jobId}:${ordinal}`;
function refineStateOf(jobId, ordinal) {
  const key = refineKeyOf(jobId, ordinal);
  let state = remixRefineState.get(key);
  if (!state) { state = { list: [], active: 0 }; remixRefineState.set(key, state); }
  return state;
}
function refineCurrentUrl(card, state) {
  return state.active === 0 ? card.dataset.originalUrl
    : (state.list[state.active - 1]?.url || card.dataset.originalUrl);
}
function persistRefineDraft() {
  const owner = currentAccount?.id;
  if (!owner) return;
  try {
    const key = `viral-remix-draft:${owner}`;
    const saved = JSON.parse(localStorage.getItem(key) || '{}') || {};
    saved.refinements = Object.fromEntries(remixRefineState);
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {}
}
function paintRefineVersions(card, state) {
  const url = refineCurrentUrl(card, state);
  card.dataset.currentUrl = url;
  const img = card.querySelector('img');
  if (img) img.src = safeUrl(url);
  const actions = card.querySelector('.remix-generated-actions');
  if (actions) {
    actions.querySelector('.remix-save-button')?.remove();
    actions.append(window.RemixSave.saveButton(url, card.dataset.saveLabel));
  }
  card.querySelector('.remix-poster')?.classList.toggle('modified', state.active > 0);
}
async function pollRefineJob(jobId, onState) {
  const deadline = Date.now() + 10 * 60 * 1000;
  while (true) {
    const response = await fetch(`/api/viral-remix/refine/${encodeURIComponent(jobId)}`, { headers: { Accept: 'application/json' } });
    const data = await readApiResponse(response);
    const job = data.job;
    onState?.(job);
    if (job.status === 'succeeded') return job;
    if (['failed', 'canceled'].includes(job.status)) throw new Error(job.error || '重画没完成，积分已退回');
    if (Date.now() > deadline) throw new Error('时间有点长，稍后回到本页看结果');
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
}
async function hydrateRefinements(jobId, gallery) {
  if (!jobId || remixRefineLoaded.has(jobId)) return;
  remixRefineLoaded.add(jobId);
  try {
    const response = await fetch(`/api/viral-remix/image/${encodeURIComponent(jobId)}/refinements`, { headers: { Accept: 'application/json' } });
    const data = await readApiResponse(response);
    const byIndex = new Map();
    for (const item of [...(data.items || [])].reverse()) {
      const url = item.images?.[0]?.url;
      if (!url || !item.index) continue;
      if (!byIndex.has(item.index)) byIndex.set(item.index, []);
      byIndex.get(item.index).push({ url, prompt: item.prompt || '', image_text: item.image_text || '', created_at: item.created_at });
    }
    for (const [ordinal, list] of byIndex) {
      const state = refineStateOf(jobId, ordinal);
      const wasEmpty = state.list.length === 0;
      const known = new Set(state.list.map(item => item.url));
      for (const item of list) {
        if (!known.has(item.url)) { state.list.push(item); known.add(item.url); }
      }
      if (wasEmpty) state.active = state.list.length;
      const card = gallery?.querySelector(`[data-refine-key="${refineKeyOf(jobId, ordinal)}"]`);
      if (card?.isConnected) paintRefineVersions(card, state);
    }
  } catch {}
  persistRefineDraft();
}
function attachRefineUI(card, job, ordinal) {
  const refine = card.querySelector('.remix-refine');
  const combo = refine.querySelector('.remix-refine-combo');
  const textarea = refine.querySelector('.remix-refine-prompt');
  const submit = refine.querySelector('.remix-refine-submit');
  const poster = card.querySelector('.remix-poster');
  textarea.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit.click(); }
  });
  card.querySelector('.remix-restore')?.addEventListener('click', () => {
    const state = refineStateOf(job.id, ordinal);
    state.active = 0;
    paintRefineVersions(card, state);
    persistRefineDraft();
    textarea.focus();
  });
  submit.onclick = async () => {
    const prompt = textarea.value.trim();
    if (prompt.length < 2) {
      combo.classList.remove('shake'); void combo.offsetWidth; combo.classList.add('shake');
      textarea.focus(); return;
    }
    const state = refineStateOf(job.id, ordinal);
    submit.disabled = true;
    submit.textContent = '修改中';
    poster?.classList.add('fading');
    try {
      const data = await postCreator(`/api/viral-remix/image/${encodeURIComponent(job.id)}/refine`, {
        index: ordinal, prompt, image_text: '',
        image_url: refineCurrentUrl(card, state),
        nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      const refineJob = data.job;
      if (!refineJob?.id) throw new Error('没拿到优化任务编号，请重试');
      const done = refineJob.status === 'succeeded' ? refineJob : await pollRefineJob(refineJob.id);
      const image = done.images?.[0];
      if (!image?.url) throw new Error('重画完成但没拿到图片，积分已退回');
      state.list.push({ url: image.url, prompt, image_text: '', created_at: done.created_at });
      state.active = state.list.length;
      paintRefineVersions(card, state);
      persistRefineDraft();
      showToast('改好了，扣 2 积分；不满意可以接着改');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      submit.disabled = false;
      submit.textContent = '修改';
      poster?.classList.remove('fading');
    }
  };
}

const remixFailurePopups = new Set();
function renderRemixJobResult(job, idea, output, result, storeDraft) {
  const images = job.images?.length ? job.images : [];
  if (!images.length && !(Array.isArray(job.failures) && job.failures.length)) return;
  output.querySelector('.remix-output-placeholder')?.remove();
  output.querySelectorAll('.viral-generated, .viral-delivery, .remix-publication, .remix-delivery-layout, .remix-output-pending').forEach(node => node.remove());
  const layout = document.createElement('div'); layout.className = 'remix-delivery-layout';
  const gallery = document.createElement('div'); gallery.className = 'remix-delivery-gallery'; layout.append(gallery);
  const all = images;
    all.map((extra, position) => ({ extra, ordinal: Number(extra.source_index || extra.index) || position + 1 }))
    .sort((a, b) => b.ordinal - a.ordinal)
    .forEach(({ extra, ordinal }) => {
      const paired = Number(result?.reference_count || 0) > 1 || all.length > 1;
      const label = paired ? `保存第 ${ordinal} 张` : '保存 / 下载图片';
      const state = job.id ? refineStateOf(job.id, ordinal) : { list: [], active: 0 };
      const shownUrl = state.active > 0 ? (state.list[state.active - 1]?.url || extra.url) : extra.url;
      const card = document.createElement('article');
      card.className = 'viral-generated';
      card.dataset.referenceIndex = String(ordinal);
      card.dataset.originalUrl = extra.url;
      card.dataset.currentUrl = shownUrl;
      card.dataset.saveLabel = label;
      if (job.id) card.dataset.refineKey = refineKeyOf(job.id, ordinal);
      card.innerHTML = `<span class="tag">步骤 4 · ${paired ? `参考图 ${ordinal} → 原创图 ${ordinal}` : '原创成图'}${all.length > 1 ? ` · ${ordinal}/${all.length}` : ''}</span>`
        + `<div class="remix-poster${state.active > 0 ? ' modified' : ''}"><img src="${safeUrl(shownUrl)}" alt="${esc(idea.headline || '原创贴图')} ${ordinal}"/>`
        + (job.id ? '<button type="button" class="remix-restore" title="还原原图" aria-label="还原原图">↺</button>' : '')
        + '</div>'
        + '<div class="remix-generated-actions"><strong>' + esc(idea.headline || '') + '</strong></div>'
        + (job.id ? `<div class="remix-refine"><h2>修改图片</h2>
            <div class="remix-refine-combo">
              <textarea class="remix-refine-prompt" maxlength="300" rows="1" placeholder="输入修改要求"></textarea>
              <button type="button" class="remix-refine-submit">修改</button>
            </div>
          </div>` : '');
      if (extra.review_notice) {
        const review = document.createElement('p');
        review.className = 'remix-review-notice';
        review.textContent = extra.review_notice;
        card.append(review);
      }
      card.querySelector('.remix-generated-actions').append(window.RemixSave.saveButton(shownUrl, label));
      gallery.append(card);
      if (job.id) { paintRefineVersions(card, state); attachRefineUI(card, job, ordinal); }
    });
  layout.append(window.RemixPublication.render(job)); output.append(layout);
  if (Array.isArray(job.failures) && job.failures.length) {
    if (job.id && !remixFailurePopups.has(job.id)) {
      remixFailurePopups.add(job.id);
      window.TaskFailure?.show('部分图片失败：' + (job.failures[0]?.message || '请稍后重试'));
    }
    const notice = document.createElement('p');
    notice.className = 'remix-output-pending';
    notice.innerHTML = `已生成 ${images.length} 张，${job.failures.length} 张失败。`;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'secondary-action remix-retry-failed';
    retry.textContent = `重试失败图片（${job.failures.map(item => item.index).join('、')}）`;
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      retry.textContent = '正在重试…';
      try {
        const response = await postCreator(`/api/viral-remix/image/${encodeURIComponent(job.id)}/retry`, {
          indices: job.failures.map(item => Number(item.index)).filter(Boolean),
        });
        const retried = await pollRemixJob(response.job.id, state => {
          retry.textContent = `重试中 ${state.done || 0}/${state.total || response.job.total}`;
        });
        const byIndex = new Map((job.images || []).map(item => [Number(item.source_index), item]));
        (retried.images || []).forEach(item => byIndex.set(Number(item.source_index), item));
        job.images = [...byIndex.values()].sort((a, b) => Number(a.source_index) - Number(b.source_index));
        job.failures = retried.failures || [];
        job.total = Math.max(job.total || 0, job.images.length + job.failures.length);
        renderRemixJobResult(job, idea, output, result, storeDraft);
      } catch (error) {
        retry.disabled = false;
        retry.textContent = '重试失败图片';
        showToast(error.message, 'error');
      }
    });
    notice.append(' ', retry);
    output.prepend(notice);
  }
  output.hidden = false;
  storeDraft?.({ generated: [job], pending: false, pendingJob: null });
  remixSelectPanel?.(2);
  if (job.id) hydrateRefinements(job.id, gallery);
}
function renderViralRemix(result, sessionId) {
  const remixOwner = currentAccount?.id;
  remixRenderedOwner = remixOwner || null;
  remixRenderedSession = sessionId || null;
  const remixKey = remixOwner ? `viral-remix-draft:${remixOwner}` : null;
  let saved = {};
  try { saved = remixKey ? JSON.parse(localStorage.getItem(remixKey)||'{}') : {}; } catch {}
  if(saved.sessionId !== sessionId) saved = {};
  if (saved.refinements && typeof saved.refinements === 'object') {
    for (const [key, value] of Object.entries(saved.refinements)) {
      if (value && Array.isArray(value.list) && value.list.every(item => item && typeof item.url === 'string')) {
        remixRefineState.set(key, { list: value.list,
          active: Math.max(0, Math.min(Number(value.active) || 0, value.list.length)) });
      }
    }
  }
  const storeDraft = extra => {
    if(!remixKey || currentAccount?.id !== remixOwner) return;
    saved = {...saved,result,sessionId,...extra,updatedAt:Date.now()};
    try {localStorage.setItem(remixKey,JSON.stringify(saved));} catch {showToast('浏览器存储空间不足，本次方案无法自动保存','error');}
  };
  storeDraft({});
  // 分析完成后立即落一份服务器历史，积分不足、刷新或离开页面都能继续。
  queueMicrotask(() => { preserveRemixDraft().catch(() => {}); });
  document.querySelector('#viral-remix-empty').hidden = true;
  const root = document.querySelector('#viral-remix-result');
  root.hidden = false;
  const analysis = result.analysis || {};
  const rows = [['视觉锚点', analysis.visual_anchor], ['信息层级', analysis.hierarchy], ['构图', analysis.composition], ['色彩', analysis.palette], ['情绪', analysis.emotion], ['钩子', analysis.hook]];
  rows.push(['质感',analysis.texture],['平台表达',analysis.platform_language]);
  const references = Array.isArray(result.references) ? result.references : [];
  const referenceSection = references.length > 1
    ? `<section class="viral-result-card remix-reference-breakdown"><div class="result-section-title"><strong>步骤 3 · 为每张参考图选择方向</strong><span>${references.length} 张图片，默认已选 A</span></div><p class="remix-selection-guide">请逐张点击 A、B 或 C。每个按钮只作用于当前参考图，生成后会对应为原创图 1、原创图 2……</p>${references.map(ref => { const item = ref.analysis || {}; const plans = Array.isArray(ref.ideas) ? ref.ideas : []; return `<article data-reference-card="${Number(ref.source_index) || ''}"><span class="tag">参考图 ${Number(ref.source_index) || ''} → 原创图 ${Number(ref.source_index) || ''}</span><h3>${esc(ref.role || ref.content_type || '参考图')}</h3><p>${esc(ref.image_brief || item.visual_anchor || '已完成独立拆解')}</p><small>${esc([item.composition, item.palette, item.texture].filter(Boolean).join(' · '))}</small><div class="remix-source-choices"><span>选择本图方向</span>${['A','B','C'].map(id => { const plan = plans.find(entry => entry && entry.id === id) || {}; return `<button type="button" title="${esc(plan.summary || id)}" data-source-index="${Number(ref.source_index) || ''}" data-source-idea="${id}" aria-pressed="${id === 'A' ? 'true' : 'false'}">${id}</button>`; }).join('')}</div></article>`; }).join('')}<button type="button" class="primary-action viral-generate" data-idea="A">按以上选择生成全部图片 →</button></section>`
    : '';
  root.innerHTML = `<article class="viral-result-card"><span class="tag">步骤 2 · 结构拆解</span><h2>${esc(result.content_guess || '对标图结构')}</h2><div class="viral-analysis">${rows.map(([label, text]) => `<div><b>${esc(label)}</b><span>${esc(text || '未识别')}</span></div>`).join('')}</div><p><b>可补的信息：</b>${esc(result.missing || '未提供')}</p></article>${referenceSection}<section class="viral-ideas"><div class="result-section-title"><strong>步骤 3 · 选择翻新方向</strong><span>每张参考图独立绑定对应原创图</span></div>${(result.ideas || []).map(idea => `<article class="viral-idea"><span class="idea-id">${esc(idea.id)}</span><h3>${esc(idea.name)}</h3><p>${esc(idea.summary)}</p>${result.data_contract ? `<p class="remix-page-count">将生成 ${Math.max(1, Number(idea.page_count) || 1)} 张，完整保留数据</p>` : ''}<dl><div><dt>保留</dt><dd>${esc(idea.keep)}</dd></div><div><dt>改变</dt><dd>${esc(idea.change)}</dd></div><div><dt>为什么不撞</dt><dd>${esc(idea.why_original)}</dd></div></dl><button type="button" class="primary-action viral-generate" data-idea="${esc(idea.id)}">选这版，按参考图逐张生成 →</button></article>`).join('')}</section>`;
  const personSetting = document.createElement('label');
  personSetting.className = 'viral-notice viral-result-card';
  personSetting.innerHTML = '<input type="checkbox" id="remix-result-preserve"> 保留原人物（以第一张图的人物为参考）' + (result.data_contract ? '<small style="display:block;color:#6b7a70;font-size:12px;margin-top:4px">数据图会改由生图模型绘制以保留人物，表格数字建议生成后逐项核对</small>' : '');
  const resultPerson = personSetting.querySelector('input');
  const formPerson = document.querySelector('#viral-preserve-person');
  resultPerson.checked = typeof saved.preservePerson === 'boolean' ? saved.preservePerson : result.preserve_person === true;
  // 数据图也允许勾选保留原人物（后端改用生图模型在还原数据的同时保留人物）。
  // 仅保留结果区提示，不再禁用勾选框。
  if (formPerson) {
    formPerson.checked = resultPerson.checked;
    formPerson.onchange = () => { resultPerson.checked = formPerson.checked; storeDraft({preservePerson: resultPerson.checked}); };
  }
  resultPerson.onchange = () => { if (formPerson) formPerson.checked = resultPerson.checked; storeDraft({preservePerson: resultPerson.checked}); };
  const sourceChoices = Object.fromEntries(references.map(ref => [String(ref.source_index), 'A']));
  root.querySelectorAll('[data-source-index][data-source-idea]').forEach(button => {
    if (button.dataset.sourceIdea === 'A') button.classList.add('selected');
    button.addEventListener('click', () => {
      sourceChoices[button.dataset.sourceIndex] = button.dataset.sourceIdea;
      root.querySelectorAll(`[data-source-index="${button.dataset.sourceIndex}"]`).forEach(item => { item.classList.toggle('selected', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    });
  });
  root.querySelectorAll('.viral-generate').forEach(button => button.addEventListener('click', async () => {
    const idea = (result.ideas || []).find(item => item.id === button.dataset.idea);
    if (!idea) return;
    const finish = beginButton(button, '正在生成原创图…');
    storeDraft({pending:true,selectedIdea:idea.id});
    const stopWaiting = startRemixOutputWait('正在生成原创图', idea.name || '');
    storeDraft({pending:true,selectedIdea:idea.id});
    try {
      const choices={track:root.querySelector('[name=remix-track]')?.value,emotion:root.querySelector('[name=remix-emotion]')?.value,boundaries:root.querySelector('[name=remix-boundaries]')?.value,strength:root.querySelector('[name=remix-strength]')?.value,textMode:root.querySelector('[name=remix-textMode]')?.value,sourceChoices};
      // 出图改成了异步任务：这里只拿到 job_id，真正的进度靠轮询。
      const data = await postCreator('/api/viral-remix/image', { sessionId, preservePerson: resultPerson.checked, idea: {...idea,choices,copy_directions:result.copy_directions,tags:result.tags} });
      const job = data.job;
      if (!job?.id) throw new Error('任务没有返回编号，请重试');
      storeDraft({ pendingJob: { id: job.id, total: job.total, startedAt: Date.now() }, pending: true });
      stopWaiting.setStatus?.(`已提交，共 ${job.total} 张（${job.total * 2} 积分）· 正在排队…`);
      const done = await pollRemixJob(job.id, state => {
        const total = state.total || job.total;
        const made = state.done || 0;
        const remain = Math.max(0, total - made);
        // 出图之前还有一步文字模型（把创意展开成卡片计划），可能要一两分钟。
        // 这一段没有进度，说成「正在生成第 1 张」会让人以为卡在出图。
        if (state.stage === 'validating' || state.stage === 'repairing') {
          stopWaiting.setStatus?.(state.stage === 'validating' ? '正在检查文字、内容完整性与画面可读性…' : '正在修复未通过检查的画面，本次修复不重复扣分…');
        } else if (state.stage === 'preparing') {
          stopWaiting.setStatus?.('正在展开创意与画面方案（这一步由文字模型完成，通常 1 分钟左右）');
        } else {
          stopWaiting.setProgress?.(made, total);
          const failed = Array.isArray(state.failures) ? state.failures.length : 0;
          stopWaiting.setStatus?.(total > 1
            ? `已完成 ${made} / ${total} 张${failed ? `，失败 ${failed} 张` : ''} · 正在并行生成 · 预计还需约 ${Math.max(0, remain) * 35} 秒`
            : '正在生成，通常 30–120 秒');
        }
      });
      renderRemixJobResult(done, idea, output, result, storeDraft);
      output.hidden = false;
      root.scrollIntoView({block:'start',behavior:'smooth'});
      showToast(`已生成 ${done.images.length} 张，扣 ${done.images.length * 2} 积分；请检查内容和画面后下载。`);
    } catch (error) { if(!saved.pendingJob?.id)storeDraft({pending:false,pendingJob:null});showToast(error.message, 'error'); } finally { stopWaiting(); finish(); }
  }));
  const context=document.createElement('section');context.className='viral-result-card';
  context.innerHTML=`<h3>顺序与逐页分析</h3><p>${esc((result.order||[]).join(' → '))} · ${esc(result.order_reason||'单图，无需排序')}</p><p>${esc(JSON.stringify(result.pages||[]))}</p><p>${esc(result.verification?.message||'待核实')}</p><h3>确认创作方向</h3><label>赛道<select name="remix-track">${['情感关系','育儿成长','赚钱职场','生活消费','娱乐搞笑'].map(t=>`<option>${t}</option>`).join('')}</select></label><label>想让读者感到<select name="remix-emotion">${['被理解','被点醒','被教会','被逗笑','有点急'].map(t=>`<option>${t}</option>`).join('')}</select></label><label>画面禁区<select name="remix-boundaries"><option>不出现真人正脸</option><option>不出现品牌和产品</option><option>不出现特定人物或同行</option><option>无额外禁区</option></select></label><p>确认后点选下方 A/B/C 方案。文字与画面由 GPT Image 一体生成，整组保持相同视觉方向。</p>`;
  root.querySelector('.viral-ideas').before(context);
  context.hidden = true;
  if (references.length > 1) root.querySelectorAll('.viral-idea').forEach(card => { card.hidden = true; });
  for(const [name,label,options] of [['strength','视觉强度',['醒目','均衡','克制']],['textMode','文字模式',['整组无字','封面不要标题文字','正常文字','遵循原始要求']]]){
    const field=document.createElement('label');field.textContent=label;
    const select=document.createElement('select');select.name=`remix-${name}`;
    options.forEach(value=>{const option=document.createElement('option');option.value=option.textContent=value;select.append(option);});field.append(select);context.append(field);
  }
  // 道具印字（胶带/包装/标签）不算画面排版文字，不能据此默认加字。
  // 旧会话没有 has_layout_text 字段时回退到 has_text，保持历史记录原样。
  const refHasLayoutText = result.has_layout_text === undefined || result.has_layout_text === null ? result.has_text : result.has_layout_text;
  if (result.data_contract || refHasLayoutText === true) context.querySelector('[name="remix-textMode"]').value = '正常文字';
  if (result.data_contract) {
    const details=document.createElement('details');details.className='remix-source-review';
    const summary=document.createElement('summary');summary.textContent=`核对原图数据：${result.data_contract.rows.length} 项（未独立核实）`;
    details.append(summary);
    const list=document.createElement('dl');
    result.data_contract.rows.forEach(row=>{const entry=document.createElement('div'),label=document.createElement('input'),value=document.createElement('input');label.value=row.label;label.setAttribute('aria-label','名称');label.dataset.dataLabel='';value.value=row.value;value.setAttribute('aria-label','数值');value.dataset.dataValue='';entry.append(label,value);list.append(entry);});
    details.append(list);context.prepend(details);
    const confirm=document.createElement('button');confirm.type='button';confirm.className='remix-next';confirm.textContent='确认 / 修正以上数据';
    confirm.onclick=async()=>{confirm.disabled=true;try{
      const rows=[...list.children].map(entry=>({label:entry.querySelector('[data-data-label]').value.trim(),value:entry.querySelector('[data-data-value]').value.trim()}));
      const response=await fetch(`/api/viral-remix/sessions/${encodeURIComponent(sessionId)}/data`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({dataset:{...result.data_contract,rows},fingerprint:result.source_fingerprint})});
      const data=await readApiResponse(response);storeDraft({generated:[],pending:false,selectedIdea:null});renderViralRemix(data.result,sessionId);showToast('数据已保存，旧成图仍在历史记录中，请按新数据生成。');
    }catch(error){showToast(error.message,'error');}finally{confirm.disabled=false;}};
    details.append(confirm);
    const explanation=document.createElement('p');explanation.textContent='请先核对拆解报告中的全部数据，可直接修正识别错误。生成沿用确认的原图数据，并标注未独立核实。';
    root.querySelector('.viral-ideas .result-section-title').after(explanation);
  }
  const boundary = context.querySelector('[name=remix-boundaries]');
  if (boundary) boundary.value = '无额外禁区';
  const instructions = context.querySelector('p:last-child');
  if (instructions) instructions.textContent = '选择方案后生成。数据图按原始底稿精确排版；人物保留模式使用原图参考。';
  if (result.data_contract) {
    root.querySelector('.result-section-title span').textContent = '保留完整数据，选择不同视觉方向';
  }
  if(result.content_core){
    const details=document.createElement('details');details.className='remix-source-review';
    const summary=document.createElement('summary');summary.textContent='本次保留的事实、步骤与规格';details.append(summary);
    for(const [key,label] of [['facts','事实'],['steps','步骤'],['product_specs','规格'],['uncertain','待确认']]){
      const values=result.content_core[key];if(!Array.isArray(values)||!values.length)continue;
      const heading=document.createElement('h4');heading.textContent=label;details.append(heading);
      values.forEach(value=>{const line=document.createElement('p');line.textContent=String(value);details.append(line);});
    }context.prepend(details);
  }
  if(result.claims?.length){const verify=document.createElement('button');verify.type='button';verify.className='remix-next';verify.textContent='单独核实参考图中的数字';const info=document.createElement('p');info.textContent=result.verification?.message||'数字待核实';context.append(info,verify);verify.onclick=async()=>{const finish=beginButton(verify,'正在核实数字…');try{const state=await postCreator('/api/viral-remix/verify',{claims:result.claims.slice(0,3).map(c=>typeof c==='string'?c:JSON.stringify(c))});info.textContent=`${state.message} · 用时${state.seconds}秒`;result.verification=state;storeDraft({});}catch(e){info.textContent=`核实未完成：${e.message}；生成仍会避开这些数字。`;}finally{finish();}};}
  const rawPages=context.querySelectorAll(':scope > p')[1];
  if(rawPages){const pages=document.createElement('div');pages.className='remix-page-list';(result.pages||[]).forEach((page,index)=>{const item=document.createElement('article');item.innerHTML=`<span class="tag">参考图 ${esc(page.page||index+1)}</span><h4>${esc(page.role||'内容页')}</h4><p>信息密度：${esc(page.density||'待判断')}</p><p>${esc(page.missing||'未发现明显缺口')}</p>`;pages.append(item);});rawPages.replaceWith(pages);}
  const report=document.createElement('div');report.className='remix-panel';report.id='remix-report-panel';report.append(root.querySelector('.viral-analysis').closest('.viral-result-card'),context);
  const ideas=root.querySelector('.viral-ideas');ideas.classList.add('remix-panel');ideas.id='remix-ideas-panel';
  const choices=document.createElement('div');choices.className='remix-choices';
  let choiceNode=[...context.querySelectorAll('h3')].find(h=>h.textContent==='确认创作方向');
  while(choiceNode){const next=choiceNode.nextSibling;choices.append(choiceNode);choiceNode=next;}
  choices.prepend(personSetting);
  const textHint=document.createElement('p');
  const updateTextHint=()=>{
    const chosen=choices.querySelector('[name=remix-textMode]')?.value;
    if(refHasLayoutText===true){
      textHint.textContent=chosen==='正常文字'
        ? '原图有标题或文案，默认把文案排进图片；想要纯图可改成「整组无字」。'
        : '原图识别到排版文字；你已经改成「整组无字」，成图不会出现文字。';
    }else if(refHasLayoutText===false){
      textHint.textContent=chosen==='正常文字'||chosen==='封面不要标题文字'
        ? '原图没有标题文案（胶带、包装上的印字不算）。你选了带字模式，新写的文案会排进图片。'
        : '原图没有标题文案（胶带、包装上的印字不算），默认生成无字图片；想要文字可自行更改。';
    }else{
      textHint.textContent='未能确定原图是否有排版文字，请确认下方文字模式。';
    }
  };
  // 独立成行放在选项下方：挤进 label 会被三列网格拆散、被误读成上一项的说明。
  choices.append(textHint);
  updateTextHint();
  choices.querySelector('[name=remix-textMode]')?.addEventListener('change',updateTextHint);
  ideas.prepend(choices);
  const output=document.createElement('div');output.className='remix-panel';output.id='remix-output-panel';output.innerHTML='<div class="remix-output-placeholder"><h3>成图与配文会放在这里</h3><p>选择翻新方案后生成，完成后可下载图片、查看配文方向和标签。</p></div>';
  const tabs=document.createElement('div');tabs.className='remix-result-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','创作结果');
  const panels=[report,ideas,output];
  const selectPanel=index=>{panels.forEach((p,i)=>p.hidden=i!==index);[...tabs.children].forEach((b,i)=>{b.setAttribute('aria-selected',String(i===index));b.tabIndex=i===index?0:-1;});};
  remixSelectPanel=selectPanel;
  ['拆解报告','翻新方案','成图交付'].forEach((label,index)=>{const b=document.createElement('button');b.type='button';b.textContent=`0${index+1} ${label}`;b.setAttribute('role','tab');b.setAttribute('aria-controls',panels[index].id);b.onclick=()=>selectPanel(index);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const next=(index+(e.key==='ArrowRight'?1:2))%3;selectPanel(next);tabs.children[next].focus();}};tabs.append(b);});
  root.replaceChildren(tabs,...panels);selectPanel(0);
  if(saved.choices) for(const [key,value] of Object.entries(saved.choices)){const field=root.querySelector(`[name="remix-${key}"]`);if(field)field.value=value;}
  root.querySelectorAll('.remix-choices select').forEach(field=>field.addEventListener('change',()=>storeDraft({choices:Object.fromEntries([...root.querySelectorAll('.remix-choices select')].map(el=>[el.name.replace('remix-',''),el.value]))})));
  root.querySelectorAll('.viral-generate').forEach(button=>button.addEventListener('click',()=>storeDraft({selectedIdea:button.dataset.idea})));
  for(const generated of saved.generated||[]){
    renderRemixJobResult(generated, {}, output, result, null);
    if(generated.id) fetch(`/api/viral-remix/image/${encodeURIComponent(generated.id)}`).then(r=>r.ok?r.json():null).then(data=>{if(data?.job && output.isConnected && currentAccount?.id === remixOwner) renderRemixJobResult(data.job, {}, output, result, storeDraft)}).catch(()=>{});
  }
  if(saved.generated?.length)selectPanel(2);
  else if(saved.pendingJob?.id){
    // 上次提交的异步任务还没取结果：回到本页（或刷新/切菜单回来）自动续上。
    const stopWaiting = startRemixOutputWait('上一组原创图还在生成，已自动接上进度');
    selectPanel(2);
    pollRemixJob(saved.pendingJob.id, state => {
      const total = state.total || saved.pendingJob.total || 0;
      const made = state.done || 0;
      stopWaiting.setProgress?.(made, total);
      stopWaiting.setStatus?.(total > 1
        ? `正在生成第 ${Math.min(made + 1, total)} 张，共 ${total} 张`
        : '正在生成，通常 30–120 秒');
    }).then(done => {
      const idea = (result.ideas || []).find(item => item.id === saved.selectedIdea) || {id: 'resume', headline: ''};
      renderRemixJobResult(done, idea, output, result, storeDraft);
    }).catch(error => {
      storeDraft({pendingJob: null, pending: false});
      const note = document.createElement('p');
      note.className = 'remix-output-pending';
      note.textContent = window.TaskFailure?.message(error) || '上一组图没有生成完成，请稍后重试。';
      window.TaskFailure?.show(error);
      output.prepend(note);
    }).finally(() => stopWaiting());
  }
  else if(saved.pending){const note=document.createElement('p');note.className='remix-output-pending';note.textContent='上次的原创图生成没有完成，重新点选下面的方案即可再次生成。';output.prepend(note);selectPanel(2);}
  if(result.timings){const duration=document.createElement('p');duration.className='wait-elapsed';duration.textContent=`拆解总计 ${result.timings.total_seconds} 秒 · 视觉与方案 ${result.timings.vision_seconds} 秒 · 数字核实 ${result.timings.verification_seconds||0} 秒`;report.prepend(duration);}
  const next=document.createElement('button');next.type='button';next.className='remix-next';next.textContent='查看三种翻新方案 →';next.onclick=()=>{selectPanel(1);root.scrollIntoView({block:'start',behavior:'smooth'});};report.append(next);
}
window.addEventListener('account-changed',()=>{
  const root=document.querySelector('#viral-remix-result');
  if(!root)return;
  window.RemixSave?.setOwner(currentAccount?.id);
  // 同一账号重复触发的 account-changed（切窗口、钱包刷新等）不要重绘，
  // 否则会把正在看的面板重置回「拆解报告」。
  if(currentAccount?.id && currentAccount.id===remixRenderedOwner && remixRenderedSession) return;
  remixRefineState.clear();remixRefineLoaded.clear();
  root.replaceChildren();root.hidden=true;document.querySelector('#viral-remix-empty').hidden=false;
  remixSelectPanel=null;remixRenderedSession=null;remixRenderedOwner=currentAccount?.id||null;
  if(!currentAccount?.id)return;
  try{const draft=JSON.parse(localStorage.getItem(`viral-remix-draft:${currentAccount.id}`)||'null');if(draft?.result&&draft.sessionId)renderViralRemix(draft.result,draft.sessionId);}catch{}
});
// 拆解改成「提交 → 轮询」之后，参考图先过一遍浏览器端缩放再上传：
// 长边 1600、JPEG q85，和服务端原本的归一化参数一致，画质无损但体积小一个量级，
// 手机上不用再把几 MB 的原图顶上去，任务负载里也只有一个 token。
const REMIX_MAX_EDGE = 1600;
function shrinkRemixImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('图片无法解码，请换一张'));
      image.onload = () => {
        const scale = Math.min(1, REMIX_MAX_EDGE / Math.max(image.width || 1, image.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((image.width || 1) * scale));
        canvas.height = Math.max(1, Math.round((image.height || 1) * scale));
        const context = canvas.getContext('2d');
        if (!context) { reject(new Error('当前浏览器无法处理图片')); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        try { resolve(canvas.toDataURL('image/jpeg', 0.85)); }
        catch (error) { reject(new Error('图片无法处理，请换一张')); }
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function pollRemixAnalysisJob(jobId, onJob) {
  const deadline = Date.now() + 8 * 60 * 1000;
  while (true) {
    const data = await readApiResponse(await fetch(`/api/viral-remix/analysis/${encodeURIComponent(jobId)}`, { headers: { Accept: 'application/json' } }));
    const job = data.job;
    onJob?.(job);
    if (job.status === 'succeeded') return job;
    if (['failed', 'canceled'].includes(job.status)) throw new Error(job.error || '拆解没有完成，积分已退回');
    if (Date.now() > deadline) throw new Error('拆解时间过长，已转后台继续；稍后回到本页可查看结果');
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
}

viralRemixForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (remixHistoryBusy()) { showToast('当前任务进行中，请等待完成后再开始新的创作', 'error'); return; }
  if (!viralFiles.length) {showToast('请先选择参考图','error');return;}
  if (!currentAccount?.id) { showAuth('登录后可拆解参考图。手机号登录返回后需重新选择图片。'); return; }
  // 新一轮拆解先保存旧记录，再清理当前展示，避免新创作期间暂时看到上一轮成图。
  try { await preserveRemixDraft(); } catch (error) { showToast(error.message, 'error'); return; }
  if (currentAccount?.id) {
    localStorage.removeItem(`viral-remix-draft:${currentAccount.id}`);
    remixRefineState.clear(); remixRefineLoaded.clear();
  }
  const oldRoot = document.querySelector('#viral-remix-result');
  oldRoot?.replaceChildren(); if (oldRoot) oldRoot.hidden = true;
  document.querySelector('#viral-remix-empty').hidden = false;
  const button = document.querySelector('#viral-remix-start');
  const finish = beginButton(button, '正在拆解图片结构…');
  try {
    await preserveRemixDraft();
    const images = await Promise.all(viralFiles.map(shrinkRemixImage));
    const reference = await readApiResponse(await fetch('/api/viral-remix/reference', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...sharedApiPayload(), images }),
    }));
    const sessionId = crypto.randomUUID().replaceAll('-', '');
    const queued = await readApiResponse(await fetch('/api/viral-remix/analysis', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...sharedApiPayload(), token: reference.token, sessionId,
        preservePerson: document.querySelector('#viral-preserve-person')?.checked === true,
        goal: [document.querySelector('#viral-remix-goal').value.trim(), viralSourceMeta ? [viralSourceMeta.title ? `原文章标题：${viralSourceMeta.title}` : '', viralSourceMeta.copy ? `原文章文案（新标题与新文案基于这篇二创，换角度重写，不要照抄原文）：\n${viralSourceMeta.copy}` : ''].filter(Boolean).join('\n') : viralOriginalCopy.map((item, i) => `原贴图第${i + 1}张文案：${item.all_text || item.body || item.headline || ''}`).filter(Boolean).join('\n')].filter(Boolean).join('\n'),
      }),
    }));
    const job = await pollRemixAnalysisJob(queued.job.id);
    renderViralRemix(job.result, sessionId);
  } catch (error) { showToast(error.message, 'error'); } finally { finish(); }
});

function tieHistoryBusy() { return !!imageGenerationController || !!window.TieChatHistory?.busy() || !!document.querySelector('#tie-plan')?.disabled || !!document.querySelector('#tie-images')?.disabled; }
document.querySelector('#tie-new')?.addEventListener('click', () => {
  if (tieHistoryBusy()) { showToast('当前任务进行中，请等待完成后再新建', 'error'); return; }
  window.TieChatHistory?.reset(); document.querySelector('#tie-form')?.reset();
  const root = document.querySelector('#tie-result'); root.replaceChildren(); root.hidden = true; document.querySelector('#tie-empty').hidden = false;
});
window.CreationHistory?.register('tie-tu', async item => {
  if (tieHistoryBusy()) { showToast('当前任务进行中，请等待完成后再切换', 'error'); return false; }
  if (item.kind === 'chat') { await window.TieChatHistory.open(item.id); return true; }
  const response = await fetch(`/api/creator/history/plan/${encodeURIComponent(item.id)}`); const data = await response.json(); if (!response.ok) throw new Error(data.detail || '加载失败');
  renderTiePlan(data.item); return true;
});
function remixHistoryBusy() { const key = currentAccount?.id && `viral-remix-draft:${currentAccount.id}`; try { return !!document.querySelector('#viral-remix-start')?.disabled || !!(key && JSON.parse(localStorage.getItem(key) || '{}').pending); } catch { return false; } }
async function preserveRemixDraft() {
  const owner = currentAccount?.id; if (!owner) return;
  const draft = JSON.parse(localStorage.getItem(`viral-remix-draft:${owner}`) || '{}');
  if (!draft.sessionId || !draft.result) return;
  const response = await fetch(`/api/creator/history/analysis/${encodeURIComponent(draft.sessionId)}`, {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({result:draft.result,generated:draft.generated || [],choices:draft.choices || {},selectedIdea:draft.selectedIdea || null})});
  if (!response.ok || currentAccount?.id !== owner) throw new Error('当前创作尚未保存，请稍后重试');
}
document.querySelector('#remix-new')?.addEventListener('click', async () => {
  if (remixHistoryBusy()) { showToast('当前任务进行中，请等待完成后再新建', 'error'); return; }
  try { await preserveRemixDraft(); } catch (error) { showToast(error.message, 'error'); return; }
  if (currentAccount?.id) localStorage.removeItem(`viral-remix-draft:${currentAccount.id}`);
  resetViralRemixImage(); document.querySelector('#viral-remix-goal').value = ''; const root = document.querySelector('#viral-remix-result'); root.replaceChildren(); root.hidden = true; document.querySelector('#viral-remix-empty').hidden = false; remixRenderedSession = null;
});
window.CreationHistory?.register('viral-remix', async item => {
  if (remixHistoryBusy()) { showToast('当前任务进行中，请等待完成后再切换', 'error'); return false; }
  await preserveRemixDraft();
  const response = await fetch(`/api/creator/history/analysis/${encodeURIComponent(item.id)}`); const data = await response.json(); if (!response.ok) throw new Error(data.detail || '加载失败');
  const analysis = data.item; const generated = (analysis.generated || []).filter(job => (!job.status || job.status === 'succeeded') && (job.images?.length || job.url)).map(job => ({...job, images:job.images?.length ? job.images : [job]}));
  const running = (analysis.generated || []).find(job => ['queued', 'running'].includes(job.status));
  if (currentAccount?.id) localStorage.setItem(`viral-remix-draft:${currentAccount.id}`, JSON.stringify({sessionId:item.id,result:analysis.result,choices:analysis.choices || {},selectedIdea:analysis.selectedIdea || null,generated:running ? [] : generated,pending:!!running,pendingJob:running ? {id:running.id,total:running.total} : null}));
  renderViralRemix(analysis.result, item.id); return true;
}, preserveRemixDraft);

const viewMap = {
  home: homePage,
  more: document.querySelector('#more'),
  my: document.querySelector('#my'),
  diagnose: diagnosePage,
  'wechat-plus': document.querySelector('#wechat-plus'),
  'mp-format': document.querySelector('#mp-format'),
  'article-cover': document.querySelector('#article-cover'),
  xiaohongshu: xiaohongshuPage,
  'tie-tu': tieTuPage,
  'viral-remix': viralRemixPage,
  'sticker-extract': document.querySelector('#sticker-extract'),
  'xhs-extract': xhsExtractPage,
  'article-visual': articleVisualPage,
  'one-click-image': document.querySelector('#one-click-image'),
  'wechat-accounts': document.querySelector('#wechat-accounts'),
  'autopublish': document.querySelector('#autopublish'),
  'viral-article': viralArticlePage,
  'douyin-extract': douyinExtractPage,
  'hit-detector': hitDetectorPage,
  morning: morningGenerator,
  report: reportRoot,
  market: document.querySelector('#market'),
  bookshelf: document.querySelector('#bookshelf'),
  'content-factory': document.querySelector('#content-factory'),
  'remove-ai-flavor': document.querySelector('#remove-ai-flavor'),
  skills: document.querySelector('#skills'),
  'video-generate': document.querySelector('#video-generate'),
  'video-remix': document.querySelector('#video-remix'),
  'video-factory': document.querySelector('#video-factory'),
  'mp-stats': document.querySelector('#mp-stats'),
  hotspots: document.querySelector('#hotspots'),
  'topic-library': document.querySelector('#topic-library'),
  benchmark: document.querySelector('#benchmark'),
  lowfans: document.querySelector('#lowfans'),
  'image-board': document.querySelector('#image-board'),
  'video-board': document.querySelector('#video-board'),
  'ops-tools': document.querySelector('#ops-tools'),
  studio: document.querySelector('#studio'),
};

const viewTitles = {
  home: '宇宙第一工作台',
  more: '创作中心',
  my: '我的',
  'wechat-plus': '公众号创作 Plus',
  'mp-format': '公众号排版',
  xiaohongshu: '小红书创作',
  'tie-tu': '微信贴图号',
  'viral-remix': '爆款贴图复刻',
  'sticker-extract': '贴图号内容提取',
  'xhs-extract': '小红书内容提取',
  'article-visual': '爆文转贴图',
  'one-click-image': '一键生图',
  'viral-article': '爆文复刻',
  'mp-stats': '数据复盘',
  'douyin-extract': '抖音内容提取',
  'hit-detector': '爆文检测',
  morning: '早安祝福',
  report: '诊断报告',
  market: 'AI 超市',
  bookshelf: 'AI 书架',
  'content-factory': '爆款成品库',
  'remove-ai-flavor': '去 AI 味',
  skills: '技能库',
  'video-generate': 'AI 视频生成',
  'video-factory': 'AI 视频工厂',
  'video-remix': '爆款视频复刻',
  hotspots: '热点广场',
  'topic-library': '选题灵感库',
  benchmark: '爆款对标',
  lowfans: '低粉爆文',
  'image-board': '低粉爆图',
  'video-board': '低粉爆款视频',
  'ops-tools': '一键起号',
  studio: '共创爆文',
  'wechat-accounts': '公众号管理',
  autopublish: '一键爆文',
};

let factoryOwner = null;
window.addEventListener('account-changed', () => {
  const owner = currentAccount?.id || null;
  if (owner === factoryOwner) return;
  factoryOwner = owner;
  // 切换账号后，所有嵌入 iframe 都可能残留上一账号的 DOM（审计缺陷 D7：
  // bookshelf / topic-library 实测保留旧内容）。已加载的统一重载；
  // 还没加载过的保持懒加载语义，等进入对应视图时按新身份首次加载。
  [['#wechat-accounts-frame', '/wechat-accounts-frame?embed=1'],
   ['#content-factory-frame', '/content-factory-frame?embed=1&v=20261109-pack1'],
   ['#bookshelf-frame', '/bookshelf?embed=1'],
   ['#topic-library-frame', '/topic-library-frame?embed=1'],
   ['#benchmark-frame', '/benchmark-frame?embed=1'],
   ['#video-remix-frame', '/video-remix-frame?embed=1'],
   ['#video-generate-frame', '/video-generate-frame?embed=1'],
   ['#video-factory-frame', '/video-factory-frame?embed=1'],
  ].forEach(([selector, url]) => {
    const frame = document.querySelector(selector);
    if (frame?.hasAttribute('src')) frame.src = url;
  });
  // 创作空间特殊处理：账号「首次就绪」也会触发 account-changed，此时 iframe
  // 可能刚带着榜单深链参数（topic/context/url）加载好，直接重置成 embed=1
  // 会把深链和刚建的项目上下文冲掉（用户反馈"跳回来内容没回填"的真因）。
  // 所以保留当前 src 里的深链参数再重载；只有真正换账号（owner 变化且已有
  // 上一账号）才清空为空白态。
  const studioFrame = document.querySelector('#studio-frame');
  if (studioFrame?.hasAttribute('src')) {
    const keep = new URL(studioFrame.src, location.href);
    const forwarded = new URLSearchParams();
    forwarded.set('embed', '1');
    ['project_id', 'topic', 'context', 'url', 'source', 'type'].forEach((key) => {
      const value = keep.searchParams.get(key);
      if (value) forwarded.set(key, value);
    });
    studioFrame.src = '/studio-frame?' + forwarded.toString();
  }
  // V4.1：极速 iframe 已加载时，若顶层带榜单回填参数也要刷新目标（不能只改地址栏）
  const apFrame = document.querySelector('#autopublish-frame');
  if (apFrame?.hasAttribute('src')) {
    const incoming = new URLSearchParams(location.search);
    if (incoming.has('topic')) {
      const forward = new URLSearchParams();
      forward.set('embed', '1');
      ['topic', 'context', 'url', 'source', 'type'].forEach((key) => {
        if (incoming.has(key)) forward.set(key, incoming.get(key));
      });
      apFrame.src = '/autopublish-frame?' + forward.toString();
    }
  }
});

function pathToView(path) {
  const p = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!p) return 'home';
  if (p === 'morning-generator') return 'morning';
  return Object.prototype.hasOwnProperty.call(viewMap, p) ? p : 'home';
}

window.AppNav = { setActiveView };

function setActiveView(view, updateHash = false) {
  // 切换页面 = 关闭一切临时浮层。低粉爆图/爆图详情抽屉会锁 body overflow，
  // 若从抽屉直接跳到提取页而没关抽屉，目标页整页滚不动、看不到图片。
  // 这里在每次切页时兜底解锁，覆盖所有漏关抽屉的跳转入口。
  if (document.body.style.overflow === 'hidden') document.body.style.overflow = '';
  Object.entries(viewMap).forEach(([name, element]) => { if (element) element.hidden = name !== view; });
  document.querySelectorAll('.app-tabs [data-view]').forEach(item => item.classList.toggle('active', item.dataset.view === view));
  // When returning from central account configuration, refresh the bound account
  // in existing creator frames without reloading (and losing) unsaved work.
  if (view === 'studio' || view === 'autopublish') {
    const id = view === 'studio' ? '#studio-frame' : '#autopublish-frame';
    document.querySelector(id)?.contentWindow?.postMessage(
      {type:'wechat-account-refresh'}, location.origin);
  }
  if (['tie-tu','viral-remix','article-visual'].includes(view)) {
    window.WechatNewspic?.reloadAccounts?.();
  }
  document.querySelector('.app-tabs .shell-mobile-my')?.classList.toggle('active', view === 'my');
  document.querySelector('.app-tabs .shell-mobile-more')?.classList.toggle('active', view === 'more');
  appShell?.classList.toggle('workbench-active', view !== 'home' && view !== 'more' && view !== 'my' && view !== 'diagnose' && view !== 'report' && view !== 'market' && view !== 'hotspots' && view !== 'lowfans' && view !== 'image-board' && view !== 'video-board' && view !== 'benchmark');
  document.body.classList.toggle('market-body', view === 'market');
  document.body.classList.toggle('hotspots-body', view === 'hotspots');
  document.body.classList.toggle('lowfans-body', view === 'lowfans');
  document.body.classList.toggle('topic-library-body', view === 'topic-library');
  document.body.classList.toggle('image-board-body', view === 'image-board');
  document.body.classList.toggle('video-board-body', view === 'video-board');
  document.body.classList.toggle('benchmark-body', view === 'benchmark');
  document.body.classList.toggle('ops-tools-body', view === 'ops-tools');
  // 与 ops-tools 同款宿主钩子：当前无专属 CSS，保留给后续外层壳样式扩展。
  document.body.classList.toggle('studio-body', view === 'studio');
  if (view === 'market') window.MarketView?.ensureLoaded?.();
  if (view === 'wechat-plus') window.WechatPlus?.ensureLoaded?.();
  if (view === 'article-visual') window.ArticleVisual?.ensureLoaded?.();
  if (view === 'viral-article') window.ViralArticle?.ensureLoaded?.();
  if (view === 'bookshelf') {
    const frame=document.querySelector('#bookshelf-frame');
    if(frame && !frame.hasAttribute('src'))frame.src='/bookshelf?embed=1';
  }
  // 文章封面 iframe 此前写死 src，隐藏状态下也会在首屏加载（走一次完整鉴权链）。
  // 改成进入视图时才注入，与其他 iframe 的懒加载口径一致。
  if (view === 'article-cover') {
    const frame = document.querySelector('#article-cover iframe[data-lazy-src]');
    if (frame && !frame.hasAttribute('src')) frame.src = frame.getAttribute('data-lazy-src');
  }
  if (view === 'content-factory') {
    const frame = document.querySelector('#content-factory-frame');
    if (frame && !frame.hasAttribute('src')) frame.src = '/content-factory-frame?embed=1&v=20261109-pack1';
  }
  if (view === 'video-remix') {
    const frame = document.querySelector('#video-remix-frame');
    if (frame && !frame.hasAttribute('src')) frame.src = '/video-remix-frame?embed=1';
  }
  if (view === 'video-generate') {
    const frame = document.querySelector('#video-generate-frame');
    if (frame && !frame.hasAttribute('src')) frame.src = '/video-generate-frame?embed=1';
  }
  if (view === 'video-factory') {
    const frame = document.querySelector('#video-factory-frame');
    if (frame && !frame.hasAttribute('src')) frame.src = '/video-factory-frame?embed=1';
  }
  if (view === 'hotspots') window.HotspotsView?.ensureLoaded?.();
  if (view === 'topic-library') {
    const frame = document.querySelector('#topic-library-frame');
    if (frame && !frame.hasAttribute('src')) frame.src = '/topic-library-frame?embed=1';
  }
  if (view === 'lowfans') window.LowfansView?.ensureLoaded?.();
  if (view === 'image-board') window.ImageBoardView?.ensureLoaded?.();
  if (view === 'video-board') window.VideoBoardView?.ensureLoaded?.();
  else window.VideoBoardView?.closeDetail?.();
  if (view === 'benchmark') { const frame = document.querySelector('#benchmark-frame'); if (frame && !frame.hasAttribute('src')) frame.src = '/benchmark-frame?embed=1'; }
  if (view === 'ops-tools') { const frame = document.querySelector('#ops-tools-frame'); if (frame && !frame.hasAttribute('src')) frame.src = '/ops-tools-frame?embed=1'; }
  if (view === 'wechat-accounts') {
    const frame = document.querySelector('#wechat-accounts-frame');
    // Every visit reloads server state; a newly added binding is visible immediately.
    if (frame) frame.src = '/wechat-accounts-frame?embed=1';
  }
  if (view === 'autopublish') {
    const frame = document.querySelector('#autopublish-frame');
    if (frame && !frame.hasAttribute('src')) {
      // V4.1：榜单回填深链 /autopublish?topic=... 透传给 iframe（与 studio 同口径）
      const incoming = new URLSearchParams(location.search);
      const forward = new URLSearchParams();
      forward.set('embed', '1');
      ['topic', 'context', 'url', 'source', 'type'].forEach((key) => {
        if (incoming.has(key)) forward.set(key, incoming.get(key));
      });
      frame.src = '/autopublish-frame?' + forward.toString();
    }
  }
  if (view === 'studio') {
    const frame = document.querySelector('#studio-frame');
    if (frame && !frame.hasAttribute('src')) {
      // 榜单「去创作」深链 /studio?topic=...&context=... 会在下面 updateHash 段被
      // 改写成 /studio（丢掉 query），所以必须在这里、改写之前，把参数全部透传
      // 给 iframe。iframe 内的 studio.js 从自身 URL 读取并自动建项目回填选题。
      const incoming = new URLSearchParams(location.search);
      const forward = new URLSearchParams();
      forward.set('embed', '1');
      ['project_id', 'topic', 'context', 'url', 'source', 'type'].forEach((key) => {
        if (incoming.has(key)) forward.set(key, incoming.get(key));
      });
      frame.src = '/studio-frame?' + forward.toString();
    }
  }
  if (downloadButton) downloadButton.hidden = view !== 'report';
  if (view === 'morning') syncMorningApiKey();
  const commandTitle = document.querySelector('#command-title');
  if (commandTitle) commandTitle.textContent = viewTitles[view] || '宇宙第一工作台';
  if (updateHash && view !== 'report') {
    const url = view === 'home' ? '/' : `/${view === 'morning' ? 'morning-generator' : view}`;
    if (location.pathname + location.search !== url) {
      // 首次进入用 replace，避免历史里多出一条空白起点；之后每次切视图推一条，
      // 手机返回键才能回到上一页。原来全程 replaceState，历史永远只有一条，
      // 侧滑返回会直接退出站点。
      if (history.state?.view) history.pushState({ view }, '', url);
      else history.replaceState({ view }, '', url);
    }
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  // 当前页的侧栏条目要看得见（审计 D17：1280 下 /market 在折叠区，需下滚 486px）。
  // 顺序很重要：放在 window.scrollTo 之后，否则会被页面滚动覆盖。
  // block:'nearest' 只滚动侧栏这个滚动容器，不牵动页面级滚动。
  const activeTab = document.querySelector('.app-tabs [data-view].active');
  const activeGroup = activeTab?.closest('.nav-group');
  if (activeGroup) {
    // 手风琴分组：切到某视图就展开它所在的组；自动展开不写入用户偏好。
    activeGroup.classList.remove('nav-collapsed');
    activeGroup.querySelector('.nav-group-label')?.setAttribute('aria-expanded', 'true');
  }
  activeTab?.scrollIntoView({ block: 'nearest' });
  // 供各视图在「切回来」时刷新自身（排版页 iframe 的 srcdoc 在 hidden 期间
  // 部分浏览器会失效，切回需要重建）。只通知，不携带任何状态。
  window.dispatchEvent(new CustomEvent('view-changed', {detail: {view}}));
}

document.querySelector('#command-settings')?.addEventListener('click', openWallet);
document.querySelector('[data-more-wallet]')?.addEventListener('click', () => openWallet());
document.querySelector('[data-my-wallet]')?.addEventListener('click', () => openWallet());
document.querySelector('[data-more-community]')?.addEventListener('click', () => document.querySelector('.community-trigger')?.click());

document.addEventListener('click', event => {
  // 全部 [data-view] 点击统一走这一个委托（审计 D11：一次性静态绑定会让
  // 后创建/动态恢复的 tab 节点变成死链）。修饰键点击交给浏览器默认行为，
  // 方便中键/Ctrl 新开标签。
  const jump = event.target.closest('[data-view]');
  if (!jump) return;
  if (jump.matches('a') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0)) return;
  event.preventDefault();
  setActiveView(jump.dataset.view, true);
});

window.addEventListener('popstate', () => setActiveView(pathToView(location.pathname), false));

const initialView = pathToView(location.pathname);
setActiveView(initialView);
// 给初始历史记录种上 view state：否则首次切视图时 history.state 为空走
// replaceState，浏览器返回键直接退出站点（审计 D6）。
history.replaceState({ view: initialView }, '');
window.dispatchEvent(new Event('app-nav-ready'));
refreshConfigStatus();
loadAccount();

/* 全站强制登录：落在 /login 时进入「不可跳过」的登录模式。
   后端页面门禁把未登录的页面请求 302 到这里并带 ?next=原路径；已登录则直接回跳。 */
(function enforceLoginMode() {
  if (location.pathname !== '/login') return;
  const params = new URLSearchParams(location.search);
  let next = params.get('next') || '/';
  // 只接受站内相对路径，杜绝 open redirect（//evil.com、https://… 一律打回首页）
  if (!next.startsWith('/') || next.startsWith('//')) next = '/';
  const closeBtn = document.querySelector('#auth-close');
  const browseBtn = document.querySelector('#auth-browse');
  if (closeBtn) closeBtn.hidden = true;
  if (browseBtn) browseBtn.hidden = true;
  const goBack = () => { location.replace(next); };
  // 登录态已加载完：已登录直接回跳，未登录弹不可关闭的登录框
  initialAccountReady.then(() => {
    if (currentAccount) { goBack(); return; }
    setAuthMode('login');
    showAuth('登录后继续访问，完成后自动返回你刚才的页面。');
  });
  // 用户在弹窗里登录成功后 loadAccount 会派发 account-changed，这里接住回跳
  window.addEventListener('account-changed', () => { if (currentAccount) goBack(); });
})();
if (new URLSearchParams(location.search).has('register')) {
  setAuthMode('register');
  showAuth();
}
// Authing 手机号登录失败/取消后跳回首页：重新弹登录框并提示，参数用完即清，避免刷新反复弹
(function authingReturnError() {
  const url = new URL(location.href);
  if (url.searchParams.get('auth_error') !== 'authing') return;
  if (resumePhoneLogin('authing')) return;
  setAuthMode('login');
  showAuth(true);
  const message = document.querySelector('#auth-error');
  if (message) {
    message.textContent = '手机号登录没有完成（验证码过期或中途取消），请重试，或改用邮箱登录。';
    message.hidden = false;
  }
  url.searchParams.delete('auth_error');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
})();
window.lucide?.createIcons({ attrs: { 'stroke-width': 1.8 } });

document.querySelector('#agent-center-button')?.addEventListener('click', () => { location.href='/agent'; });

