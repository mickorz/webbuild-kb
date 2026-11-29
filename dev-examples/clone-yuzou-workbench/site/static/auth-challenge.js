/* Registration-only Turnstile; a fresh single-use token for each submission.
   2026-11-22 起停用：国内网络下 challenges.cloudflare.com 的验证 iframe 加载不出来，
   只留一个永远转圈的「正在验证…+ Cloudflare 云」窄条，手机电脑都丑。
   而服务端 checkTurnstile 本就 fail-open（空 token 直接放行），真正的机器人防护是
   邮箱验证码 + 注册限频 + honeypot。故整个组件短路：不加载脚本、不渲染、永远返回空 token。
   要恢复把 DISABLED 改成 false 即可。 */
(() => {
  const DISABLED = true;
  let siteKey = '', widget = null, token = '', currentAction = '', ready;
  let pendingResolve, pendingReject, failure = null, lastReport = '', lastReportAt = 0;
  const host = () => document.querySelector('#auth-challenge');
  function showFailure(code) {
    token = '';
    const safeCode = /^\d{3,8}$/.test(String(code)) ? String(code) : (['script_load', 'timeout', 'expired'].includes(code) ? code : 'unknown');
    failure = new Error(`安全验证暂时不可用${/^\d+$/.test(safeCode) ? `（错误码 ${safeCode}）` : ''}，已自动跳过，您可以直接继续；想重试请点下方按钮。`);
    const note = host()?.querySelector('.auth-verification-note');
    if (note) note.textContent = failure.message;
    const retry = document.querySelector('#auth-challenge-retry');
    if (retry) retry.hidden = false;
    const report = `${currentAction}:${safeCode}`;
    if (report !== lastReport || Date.now() - lastReportAt > 30000) {
      lastReport = report; lastReportAt = Date.now();
      fetch('/api/auth/challenge-diagnostic', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:safeCode, action:currentAction || 'register_email'}), keepalive:true}).catch(() => {});
    }
    pendingReject?.(failure); pendingResolve = pendingReject = null;
    return failure;
  }
  function clearFailure() {
    failure = null;
    const note = host()?.querySelector('.auth-verification-note');
    if (note) note.textContent = '验证通过后即可继续';
    const retry = document.querySelector('#auth-challenge-retry');
    if (retry) retry.hidden = true;
  }
  function load() {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      window.universeTurnstileReady = resolve;
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=universeTurnstileReady&render=explicit';
      script.async = true;
      script.onerror = () => { ready = null; script.remove(); reject(showFailure('script_load')); };
      document.head.append(script);
    });
    return ready;
  }
  async function render(action) {
    if (!siteKey) return;
    await load();
    if (currentAction === action && widget !== null) return;
    if (widget !== null) window.turnstile.remove(widget);
    token = ''; currentAction = action;
    const widgetHost = document.querySelector('#auth-challenge-widget');
    widget = window.turnstile.render(widgetHost, {
      sitekey: siteKey, action, theme: 'light', language: 'zh-CN', size: widgetHost.clientWidth < 300 ? 'compact' : 'flexible',
      callback: value => { clearFailure(); token = value; pendingResolve?.(value); pendingResolve = pendingReject = null; },
      'expired-callback': () => { showFailure('expired'); },
      'error-callback': code => { showFailure(code); return true; },
    });
  }
  window.AuthChallenge = {
    configure(config) { if (DISABLED) return; siteKey = config.turnstile_site_key || ''; },
    async mode(mode) {
      const el = host(); if (!el) return;
      if (DISABLED) { el.hidden = true; return; }
      el.hidden = mode !== 'register' || !siteKey;
      if (mode === 'register' && siteKey) {
        try { await render('register_email'); }
        catch (error) { host().querySelector('.auth-verification-note').textContent = error.message; }
      }
    },
    async getToken(action) {
      if (DISABLED || !siteKey) return '';
      host().hidden = false;
      if (failure) return '';
      await render(action);
      if (failure) return '';
      if (token) return token;
      // fail-open：验证组件不可用时绝不拦注册，直接放行（后端本就不强校验 token）
      return new Promise((resolve) => {
        pendingResolve = resolve;
        pendingReject = () => resolve('');
        setTimeout(() => {
          if (pendingResolve === resolve) { showFailure('timeout'); resolve(''); }
        }, 20000);
      });
    },
    reset() {
      token = '';
      if (!DISABLED && widget !== null && !failure) window.turnstile.reset(widget);
    },
  };
  document.querySelector('#auth-challenge-retry')?.addEventListener('click', async () => {
    if (DISABLED) return;
    clearFailure();
    const error = document.querySelector('#auth-error'); if (error) error.hidden = true;
    try {
      if (widget !== null) window.turnstile.reset(widget);
      else await render(currentAction || 'register_email');
    } catch (error) { if (!failure) showFailure('unknown'); }
  });
})();
