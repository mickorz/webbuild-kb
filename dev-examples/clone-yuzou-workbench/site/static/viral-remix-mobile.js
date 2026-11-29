/*
 * viral-remix-mobile.js — 爆款贴图复刻移动端增强层（v2 单屏聚焦）
 * ────────────────────────────────────────────────────────────────
 * 纯新增、防御式：不覆盖 app.js 任何逻辑、不改 DOM 里已有节点的内容，
 * 只注入两个移动端组件（顶部进度线 + 吸底镜像主按钮）并同步状态。
 *
 * 约束（用户要求）：
 *   1. 不隐藏/删减任何既有功能 —— 镜像按钮只是 #viral-remix-start 的
 *      「同步替身」（禁用态/文案实时一致），主按钮永远在原位可用；
 *      主按钮滚进视口时镜像自动隐藏，避免双按钮歧义。
 *   2. 低粉爆图「一键提取并复刻」链路（importStickerReferenceFiles →
 *      带图进本页）不经过本层改动，天然不受影响。
 *   3. 桌面端（>760px）：CSS 兜底隐藏注入节点，逻辑全部空转。
 */
(() => {
  'use strict';
  const mq = window.matchMedia('(max-width: 760px)');
  if (mq.matches === undefined) return;

  const start = () => {
    const root = document.querySelector('#viral-remix');
    if (!root) return;

    /* ── 顶部进度线（01 选图 → 02/03 拆解与方案 → 04 成图） ── */
    let progress = root.querySelector('#vrm-progress');
    if (!progress) {
      progress = document.createElement('div');
      progress.id = 'vrm-progress';
      progress.setAttribute('aria-hidden', 'true');
      progress.innerHTML = '<i></i><i></i><i></i>';
      const meta = root.querySelector('.v3-meta');
      if (meta && meta.nextSibling) meta.parentNode.insertBefore(progress, meta.nextSibling);
      else root.prepend(progress);
    }
    const segs = progress.querySelectorAll('i');

    const paintStage = (stage) => { // stage: 1..4
      segs.forEach((seg, i) => {
        seg.className = stage >= i + 2 ? 'done' : (stage === i + 1 ? 'cur' : '');
      });
    };

    const stageOf = () => {
      const empty = root.querySelector('#viral-remix-empty');
      const result = root.querySelector('#viral-remix-result');
      if (result && !result.hidden && !result.querySelector('#remix-report-panel')) return 2;   // 结果区出现，面板尚未装配
      if (result && !result.hidden) {
        const tabs = result.querySelectorAll('.remix-result-tabs [role="tab"]');
        for (let i = 0; i < tabs.length; i++) {
          if (tabs[i].getAttribute('aria-selected') === 'true') return i + 2;                   // 0 拆解报告→2，1 方案→3，2 成图→4
        }
        return 2;
      }
      return empty && !empty.hidden ? 1 : 1;
    };

    const paintAll = () => { if (mq.matches) ensureBackSoon(); paintStage(stageOf()); syncVisible(); };
    const ensureBackSoon = () => queueMicrotask(ensureBack);

    /* ── 分阶段屏幕：切 tab 时把结果屏滚到视口顶部，阶段条+当前屏即整屏 ── */
    let backBtn = null;
    const ensureBack = () => {
      const tabs = root.querySelector('.remix-result-tabs');
      if (!tabs) return;
      /* 关键：返回按钮不能放进 .remix-result-tabs 里——
         app.js 的 selectPanel 按 tabs.children 下标设 aria-selected，
         任何额外子元素都会让高亮错位。放进外层包裹层。 */
      let wrap = document.getElementById('vrm-tabwrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'vrm-tabwrap';
        tabs.parentNode.insertBefore(wrap, tabs);
        wrap.appendChild(tabs);
      }
      if (!backBtn) {
        backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.id = 'vrm-back';
        backBtn.textContent = '‹ 重新选图';
        backBtn.setAttribute('aria-label', '返回上传页重新选图');
        backBtn.onclick = () => {
          const form = root.querySelector('.skill-form-col');
          (form || root).scrollIntoView({ block: 'start', behavior: 'smooth' });
        };
        wrap.insertBefore(backBtn, tabs);
      }
    };
    new MutationObserver(() => {
      if (mq.matches) { ensureBack(); paintAll(); }
    }).observe(root, { childList: true, subtree: false });
    root.addEventListener('click', (e) => {
      const tab = e.target.closest('.remix-result-tabs [role="tab"]');
      if (!tab || !mq.matches) return;
      setTimeout(() => {
        const panel = root.querySelector('#viral-remix-result');
        if (panel && !panel.hidden) panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
        ensureBack(); paintAll();
      }, 60);
    });

    /* 结果区任何 hidden / aria-selected 变化都可能是切阶段（含历史创作回填） */
    new MutationObserver(paintAll).observe(root, {
      subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-selected'], childList: true,
    });
    // 首次绘制延后到 syncVisible 定义之后（见下方）

    /* ── 吸底镜像主按钮 ── */
    const dock = document.createElement('div');
    dock.id = 'vrm-dock';
    const mirror = document.createElement('button');
    mirror.type = 'button';
    dock.append(mirror);
    root.append(dock);

    const primary = () => root.querySelector('#viral-remix-start');
    const syncMirror = () => {
      const btn = primary();
      if (!btn) { mirror.textContent = '开始拆解 →'; return; }
      mirror.textContent = btn.textContent || '开始拆解 →';
      mirror.disabled = !!btn.disabled;
    };
    mirror.addEventListener('click', () => {
      const btn = primary();
      if (btn && !btn.disabled) btn.click();
    });
    if (primary()) new MutationObserver(syncMirror).observe(primary(), {
      attributes: true, attributeFilter: ['disabled'], childList: true, characterData: true, subtree: true,
    });
    syncMirror();

    /* 主按钮进入视口 → 镜像让位；离开视口 → 镜像回归。
       结果阶段（拆解报告/翻新方案/成图交付）结果区有自己的主操作，dock 一律让位；
       只有停留在表单阶段且主按钮不可见时才出现。 */
    const syncVisible = () => {
      const btn = primary();
      if (!btn || !mq.matches) { dock.dataset.off = mq.matches ? '' : '1'; return; }
      if (!root.hidden && stageOf() > 1) { dock.dataset.off = '1'; return; }
      const r = btn.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      dock.dataset.off = (r.top < vh && r.bottom > 0 && !btn.closest('[hidden]')) ? '1' : '';
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(syncVisible, { threshold: 0.1 });
      const watch = () => { const b = primary(); if (b) io.observe(b); };
      watch();
      setInterval(watch, 3000); // 结果区重绘会重建 tab，但主按钮节点不变；低频兜底重挂
    } else {
      window.addEventListener('scroll', syncVisible, { passive: true });
    }
    mq.addEventListener?.('change', syncVisible);
    window.addEventListener('resize', syncVisible, { passive: true });
    paintAll();       // 首次绘制进度线 + dock 状态
    syncVisible();

    /* 切到本页时重算一次（SPA section 由 hidden 控制） */
    new MutationObserver(() => { if (!root.hidden) { paintAll(); syncVisible(); } })
      .observe(root, { attributes: true, attributeFilter: ['hidden'] });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
