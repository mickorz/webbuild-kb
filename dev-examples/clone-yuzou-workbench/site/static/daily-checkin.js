(() => {
  const cards = [...document.querySelectorAll('[data-checkin]')];
  if (!cards.length) return;
  let checked = false, pending = false, sequence = 0, signedIn = false, unavailable = false, lastAutoLoad = 0;
  // 北京时间的自然日：页面不关也跨得过去，不靠切标签页才发现新的一天。
  const beijingToday = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  let checkinDate = beijingToday();
  function paint(message = '') {
    cards.forEach(card => {
      const button = card.querySelector('[data-checkin-button]');
      const detail = card.querySelector('[data-checkin-detail]');
      const feedback = card.querySelector('[data-checkin-message]');
      const title = card.querySelector('.daily-checkin-copy strong');
      const sidebar = card.classList.contains('daily-checkin-sidebar');
      button.disabled = pending || checked;
      button.textContent = pending ? '签到中…' : checked ? '今日已签到' : unavailable ? '重试' : signedIn ? '签到领 5 分' : '登录后签到';
      title.textContent = sidebar && checked ? '今日已签到' : '每日签到';
      detail.textContent = checked ? (sidebar ? '明天可继续领 5 积分' : '明天再来，继续领取') : '每天领取 5 积分';
      feedback.textContent = message;
      card.classList.toggle('is-checked', checked);
    });
  }
  async function load() {
    const current = ++sequence;
    lastAutoLoad = Date.now();
    try {
      const response = await fetch('/api/checkin', {credentials:'same-origin', cache:'no-store'});
      if (current !== sequence) return;
      if (response.status === 401) { signedIn = false; checked = false; checkinDate = beijingToday(); unavailable = false; paint(); return; }
      if (!response.ok) throw new Error('签到状态暂不可用');
      const data = await response.json();
      if (current !== sequence) return;
      signedIn = true; unavailable = false; checked = !!data.checked_in;
      checkinDate = beijingToday(); paint();
    } catch { if (current === sequence) { unavailable = true; checked = false; paint('签到状态暂不可用，请稍后重试'); } }
  }
  cards.forEach(card => card.querySelector('[data-checkin-button]').addEventListener('click', async () => {
    if (pending || checked) return;
    if (unavailable) { load(); return; }
    if (!signedIn) {
      if (typeof showAuth === 'function') showAuth(true);
      else location.href = '/';
      return;
    }
    pending = true; paint();
    const requestSequence = sequence;
    try {
      const response = await fetch('/api/checkin', {method:'POST', credentials:'same-origin'});
      const data = await response.json();
      if (sequence !== requestSequence) return;
      if (response.status === 401) { signedIn = false; throw new Error('请先登录后签到'); }
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '签到未完成，请重试');
      checked = !!data.checked_in;
      checkinDate = beijingToday();
      if (typeof renderWallet === 'function') renderWallet(data.wallet);
      if (typeof refreshWallet === 'function') refreshWallet().catch(() => {});
      if (location.pathname === '/wallet') { try { sessionStorage.setItem('daily-checkin-credited', data.credited ? '1' : '0'); } catch {} location.reload(); return; }
      paint(data.credited ? '+5 积分已到账' : '今天已经签到');
    } catch (error) { if (sequence === requestSequence) paint(error.message || '签到未完成，请重试'); }
    finally { pending = false; paint(cards[0].querySelector('[data-checkin-message]').textContent); }
  }));
  window.addEventListener('account-changed', () => { checked = false; load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastAutoLoad > 20000) load(); });
  // 未登录（signedIn=false，401）或今日已签到（checked=true）都不再定时轮询：
  // 一天只签到一次，签到后状态已在本地维护，无需每分钟打鉴权。
  // 跨北京时间零点由自然日比对恢复，不依赖用户切标签页；隐藏时只重置本地状态，
  // 真正发请求等页面可见，避免后台标签页还在打鉴权。
  setInterval(() => {
    if (beijingToday() !== checkinDate) {
      checkinDate = beijingToday(); checked = false; paint();
    }
    if (!document.hidden && !pending && signedIn && !checked) load();
  }, 60000);
  paint(); load().then(() => { try { const flag = sessionStorage.getItem('daily-checkin-credited'); if (flag !== null) { sessionStorage.removeItem('daily-checkin-credited'); paint(flag === '1' ? '+5 积分已到账' : '今天已经签到'); } } catch {} });
})();
