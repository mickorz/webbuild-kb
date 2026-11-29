/* 贴图号 手机端增量层：把低频字段折进「更多设置」，CTA 搬进底部 dock。
   原则：只移动节点、不删除节点；所有 ID 保留，app.js 的 querySelector 逻辑不受影响。
   桌面（>760px）自动还原原始 DOM 结构，等于零改动。 */
(function () {
  if (!document.querySelector('#tie-tu')) return;
  const form = document.querySelector('#tie-form');
  if (!form) return;
  const mq = window.matchMedia('(max-width: 760px)');
  let applied = false;
  const moves = [];   // [{el, parent, next}] 还原锚点
  const created = []; // 本层新建的节点

  const pick = (sel) => form.querySelector(sel) || document.querySelector(sel);
  const remember = (el) => { if (el && el.parentNode) moves.push({ el, parent: el.parentNode, next: el.nextSibling }); };

  function buildStatic() {
    const sec = form.querySelector('.form-section');
    const topicLabel = pick('#tie-topic')?.closest('label');
    const countLabel = pick('#tie-count')?.closest('label');
    const grids = sec ? [...sec.querySelectorAll('.field-grid')] : [];
    const reqLabel = pick('#tie-requirements')?.closest('label');
    const textLabel = pick('#tie-text-mode')?.closest('label.field-wide');
    const consWrap = document.querySelector('#tie-consistency-wrap');

    // ① 快捷行业 chips
    const quick = document.createElement('div');
    quick.className = 'ttm-quick';
    ['生活方式', '健康养生', '家居收纳', '职场成长'].forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t;
      b.addEventListener('click', () => {
        const ind = pick('#tie-industry');
        if (ind) ind.value = t;
        [...quick.children].forEach((x) => x.classList.toggle('on', x === b));
      });
      quick.appendChild(b);
    });
    created.push(quick);

    // ② 数量行：stepper + 原数量 label（input 原样保留，change 事件照发）
    const countRow = document.createElement('div');
    countRow.className = 'ttm-count-row';
    if (!countLabel) countRow.setAttribute('hidden', '');
    const minus = document.createElement('button');
    minus.type = 'button'; minus.className = 'ttm-step'; minus.textContent = '−';
    const plus = document.createElement('button');
    plus.type = 'button'; plus.className = 'ttm-step'; plus.textContent = '＋';
    const bump = (d) => {
      const input = pick('#tie-count');
      if (!input) return;
      const v = Math.min(12, Math.max(1, (Number(input.value) || 1) + d));
      input.value = String(v);
      input.dispatchEvent(new Event('change', { bubbles: true })); // syncTieConsistency 依赖
    };
    minus.addEventListener('click', () => bump(-1));
    plus.addEventListener('click', () => bump(1));
    countRow.append(minus, countLabel, plus);
    created.push(countRow);

    // ③ 折叠层：想法 / 行业·读者 / 内容类型 / 人物·风格 / 图片文字 / 人物一致性
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'ttm-toggle';
    toggle.innerHTML = '<span>更多设置</span><span class="ttm-hint">想法 · 行业 · 风格 · 文字</span><span class="ttm-caret">▾</span>';
    const fold = document.createElement('div');
    fold.className = 'ttm-fold';
    const inner = document.createElement('div');
    inner.className = 'ttm-fold-inner';
    fold.appendChild(inner);
    toggle.addEventListener('click', () => {
      const open = !fold.classList.contains('open');
      fold.classList.toggle('open', open);
      toggle.classList.toggle('open', open);
    });
    created.push(toggle, fold);

    return { topicLabel, reqLabel, grids, textLabel, consWrap, countRow, quick, toggle, fold, inner };
  }

  function apply() {
    if (applied || !mq.matches) return;
    const p = buildStatic();
    if (!p.topicLabel || !p.grids.length) return;
    applied = true;

    // 记录被搬走的原有节点
    [p.reqLabel, ...p.grids, p.textLabel, p.consWrap].forEach((el) => { if (el) remember(el); });
    remember(p.topicLabel); remember(pick('#tie-count')?.closest('label'));

    // 主题之后：chips → 数量行 → 折叠层
    p.topicLabel.insertAdjacentElement('afterend', p.quick);
    p.quick.insertAdjacentElement('afterend', p.countRow);
    p.countRow.insertAdjacentElement('afterend', p.toggle);
    p.toggle.insertAdjacentElement('afterend', p.fold);
    // 数量 label 从第 2 个 grid 里搬出
    const countLabel = pick('#tie-count')?.closest('label');
    if (countLabel) p.countRow.insertBefore(countLabel, p.countRow.lastElementChild);
    // 其余进折叠层
    [p.reqLabel, p.grids[0], p.grids[1], p.grids[2], p.textLabel, p.consWrap]
      .forEach((el) => { if (el) p.inner.appendChild(el); });

    // dock：真正的 #tie-plan 按钮住进来（禁用态/文案/事件全部原样）
    const planBtn = pick('#tie-plan');
    if (planBtn) {
      remember(planBtn);
      const dock = document.createElement('div');
      dock.className = 'ttm-dock';
      dock.appendChild(planBtn);
      form.appendChild(dock);
      created.push(dock);
    }
    document.querySelector('#tie-tu').classList.add('ttm-on');
  }

  function undo() {
    if (!applied) return;
    applied = false;
    for (let i = moves.length - 1; i >= 0; i--) {
      const m = moves[i];
      if (m.parent) m.parent.insertBefore(m.el, m.next);
    }
    moves.length = 0;
    created.forEach((n) => n.remove());
    created.length = 0;
    document.querySelector('#tie-tu').classList.remove('ttm-on');
  }

  const onChange = () => (mq.matches ? apply() : undo());
  if (mq.addEventListener) mq.addEventListener('change', onChange); else mq.addListener(onChange);
  onChange();
})();
