(() => {
  function legacyCopy(text) {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed'; el.style.top = '-9999px'; el.style.opacity = '0';
    document.body.append(el);
    const selection = document.getSelection();
    const saved = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (/ipad|iphone|ipod/i.test(navigator.userAgent)) {
      el.contentEditable = 'true'; el.readOnly = true;
      const range = document.createRange(); range.selectNodeContents(el);
      selection.removeAllRanges(); selection.addRange(range);
      el.setSelectionRange(0, 999999);
    } else {
      el.focus(); el.select();
    }
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    el.remove();
    if (saved && selection) { selection.removeAllRanges(); selection.addRange(saved); }
    return ok;
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch (e) { /* 国产浏览器/WebView 下 writeText 常被权限拒绝，落到 execCommand */ }
    if (legacyCopy(text)) return;
    throw new Error('复制失败，请长按文字全选后手动复制');
  }
  function render(job, options = {}) {
    const panel = document.createElement('section'); panel.className = 'remix-publication';
    if (!job.id && !options.endpoint) { panel.textContent = '这条旧记录缺少任务编号，暂时无法生成配文。'; return panel; }
    let data = job.publication;
    const endpoint = options.endpoint || `/api/viral-remix/image/${encodeURIComponent(job.id)}/publication`;
    function paint() {
      const savedInstruction = panel.dataset.instruction || '';
      panel.replaceChildren();
      const head = document.createElement('h3'); head.textContent = options.context ? '标题与配文' : '发布文案'; panel.append(head);
      const tip = document.createElement('p'); tip.textContent = options.context ? '根据卡片计划生成 3 个标题、配文和标签，可编辑复制。离开页面前请保存内容。' : '根据这组图片生成，可编辑后保存。'; panel.append(tip);
      if (!data && !options.context) { const empty = document.createElement('p'); empty.textContent = '这组图片还没有发布文案，可点击下方按钮生成。'; panel.append(empty); }
      const modeBox = document.createElement('div'); modeBox.className = 'remix-generation-options';
      const isRemix = !options.endpoint || options.endpoint.startsWith('/api/viral-remix/');
      if (isRemix && (job.images || []).length === 1) {
        const subjectLabel = document.createElement('label'); subjectLabel.textContent = '当前图片主题（可选）';
        const subject = document.createElement('input'); subject.maxLength = 100; subject.value = panel.dataset.subject || '';
        subject.placeholder = '例如：图片中人物的姓名或图片主题'; subject.setAttribute('aria-label', '当前图片主题');
        subject.addEventListener('input', () => { panel.dataset.subject = subject.value; }); subjectLabel.append(subject);
        const hint = document.createElement('p'); hint.textContent = '人物身份不明确时请填写，文案将围绕这张图展开。'; subjectLabel.append(hint); modeBox.append(subjectLabel);
      }
      const instructionLabel = document.createElement('label'); instructionLabel.textContent = '自定义要求（可选）';
      const instruction = document.createElement('textarea'); instruction.className = 'remix-copy-instruction'; instruction.maxLength = 500; instruction.rows = 3; instruction.value = savedInstruction;
      instruction.placeholder = '不填则自动生成；如果有要求，直接写在这里，例如：配文扩展到300字，语气更口语'; instruction.setAttribute('aria-label', '文案自定义要求'); instructionLabel.append(instruction); modeBox.append(instructionLabel); panel.append(modeBox);
      instruction.addEventListener('input', () => { panel.dataset.instruction = instruction.value; });
      let titles = [], body, tags;
      if (data) {
        if (data.review_notice) { const notice = document.createElement('p'); notice.className = 'remix-copy-review-notice'; notice.style.fontSize = '12px'; notice.textContent = data.review_notice; panel.append(notice); }
        const label = document.createElement('strong'); label.textContent = '标题备选 · 每条最多20字'; panel.append(label);
        data.titles.forEach((title, index) => {
          const row = document.createElement('div'); row.className = 'remix-copy-row';
          const input = document.createElement('input'); input.value = title; input.maxLength = 20; input.setAttribute('aria-label', `标题 ${index + 1}`); titles.push(input);
          const button = document.createElement('button'); button.type = 'button'; button.textContent = '复制'; button.onclick = () => copyText(input.value).then(() => { message.textContent = '标题已复制'; }).catch(e => { message.textContent = e.message; });
          row.append(input, button); panel.append(row);
        });
        const bodyLabel = document.createElement('label'); bodyLabel.textContent = '配文'; body = document.createElement('textarea'); body.value = data.body; body.maxLength = 3000; body.rows = 5; bodyLabel.append(body); panel.append(bodyLabel);
        const tagsLabel = document.createElement('label'); tagsLabel.textContent = '推荐标签（用空格分隔）'; tags = document.createElement('input'); tags.value = data.tags.map(t => '#' + t).join(' '); tagsLabel.append(tags); panel.append(tagsLabel);
      }
      const message = document.createElement('p'); message.setAttribute('role', 'status'); panel.append(message);
      const generateRequest = async (button) => {
        if (data && !confirm('重新生成会替换已保存的标题和文案，继续吗？')) return;
        button.disabled = true; message.textContent = '正在生成标题和文案，请稍候…';
        try { const instructionValue = panel.dataset.instruction || ''; const response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(options.context ? {context:options.context, instruction:instructionValue} : {instruction:instructionValue, subject:panel.dataset.subject || ''})}); const result = await response.json(); window.PointsNotice?.fromResponse(response, result); if (!response.ok) throw new Error(result.detail || '生成失败'); data = result.publication; job.publication = data; panel.dataset.instruction = instructionValue; paint(); if (typeof refreshWallet === 'function') refreshWallet(); } catch(e) {
          message.textContent = /仍在执行上一条/.test(e.message) ? '上一条还在生成中，请稍等再试' : e.message;
        } finally { button.disabled = false; }
      };
      const generate = document.createElement('button'); generate.type = 'button'; generate.className = 'remix-primary-generate'; generate.textContent = data ? '重新生成标题和文案 · 1积分' : '生成标题和文案 · 1积分'; generate.onclick = () => generateRequest(generate); modeBox.append(generate);
      const actions = document.createElement('div'); actions.className = 'remix-copy-actions';
      if (data) {
        const all = document.createElement('button'); all.type = 'button'; all.textContent = '复制第一个标题和文案'; all.onclick = () => copyText(`${titles[0].value}\n\n${body.value}\n\n${tags.value}`).then(() => { message.textContent = '已复制'; }).catch(e => { message.textContent = e.message; }); actions.append(all);
        const save = document.createElement('button'); save.type = 'button'; save.textContent = '保存修改'; save.onclick = async () => {
          save.disabled = true; message.textContent = '正在保存…';
          try { const response = await fetch(endpoint, {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({titles:titles.map(t=>t.value),body:body.value,tags:tags.value.split(/[\s,，]+/).filter(Boolean)})}); const result = await response.json(); if(!response.ok) throw new Error(result.detail || '保存失败'); data = result.publication; job.publication = data; paint(); panel.querySelector('[role=status]').textContent = '修改已保存'; } catch(e) { message.textContent = e.message; } finally { save.disabled = false; }
        }; if (!options.context) actions.append(save);
      }
      panel.append(actions);
      if (data && window.WechatNewspic) {
        const source = options.context ? 'tie-tu'
          : endpoint.startsWith('/api/article-visual/') ? 'article-visual' : 'viral-remix';
        const currentCopy = () => ({
          titles: titles.map(input => input.value),
          body: body?.value || '',
          tags: (tags?.value || '').split(/[\s,，]+/).filter(Boolean).map(value => value.replace(/^#/, ''))
        });
        const savePublication = options.context ? null : async () => {
          const response = await fetch(endpoint, {
            method: 'PUT', credentials: 'same-origin',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(currentCopy())
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.detail || '保存当前文案失败');
          data = result.publication; job.publication = data;
        };
        window.WechatNewspic.mount(panel, {
          source, sourceId: job.id, getPublication: currentCopy, savePublication
        });
      }
    }
    paint(); return panel;
  }
  window.RemixPublication = {render};
})();
