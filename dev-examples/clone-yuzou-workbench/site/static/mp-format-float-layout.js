/* 排版页 v11 · 桌面辅助
   底部操作条已由 CSS 固定居中，这里只做一件事：
   给 workspace 留出底部空间，避免纸张被操作条遮住。 */
(() => {
  const mq = matchMedia('(min-width: 1081px)');
  if (!mq.matches) return;
  const root = document.querySelector('#mp-format');
  if (!root) return;
  const pad = () => {
    if (root.hidden || !mq.matches) return;
    const w = root.querySelector('.mpf-workspace');
    if (w) w.style.paddingBottom = '130px';
  };
  pad();
  window.addEventListener('view-changed', e => { if (e.detail?.view === 'mp-format') requestAnimationFrame(pad); });
  window.addEventListener('resize', pad);
})();
