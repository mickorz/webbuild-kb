/* 数据复盘（内测，站长本人）：涨粉趋势 + 文章第 1/3/7 天同龄复盘。
   数据源 /api/mp-stats/summary，只读本地 PG，不在前端直连微信接口。 */
(() => {
  'use strict';

  const root = document.querySelector('#mp-stats');
  if (!root) return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  const fmt = (n) => (Number(n) || 0).toLocaleString('zh-CN');

  function sparkline(trend) {
    if (!trend.length) return '';
    const w = 560, h = 90, pad = 6;
    const vals = trend.map((d) => d.cumulate || 0);
    const min = Math.min(...vals), max = Math.max(...vals);
    const span = (max - min) || 1;
    const pts = vals.map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / Math.max(vals.length - 1, 1);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const nets = trend.map((d) => d.net || 0);
    const last = trend[trend.length - 1];
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">
      <polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2" opacity=".8"/>
      <text x="${pad}" y="${h - 1}" font-size="10" opacity=".55">${esc(trend[0].date)} ~ ${esc(last.date)}　粉丝 ${fmt(last.cumulate)}（今日${nets[nets.length - 1] >= 0 ? '+' : ''}${fmt(nets[nets.length - 1])}）</text>
    </svg>`;
  }

  function milestoneCell(review, age, prev) {
    const m = (review.milestones || []).find((x) => x.age === age);
    if (!m) return `<td style="opacity:.4">—</td>`;
    const prevM = prev && (prev.milestones || []).find((x) => x.age === age);
    let delta = '';
    if (prevM) {
      const d = m.read_user - prevM.read_user;
      const pct = prevM.read_user ? Math.round((d / prevM.read_user) * 100) : null;
      delta = `<small style="opacity:.65">${d >= 0 ? '↑' : '↓'}${pct === null ? fmt(d) : `${fmt(d)} (${pct > 0 ? '+' : ''}${pct}%)`}</small>`;
    }
    return `<td><strong>${fmt(m.read_user)}</strong> 阅读${delta}<br><small style="opacity:.65">分享 ${fmt(m.share_user)} · 净涨粉 ${m.net_followers >= 0 ? '+' : ''}${fmt(m.net_followers)}</small></td>`;
  }

  function configCard(cfg) {
    // 无论是否已配置都要渲染输入框：以前 configured=true 时整张卡片消失，
    // 一旦存进一条错误凭证（例如把邮箱填进 AppID），用户就彻底没了修改入口。
    // AppID 合法性由 wx 前缀判断，避免后端「非空即已配置」被脏数据骗过。
    const configured = !!cfg?.configured;
    const appidOk = typeof cfg?.appid_masked === 'string' && /^wx/i.test(cfg.appid_masked);
    const state = configured && appidOk
      ? `<p style="margin:0 0 12px;font-size:13px;color:var(--accent,#16a34a)">当前 AppID：${esc(cfg.appid_masked)}。如需更换，直接在下方填入新的即可。</p>`
      : `<p style="margin:0 0 12px;font-size:13px;color:#b45309">${configured ? '已存的凭证不是有效 AppID（应以 wx 开头），采集无法进行，请重新填写。' : '尚未配置公众号凭证，采集不会运行。'}</p>`;
    return `<div class="glass-card" style="padding:24px;margin-bottom:16px;border:1px solid ${configured && appidOk ? 'var(--border,#ddd)' : 'rgba(180,83,9,.35)'}">
      <h2 style="margin:0 0 8px;font-size:18px">${configured && appidOk ? '公众号凭证' : '① 配置公众号凭证'}</h2>
      ${state}
      <p style="margin:0 0 12px;line-height:1.8;font-size:13px;opacity:.8">
        公众号后台（mp.weixin.qq.com）→「设置与开发」→「基本配置」：<br>
        复制 <strong>开发者ID(AppID)</strong>（wx 开头）和 <strong>开发者密码(AppSecret)</strong>（点「重置」后可见，记得保存到本地）。<br>
        并在「基本配置 → IP 白名单」里加上 <code style="user-select:all">116.62.241.51</code>
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;max-width:460px">
        <input id="mp-stats-appid" placeholder="AppID，如 wx1234567890abcdef" style="padding:10px 12px;border-radius:10px;border:1px solid var(--border, #ddd);font-size:14px">
        <input id="mp-stats-secret" type="password" placeholder="AppSecret" style="padding:10px 12px;border-radius:10px;border:1px solid var(--border, #ddd);font-size:14px">
        <div style="display:flex;gap:8px">
          <button id="mp-stats-save" style="padding:10px 18px;border-radius:10px;border:0;background:var(--accent, #16a34a);color:#fff;font-size:14px;cursor:pointer">${configured && appidOk ? '更新并验证' : '保存并验证'}</button>
        </div>
        <p id="mp-stats-config-msg" style="margin:0;font-size:13px;min-height:18px"></p>
      </div>
    </div>`;
  }

  function bindConfigCard() {
    const btn = root.querySelector('#mp-stats-save');
    if (!btn) return;
    const msg = root.querySelector('#mp-stats-config-msg');
    btn.onclick = async () => {
      const appid = root.querySelector('#mp-stats-appid').value.trim();
      const secret = root.querySelector('#mp-stats-secret').value.trim();
      if (!appid || !secret) { msg.textContent = '两个都要填'; msg.style.color = '#b45309'; return; }
      btn.disabled = true; msg.textContent = '保存并验证中…'; msg.style.color = '';
      try {
        const saveResp = await fetch('/api/mp-stats/credentials', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appid, secret }),
        });
        if (!saveResp.ok) throw new Error((await saveResp.json()).detail || `HTTP ${saveResp.status}`);
        const verify = await (await fetch('/api/mp-stats/verify', { method: 'POST', credentials: 'include' })).json();
        msg.textContent = verify.message;
        msg.style.color = verify.ok ? '' : '#b45309';
        if (verify.ok) setTimeout(load, 800);
      } catch (err) {
        msg.textContent = `失败：${err.message}`; msg.style.color = '#b45309';
      } finally { btn.disabled = false; }
    };
  }

  function render(data, cfg) {
    const articles = data.articles || [];
    const rows = articles.map((a, i) => {
      const prev = articles[i + 1]; // 按发布时间倒序，i+1 是上一篇
      return `<tr>
        <td style="text-align:left">${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title || '未命名')}</a>` : esc(a.title || '未命名')}<br><small style="opacity:.6">${esc(a.publish_date)}</small></td>
        ${[1, 3, 7].map((age) => milestoneCell(a.review, age, prev && prev.review)).join('')}
      </tr>`;
    }).join('');
    const lastErr = (data.last_runs || []).find((r) => r.error);
    root.innerHTML = `
      ${configCard(cfg || {})}
      <div class="glass-card" style="padding:24px;margin-bottom:16px">
        <h2 style="margin:0 0 4px;font-size:18px">账号涨粉 · 近 30 天</h2>
        ${data.follower_trend && data.follower_trend.length
          ? sparkline(data.follower_trend)
          : '<p style="opacity:.6;margin:8px 0">暂无采集数据，每天 09:30 自动采集（数据 T+1）。</p>'}
      </div>
      <div class="glass-card" style="padding:24px">
        <h2 style="margin:0 0 12px;font-size:18px">文章同龄复盘（第 1 / 3 / 7 天）</h2>
        ${rows
          ? `<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:14px">
              <thead><tr><th style="text-align:left">文章</th><th>第 1 天</th><th>第 3 天</th><th>第 7 天</th></tr></thead>
              <tbody>${rows}</tbody></table></div>`
          : '<p style="opacity:.6;margin:8px 0">还没有已发布的公众号文章。文章在公众号后台群发后，第二天开始有数据。</p>'}
        ${!data.configured ? '<p style="color:#b45309;margin-top:12px">⚠️ 服务端未配置公众号 WECHAT_APPID / WECHAT_APP_SECRET，采集不会运行。</p>' : ''}
        ${lastErr ? `<p style="opacity:.6;margin-top:12px">最近一次采集异常：${esc(lastErr.error)}</p>` : ''}
      </div>`;
    bindConfigCard();
  }

  async function load() {
    root.innerHTML = '<div class="glass-card" style="padding:32px;text-align:center;opacity:.6">加载中…</div>';
    try {
      const [summaryResp, credResp] = await Promise.all([
        fetch('/api/mp-stats/summary', { credentials: 'include' }),
        fetch('/api/mp-stats/credentials', { credentials: 'include' }),
      ]);
      if (summaryResp.status === 401) throw new Error('请先登录站长账号');
      if (!summaryResp.ok) throw new Error(`HTTP ${summaryResp.status}`);
      const cfg = credResp.ok ? await credResp.json() : {};
      render(await summaryResp.json(), cfg);
    } catch (err) {
      root.innerHTML = `<div class="glass-card" style="padding:24px;color:#b45309">数据复盘加载失败：${esc(err.message)}</div>`;
    }
  }

  document.addEventListener('view-changed', (e) => { if (e.detail?.view === 'mp-stats') load(); });
  // 兜底：有些入口不派发 view-changed，直接监听 hash/显示状态
  new MutationObserver(() => { if (!root.hidden && root.dataset.loaded !== '1') { root.dataset.loaded = '1'; load(); } })
    .observe(root, { attributes: true, attributeFilter: ['hidden'] });
  // 直达 URL：app.js 先于本脚本把区块设为可见，hidden 不会再变化，
  // observer 不会触发 —— 注册完立刻按当前可见状态判断一次。
  if (!root.hidden && root.dataset.loaded !== '1') { root.dataset.loaded = '1'; load(); }
})();
