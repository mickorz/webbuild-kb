/* Independent conversational workspace; no legacy creator state is reused. */
(() => {
  const root = document.querySelector('#wechat-plus');
  if (!root) return;
  const $ = name => root.querySelector(`[data-wp-${name}]`);
  let session = null, active = null, owner = null, epoch = 0, loading = false, submitting = false;
  let timer = null, polling = false, dirty = false, saving = null, pending = null;
  let selectedTab = 'draft', shownVersion = '', previewKey = '', forceBrief = false;
  const composerFields = ['input', 'topic-input', 'material-input', 'source-input', 'requirements-input', 'length-input'];
  const phoneDraftKey = 'universe.wechat-plus-phone-draft';
  document.querySelector('.auth-phone-login')?.addEventListener('click', () => {
    if (root.hidden || owner) return;
    try {
      sessionStorage.setItem(phoneDraftKey, JSON.stringify({
        expires: Date.now() + 10 * 60 * 1000,
        fields: composerFields.map(name => $(name).value),
        materialsOpen: $('materials').open,
      }));
    } catch {}
  });
  if (location.pathname === '/wechat-plus') {
    try {
      const saved = JSON.parse(sessionStorage.getItem(phoneDraftKey) || 'null');
      sessionStorage.removeItem(phoneDraftKey);
      if (saved?.expires >= Date.now() && saved.fields?.some(Boolean)) {
        composerFields.forEach((name, index) => { $(name).value = saved.fields[index] || ''; });
        $('materials').open = Boolean(saved.materialsOpen);
        forceBrief = true;
      }
    } catch {}
  }
  const key = suffix => `universe.wechat-plus.${owner}.${suffix}`;
  const uuid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
  const messageRoot = $('messages'), editor = $('editor');
  const defaultComposerPlaceholder = $('input')?.getAttribute('placeholder') || '';
  const mobile = matchMedia('(max-width: 760px)');
  const updateKeyboardInset = () => {
    const viewport = window.visualViewport;
    if (!viewport || viewport.scale !== 1 || !mobile.matches) {
      root.style.removeProperty('--wp-keyboard-inset');
      root.style.removeProperty('--wp-viewport-top');
      delete root.dataset.wpKeyboard;
      return;
    }
    const layoutHeight = Math.max(window.innerHeight, document.documentElement.clientHeight);
    const inset = Math.max(0, layoutHeight - viewport.height - viewport.offsetTop);
    root.style.setProperty('--wp-keyboard-inset', Math.round(inset) + 'px');
    root.style.setProperty('--wp-viewport-top', Math.round(viewport.offsetTop) + 'px');
    const keyboardOpen = viewport.height < layoutHeight - 80;
    root.dataset.wpKeyboard = String(keyboardOpen);
    const focused = document.activeElement;
    if (!root.hidden && keyboardOpen && root.contains(focused) &&
        focused.matches('input,textarea')) {
      requestAnimationFrame(() => focused.scrollIntoView({block:'nearest'}));
    }
  };
  window.visualViewport?.addEventListener('resize', updateKeyboardInset);
  window.visualViewport?.addEventListener('scroll', updateKeyboardInset);
  window.addEventListener('resize', updateKeyboardInset);
  updateKeyboardInset();
  const text = (tag, value, className) => {
    const node = document.createElement(tag); node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  const ARTICLE_START = '<!-- ========== ARTICLE HTML START ========== -->';
  const ARTICLE_END = '<!-- ========== ARTICLE HTML END ========== -->';
  const isDocument = /^\s*(?:<!doctype|<html[\s>])/i;
  /* 正式产物是纯正文片段（ARTICLE START/END + 全行内样式 section），直接交给
   * PublisherCopy.copyHtml，绝不走 DOMParser 往返：序列化会重写属性引号、自闭合
   * 标签、实体和注释。完整 HTML 文档只在兜存量会话的旧预览时才解析：删可执行节点、
   * 剥掉工具栏/手机框外壳、只留文章节点，并把 <head><style> 里的文章规则交给
   * PublisherCopy 压平成行内样式。 */
  function articleMarkup(source) {
    // 纯片段：严格空操作，原字符串直出，零序列化。
    if (!isDocument.test(source)) return source;

    const doc = new DOMParser().parseFromString(source, 'text/html');
    doc.querySelectorAll('script,iframe,object,embed').forEach(node => node.remove());
    // 完整文档的组件规则写在 <head><style>；页面级 reset 与预览外壳规则要剔除，
    // 否则压平后会把文章组件间距清掉。
    const css = [...doc.querySelectorAll('head style')].map(node => node.textContent || '').join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [];
    const re = /([^{}@]+)\{([^{}]*)\}/g;
    let match;
    while ((match = re.exec(css))) {
      const selector = match[1].trim(), body = match[2].trim();
      if (!selector || !body || selector.startsWith('@') || /::?|@/.test(selector)) continue;
      if (/^\s*(?:\*|html\b|body\b|:root\b)/i.test(selector)) continue;
      if (/\b(?:toolbar|phone-frame|back-to-top|toast|article-content|copy-article)\b/i.test(selector)) continue;
      rules.push(`${selector}{${body}}`);
    }

    // 存量完整页按可靠度依次剥壳：1) Skill 模板的正文边界注释（旧预览也带）；
    // 2) 已知正文容器 id；3) 都没有时删控件 + 拆掉手机框包装，只留正文节点。
    // 不猜「哪个 section 是手机框」，避免误删真实文章。
    let article = '';
    const fullBody = doc.body.innerHTML;
    const start = fullBody.indexOf(ARTICLE_START);
    const end = start < 0 ? -1 : fullBody.indexOf(ARTICLE_END, start + ARTICLE_START.length);
    if (start >= 0 && end > start) {
      article = fullBody.slice(start + ARTICLE_START.length, end).trim();
    } else {
      const container = doc.querySelector('#articleContent, #article-content, [data-wp-article]');
      if (container) {
        article = container.innerHTML;
      } else {
        doc.body.querySelectorAll('.toolbar, .toast, .back-to-top, #toast, #copyStatus, button')
          .forEach(node => node.remove());
        doc.body.querySelectorAll('.phone-frame, .article-content').forEach(wrapper => {
          const parent = wrapper.parentNode;
          if (!parent) return;  // 外壳可能已被上一步删除
          while (wrapper.firstChild) parent.insertBefore(wrapper.firstChild, wrapper);
          wrapper.remove();
        });
        article = doc.body.innerHTML;
      }
    }
    return (rules.length ? `<style>${rules.join('')}</style>` : '') + article;
  }
  // layout_capability.mode 的取值域：主路径 + 两次降级。
  // 必须显式映射：降级态仍可能带 module_count > 0，走 fallback 会被误标成「组件模式」，
  // 用户就看不出排版已经降级了。仲裁枚举是 skill-components / converter-pipeline /
  // legacy-template；服务端 render_trace 目前写的是短值 pipeline / legacy，两套都收。
  const MODE_LABELS = {
    'skill-native-dsl':'原生排版',
    'skill-components':'组件模式', 'converter-pipeline':'管线模式', 'legacy-template':'模板模式',
    pipeline:'管线模式', legacy:'模板模式',
    native:'组件模式', skill:'组件模式', 'skill-native':'组件模式', component:'组件模式',
    components:'组件模式', md2wechat:'组件模式',
    template:'模板模式', parameterized:'模板模式', fallback:'模板模式',
    fragment:'片段模式', snippet:'片段模式', inline:'片段模式',
    document:'完整页模式', full:'完整页模式',
  };
  const MODE_NOTES = {
    'skill-native-dsl':'（Skill 原生转换器渲染）',
    'converter-pipeline':'（组件主路径降级到 16 步 converter）',
    pipeline:'（组件主路径降级到 16 步 converter）',
    'legacy-template':'（二次降级到旧参数模板）',
    legacy:'（二次降级到旧参数模板）',
  };
  const modeKey = capability => String(capability?.mode || '').trim().toLowerCase();
  // 用 hasOwnProperty 取键：__proto__ / constructor 之类的未知值不能命中原型链，
  // 否则会把对象塞进标签里显示成 [object Object]。未知值一律走可读兜底。
  const lookup = (table, raw) => Object.prototype.hasOwnProperty.call(table, raw) ? table[raw] : '';
  const layoutMode = capability => {
    const label = lookup(MODE_LABELS, modeKey(capability));
    return label || ((Number(capability?.module_count) > 0 || Number(capability?.library_size) > 0)
      ? '组件模式' : '模板模式');
  };
  const modeNote = capability => lookup(MODE_NOTES, modeKey(capability));
  /* 模式 / 风格 / 组件能力放在主标签的兄弟节点：to_have_text 读的是主标签的
   * textContent，把详情做成子节点会把既有断言读成更长的字符串。 */
  let capabilityChipEl = null;
  function capabilityChip(themeLabel) {
    if (capabilityChipEl?.isConnected) return capabilityChipEl;
    const chip = document.createElement('span');
    chip.setAttribute('data-wp-layout-capability', '');
    chip.hidden = true;
    // 主标签是 white-space:nowrap，长文本会把窄屏工具栏顶出横向滚动；芯片允许换行。
    chip.style.cssText = 'display:none;font-size:10px;color:#537967;line-height:1.4;white-space:normal;max-width:100%;';
    themeLabel.after(chip);
    capabilityChipEl = chip;
    return chip;
  }
  const shownFailureTurns = new Set();
  const reportError = error => { const raw = error?.message || String(error); $('error').textContent = window.TaskFailure?.message(raw) || '这次没有完成，请稍后重试。'; $('error').hidden = false; if (window.TaskFailure?.shouldShow(raw)) window.TaskFailure.show(raw); };
  async function api(path, options = {}) {
    const timeoutMs = Number(options.timeoutMs) || 30000;
    const requestOptions = {...options};
    delete requestOptions.timeoutMs;
    const response = await fetch('/api/wechat-plus' + path, {
      cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(timeoutMs), ...requestOptions,
      headers: {'Content-Type': 'application/json', ...requestOptions.headers},
    });
    await window.AccountLifecycle?.checkResponse(response);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) throw new Error('连接暂时中断，请稍后重试；已保存的内容不会丢失。');
    const result = await response.json();
    window.PointsNotice?.fromResponse(response, result);
    if (!response.ok) {
      let detail = typeof result.detail === 'string' ? result.detail : '';
      if (!detail && Array.isArray(result.detail)) detail = result.detail.map(d => (d && d.msg) ? d.msg : '').filter(Boolean).join('；');
      const error = new Error(detail || `请求未完成（${response.status}）`);
      error.status = response.status;
      throw error;
    }
    return result;
  }
  function tab(name) {
    selectedTab = name;
    root.querySelectorAll('[data-wp-tab]').forEach(node => node.setAttribute('aria-selected', String(node.dataset.wpTab === name)));
    root.querySelectorAll('[data-wp-panel]').forEach(node => {node.hidden = node.dataset.wpPanel !== name;});
  }
  const NODE_ORDER = ['intent','topic','research','strategy','draft','review','delivery'];
  const NODE_NAMES = {intent:'整理需求', topic:'推荐选题', research:'资料整理', strategy:'文章结构', draft:'生成初稿', review:'复核修订', delivery:'排版交付'};
  function phaseLabel(state) {
    const isStep = state.step_mode === undefined ? Boolean(state.next_node) : Boolean(state.step_mode);
    if (!isStep) return '';
    const cursor = state.next_node || state.last_node || '';
    const index = NODE_ORDER.indexOf(cursor) + 1;
    if (!index) return state.article_state?.formatted_output ? '已完成 · 可复制排版' : '';
    return `第 ${index}/7 步 · ${NODE_NAMES[cursor] || cursor}`;
  }
  function targetTab(state = {}) {
    const article = state.article_state || {};
    if (article.formatted_output && (state.last_action === 'format' || state.last_node === 'delivery' || !state.next_node)) return 'preview';
    if (state.last_action === 'review' || state.last_node === 'review') return 'review';
    return 'draft';
  }
  const mobilePaneBar = root.querySelector('.wp-mobile-switch');
  const workspace = root.querySelector('.wp-workspace');
  const historyLabel = $('history').closest('label');
  const desktopHistory = historyLabel.parentElement;
  const lengthField = $('length-input').closest('.wp-length');
  const deliveryStatus = $('mobile-status');
  const composerForm = $('form');
  const composerActions = $('send').parentElement;
  composerForm.id = 'wp-composer-form';
  $('send').setAttribute('form', composerForm.id);
  function placeResponsiveFields() {
    if (mobile.matches) {
      $('mobile-history').append(historyLabel);
      root.querySelector('.wp-material-fields').prepend(lengthField);
      root.append(composerActions);
    } else {
      desktopHistory.append(historyLabel);
      $('requirements-input').after(lengthField);
      composerForm.append(composerActions);
    }
  }
  mobile.addEventListener('change', placeResponsiveFields);
  placeResponsiveFields();
  const setMobilePane = pane => {
    if (root.dataset.mobilePane !== pane) workspace.scrollTop = 0;
    root.dataset.mobilePane = pane;
    mobilePaneBar?.querySelectorAll('[data-wp-pane]').forEach(button =>
      button.setAttribute('aria-selected', String(button.dataset.wpPane === pane)));
  };
  mobilePaneBar?.addEventListener('click', event => {
    const button = event.target.closest('[data-wp-pane]');
    if (button) setMobilePane(button.dataset.wpPane);
  });
  setMobilePane('chat');
  function paintReader() {
    const reader = $('reader');
    const source = editor.value;
    reader.hidden = !source;
    if (reader.articleSource === source) return;
    reader.articleSource = source;
    deliveryStatus.textContent = '正文';
    const chunks = source.trim().split(/\n\s*\n/).filter(Boolean);
    reader.replaceChildren(...chunks.flatMap(chunk => {
      const [first, ...rest] = chunk.split('\n');
      const heading = first.match(/^(#{1,6})\s+(.+)$/);
      if (!heading) return [text('p', chunk)];
      const node = text(heading[1].length === 1 ? 'h1' : 'h2', heading[2]);
      return rest.length ? [node, text('p', rest.join('\n'))] : [node];
    }));
  }
  function presentMobileResult(previousDraft) {
    const state = session?.state;
    const draft = state?.article_state?.draft;
    if (!mobile.matches || !draft || (draft === previousDraft && targetTab(state) !== 'preview')) return;
    tab(targetTab(state) === 'preview' ? 'preview' : 'draft');
    setMobilePane('doc');
  }
  function setMobileEditing(editing) {
    root.dataset.mobileEditing = String(editing);
    $('mobile-edit').hidden = editing;
    $('mobile-save').hidden = !editing;
  }
  function updateBusy() {
    const busy = Boolean(active || pending || submitting);
    $('send').disabled = busy;
    $('input').disabled = busy;
    ['topic-input','material-input','source-input','requirements-input','length-input'].forEach(name => { const field = $(name); if (field) field.disabled = busy; });
    $('history').disabled = Boolean(pending || submitting);
    $('new').disabled = Boolean(pending || submitting);
    editor.readOnly = busy || Boolean(shownVersion);
    $('mobile-new').disabled = $('new').disabled;
    $('mobile-edit').disabled = editor.readOnly;
    $('mobile-save').disabled = editor.readOnly;
    $('mobile-format').disabled = busy;
    $('desktop-format').disabled = busy || !editor.value;
    $('mobile-copy').disabled = !editor.value;
    $('save').disabled = busy || !dirty || Boolean(shownVersion);
    root.querySelectorAll('.wp-topic,.wp-options button').forEach(button => {button.disabled = busy;});
    $('progress').hidden = !busy;
    if (active) {
      const seconds = Math.max(0, Math.floor((Date.now() - new Date(active.created_at).getTime()) / 1000));
      $('progress-text').textContent = `${active.progress || '正在处理'} · ${Math.floor(seconds / 60)}分${seconds % 60}秒`;
    } else if (pending || submitting) $('progress-text').textContent = '正在提交…';
    $('cancel').hidden = !active;
  }
  function drawReview(article, state) {
    const panel = root.querySelector('[data-wp-panel="review"]'); panel.replaceChildren();
    panel.append(text('h3', '复核与来源'));
    const report = article.quality_report || {};
    const kind = state?.review_semantics;
    const findings = report.hard_gate?.findings || [];
    const notice = state?.quality_notice || findings
      .filter(item => item && item.level !== 'note')
      .map(item => item.message || item.detail || item.reason || '')
      .filter(Boolean).slice(0, 2).join('；');
    if (kind === 'skipped_by_user_flow') {
      panel.append(text('p', '这次按你的选择跳过了独立复核，正文还没有做平台级检查。可以点“检查文章”补做，完成后再生成排版预览。', 'wp-quality-hint'));
      if (state?.review_skip_reason) panel.append(text('small', state.review_skip_reason, 'wp-quality-hint'));
    } else if (kind === 'not_reviewed' || !Object.keys(report).length) {
      panel.append(text('p', '还未复核。成稿后可告诉我“检查一下这篇文章”。'));
      if (notice) panel.append(text('small', `提示：${notice}。不影响继续排版与复制，发布前可自行补充。`, 'wp-quality-hint'));
    } else {
      if (notice) {
        panel.append(text('small', `提示：${notice}。不影响继续排版与复制，发布前可自行补充。`, 'wp-quality-hint'));
      } else {
        panel.append(text('p', '本次复核已完成。此结果不代表平台流量或发布效果。'));
      }
      (article.reader_simulation || []).forEach(item => {
        panel.append(text('h4', item.role || item.reader || '读者视角'));
        panel.append(text('p', item.feedback || item.finding || item.suggestion || Object.values(item).filter(x => typeof x === 'string').join('；')));
      });
    }
    const humanness = state?.humanness_report;
    if (humanness) {
      panel.append(text('h4', '人味评分'));
      if (humanness.available === false) {
        panel.append(text('p', '评分暂不可用，复核仍可继续。'));
      } else {
        const score = Number.isFinite(humanness.score) ? `${humanness.score}/100` : '暂无';
        const applied = humanness.applied ? '已按建议局部修订' : '仅给出修订建议';
        panel.append(text('p', `综合 ${score} · ${applied}`));
        const layers = humanness.layers || {};
        const layerText = [
          ['统计层', layers.statistical?.score],
          ['模式层', layers.pattern?.score],
          ['语义层', layers.llm?.score],
        ].filter(([, value]) => Number.isFinite(value))
          .map(([name, value]) => `${name} ${value}`).join(' · ');
        if (layerText) panel.append(text('p', layerText));
      }
      const plan = Array.isArray(humanness.repair_plan) ? humanness.repair_plan : [];
      if (plan.length) {
        panel.append(text('h4', '修订建议'));
        plan.forEach(item => panel.append(text('p',
          `${item.action || '修订'}${item.reason ? `：${item.reason}` : ''}`)));
      }
      if (humanness.revised_draft_rejected === 'too_much_rewrite') {
        panel.append(text('p', '模型改动过大，已保留原文，仅给出修订建议。'));
      } else if (humanness.revised_draft_rejected) {
        panel.append(text('p', '修订稿丢失了原文的数字、引用或链接，已保留原文。'));
      }
    }
    const pack = article.evidence_pack || {};
    panel.append(text('h4', '来源与限制'));
    (pack.limitations || []).forEach(item => panel.append(text('p', String(item))));
    const records = pack.sources?.records || [];
    if (!records.length) panel.append(text('p', '尚无可展示的公开来源。'));
    records.forEach(source => {
      const p = text('p', '');
      let url;
      try { url = new URL(source.url); } catch {}
      if (url?.protocol === 'https:') {
        const link = text('a', source.title || source.url); link.href = url.href;
        link.target = '_blank'; link.rel = 'noopener noreferrer'; p.append(link);
      } else p.append(text('span', source.title || source.source_id));
      p.append(text('small', ` · ${source.status === 'verified' ? '已核验' : '参考资料，需注意核验范围'}`));
      panel.append(p);
    });
  }
  function render() {
    const state = session?.state || {}, article = state.article_state || {};
    const legacyImages = $('legacy-images');
    const legacyList = $('legacy-image-list');
    if (legacyImages && legacyList) {
      legacyList.replaceChildren();
      const images = Array.isArray(state.legacy_images) ? state.legacy_images : [];
      legacyImages.hidden = !images.length;
      images.forEach((item, index) => {
        if (!/^\/api\/(?:(?:workbench|qihaoshou)\/assets|storage)\//.test(item.url || '')) return;
        const link = document.createElement('a'); link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = `查看历史配图 ${index + 1}`; legacyList.append(link);
      });
    }
    const nearBottom = messageRoot.scrollHeight - messageRoot.scrollTop - messageRoot.clientHeight < 80;
    const messages = state.messages || [];
    messageRoot.replaceChildren();
    if (!messages.length) messageRoot.append(text('p', '你好，把想写的方向或已有文章发给我。我们先找到值得讲的角度，再一起把它写清楚。', 'wp-message'));
    messages.forEach(message => {
      const node = text('p', message.content, 'wp-message'); node.dataset.role = message.role; messageRoot.append(node);
      if (message.role === 'assistant' && message.content.includes('贴图内容请前往「贴图号」')) { const link = text('a', '前往贴图号 →'); link.href = '/tie-tu'; node.append(' ', link); }
    });
    active = session?.turns?.find(turn => ['queued', 'running'].includes(turn.status)) || null;
    const lastTurn = session?.turns?.[0];
    const uncommitted = active || (['failed', 'cancelled'].includes(lastTurn?.status) ? lastTurn : null);
    if (uncommitted) {
      const node = text('p', uncommitted.message, 'wp-message'); node.dataset.role = 'user'; messageRoot.append(node);
      if (uncommitted.status === 'cancelled') messageRoot.append(text('p', '已取消，本次未更新正文。', 'wp-message'));
    }
    (state.choices || []).forEach((choice, index) => {
      const button = text('button', '', 'wp-topic'); button.type = 'button';
      button.append(text('strong', `${index + 1}. ${choice.title}`));
      const detail = choice.angle || choice.focus || choice.reason || choice.description;
      if (detail) button.append(text('small', detail));
      button.onclick = () => send(`我选择第${index + 1}个选题：${choice.title}`);
      messageRoot.append(button);
    });
    $('options').replaceChildren();
    // 分步模式下每次只推进一个 Skill 节点，选项是「继续复核 / 改一下正文」这类动作，
    // 不是排版风格；把它们伪装成风格选项会让左侧提示与右侧文档状态对不上。
    // 旧会话没有 step_mode 字段，用 next_node（只有分步模式会写）兜底识别。
    const stepMode = state.step_mode === undefined ? Boolean(state.next_node) : Boolean(state.step_mode);
    const hasDraft = Boolean(article.draft);
    const hasChoices = Array.isArray(state.choices) && state.choices.length > 0;
    const hasConversation = messages.length > 0 || (session?.turns || []).some(turn => ['queued', 'running', 'completed', 'failed'].includes(turn.status));
    // 开场表单与对话输入框互斥：只有「还没开始一篇」时才收主题和素材。
    // forceBrief 由导入文章 / ?topic 深链显式唤起，提交成功后清除。
    const started = Boolean(session) && (hasConversation || hasDraft || (session.turns || []).length > 0);
    const showBrief = forceBrief || !started;
    root.dataset.wpStage = showBrief ? 'brief' : 'chat';
    const showFollowup = !showBrief;
    const brief = $('brief');
    if (brief) brief.hidden = !showBrief;
    const followup = $('followup');
    if (followup) followup.hidden = !showFollowup;
    if (followup) {
      const label = followup.querySelector('label');
      if (label) label.textContent = hasDraft ? '继续调整文章' : hasChoices ? '补充你的选择或要求' : '补充创作要求';
    }
    const pricing = $('pricing');
    if (pricing) pricing.hidden = !showBrief;
    const phase = $('phase');
    if (phase) {
      const value = phaseLabel(state);
      phase.textContent = value;
      phase.hidden = !value || showBrief;
    }
    $('send').textContent = showBrief ? '开始创作 ↑' : '发送要求 ↑';
    // 选题那一轮 reply_options 与候选标题逐条重复，已经渲染成选题卡片，不再重复出按钮。
    const choiceTitles = new Set((state.choices || []).map(choice => choice.title));
    const replyOptions = (state.reply_options || []).filter(option => !choiceTitles.has(option));
    const layoutOptions = !stepMode && ['write', 'format'].includes(state.last_action) && replyOptions.length;
    $('options').classList.toggle('wp-layout-options', Boolean(layoutOptions));
    if (layoutOptions) $('options').append(text('span', state.last_action === 'write' ? '选择排版风格，或在下方描述你的想法' : '继续调整排版', 'wp-layout-options-label'));
    const previewEmpty = $('preview-empty');
    if (previewEmpty) {
      previewEmpty.textContent = stepMode
        ? (article.draft ? '正文已生成。点「生成排版预览」直接排版；想先检查文章，点「检查文章」。排版结果会显示在这里。'
          : '正文生成后，可直接生成排版预览，这里会显示成稿预览。')
        : '成稿后，告诉我“排版看看”，即可生成预览。';
    }
    const composer = $('input');
    if (composer && defaultComposerPlaceholder) composer.placeholder = defaultComposerPlaceholder;
    const pasteHints = new Set(['粘贴原文正文', '换一个链接']);
    // 这些按钮代表「我想改正文」，不是一条完整指令。以前点一下就直接发，
    // 模型在没收到具体要求时空跑一次改稿。改成把引导语填进输入框并聚焦，
    // 让用户写清楚改哪一段、怎么改，再点发送。
    const editPrompts = new Set(['继续修改正文', '补充修改要求', '改一下正文', '按建议修改']);
    // 后端把「复制排版」也塞进 reply_options，但它是动作不是消息。
    // 以前当消息发出去：后端一看含「复制」就跳过排版，回「已走完全部节点」，
    // 剪贴板什么都没有。这里直接触发底部真正的复制按钮，不走模型。
    const copyLayoutPrompts = new Set(['复制排版', '复制排版内容']);
    replyOptions.forEach(option => {
      const button = text('button', option); button.type = 'button';
      button.onclick = () => {
        if (copyLayoutPrompts.has(option)) {
          const copyButton = $('copy-html');
          if (!copyButton) { reportError(new Error('复制按钮暂时不可用，请稍后重试。')); return; }
          if (copyButton.disabled) {
            reportError(new Error('还没有可复制的排版，请先生成排版预览。'));
            return;
          }
          copyButton.click();
          return;
        }
        if (editPrompts.has(option)) {
          if (composer) {
            composer.value = '修改正文：';
            composer.placeholder = '接着写清楚改哪一段、怎么改，例如：把开头换成具体场景，再点发送 ↑';
            composer.focus();
            composer.setSelectionRange?.(composer.value.length, composer.value.length);
          }
          const hint = text('span', '写下具体要求后再发送，直接点这个按钮不会改稿。');
          hint.style.cssText = 'font-size:12px;opacity:.7;padding:4px 2px;width:100%';
          $('options').append(hint);
          return;
        }
        if (!pasteHints.has(option)) { send(option); return; }
        // These chips are guidance, not messages: sending the label used to
        // trigger another empty-material halt instead of letting the user paste.
        if (composer) {
          composer.placeholder = option === '粘贴原文正文'
            ? '把原文全文粘贴到这里，再点发送 ↑'
            : '把能打开的新链接粘贴到这里，再点发送 ↑';
          composer.focus();
        }
        const hint = text('span', '在下面输入框粘贴后再点发送，只点这个按钮不会继续。');
        hint.style.cssText = 'font-size:12px;opacity:.7;padding:4px 2px;width:100%';
        $('options').append(hint);
      };
      $('options').append(button);
    });
    $('options').classList.toggle('wp-action-chips', stepMode && !layoutOptions && replyOptions.length > 0);
    if (lastTurn?.status === 'failed') {
      $('error').textContent = window.TaskFailure?.message(lastTurn.error) || '本次处理未完成，原稿已保留。'; $('error').hidden = false;
      if (lastTurn.id && !shownFailureTurns.has(lastTurn.id)) { shownFailureTurns.add(lastTurn.id); window.TaskFailure?.show(lastTurn.error); }
      const retry = text('button', '继续上次未完成的处理'); retry.type = 'button';
      retry.onclick = async () => {
        try {
          await save();
          const response = await api(`/sessions/${session.id}/retry/${lastTurn.id}`, {method:'POST'});
          $('error').hidden = true; session.turns[0] = response.turn; active = response.turn; render();
        } catch(error) {reportError(error);}
      };
      $('options').append(retry);
    }
    if (!dirty && !shownVersion) editor.value = article.draft || '';
    $('empty').hidden = Boolean(editor.value);
    editor.hidden = !editor.value;
    paintReader();
    $('mobile-delivery').hidden = !editor.value;
    $('desktop-format').disabled = !editor.value;
    $('mobile-new').hidden = !session;
    $('copy').disabled = !editor.value;
    $('download').disabled = !editor.value;
    const versions = state.versions || [];
    $('versions').replaceChildren(new Option('当前正文', ''));
    [...versions].reverse().forEach(version => $('versions').append(new Option(`v${version.number} · ${version.reason}`, String(version.number))));
    $('versions').value = shownVersion;
    $('save-state').textContent = shownVersion ? '历史版本 · 只读' : dirty ? '有未保存修改' : article.draft ? '已保存' : '';
    drawReview(article, state);
    const legacyPreview = Boolean(state.legacy_preview_html && article.draft === state.legacy_original_draft && !dirty);
    const nextPreview = article.formatted_output ? `${session.id}:${session.version}:current` : legacyPreview ? `${session.id}:${session.version}:legacy` : '';
    if (nextPreview !== previewKey) {
      previewKey = nextPreview;
      // chrome=1 只在 iframe 渲染时补 18px 横向留白；复制链路另行 fetch 不带该参数，
      // 保证粘进公众号的是逐字纯片段，不会多出一层内边距。
      if (nextPreview) $('preview').src = `/api/wechat-plus/sessions/${session.id}/${article.formatted_output ? 'preview' : 'legacy-preview'}?v=${session.version}&chrome=1`;
      else $('preview').removeAttribute('src');
    }
    $('preview').hidden = !nextPreview;
    $('preview-empty').hidden = Boolean(nextPreview);
    $('copy-html').disabled = !nextPreview || Boolean(shownVersion);
    const themeLabel = $('layout-theme');
    if (themeLabel) {
      const theme = state.layout_theme || {};
      const capability = state.layout_capability || {};
      const capabilityExists = Object.keys(capability).length > 0;
      const modules = (Array.isArray(theme.modules) ? theme.modules : []).map(item => item?.name || item);
      const moduleCount = Number.isFinite(capability.module_count) ? capability.module_count
        : Array.isArray(capability.modules) ? capability.modules.length : modules.length;
      const library = Number(capability.library_size) || 0;
      const styleOptions = Array.isArray(capability.style_options) ? capability.style_options : [];
      const styleName = capability.style || theme.style_name || theme.name || '';
      const mode = layoutMode(capability);
      // 原生排版链路新增的能力字段：只进 title，不碰主标签文案格式。
      const nativeModules = (Array.isArray(capability.native_modules) ? capability.native_modules : []).filter(Boolean);
      const components = (Array.isArray(capability.components) ? capability.components : []).filter(Boolean);
      const budget = Number(capability.decoration_budget);
      const gateLabels = {layout:'排版', compliance:'合规'};
      const gates = capability.gates && typeof capability.gates === 'object' && !Array.isArray(capability.gates)
        ? Object.entries(capability.gates) : [];
      const gateText = gates.map(([name, info]) => {
        const passed = typeof info?.passed === 'boolean' ? info.passed : info?.returncode === 0;
        return `${gateLabels[name] || name} ${passed ? '通过' : '未通过'}`;
      }).join(' / ');
      // 兼容旧 state / 既有浏览器测试：没有 layout_capability 时，标签文字必须逐字
      // 保持「排版 · 简约清爽」，不追加后缀、不追加子节点。
      themeLabel.hidden = !nextPreview || (!theme.name && !styleName && !legacyPreview);
      themeLabel.textContent = styleName
        ? `排版 · ${styleName}${moduleCount ? ` · ${moduleCount} 模块` : ''}`
        : legacyPreview ? '历史排版' : '';
      themeLabel.title = [
        theme.name ? `基础主题 · ${theme.name}` : '',
        mode ? `排版模式 · ${mode}${modeNote(capability)}` : '',
        nativeModules.length ? `原生模块 · ${nativeModules.join(' · ')}` : '',
        components.length ? `组件 · ${components.join(' · ')}` : '',
        Number.isFinite(budget) ? `装饰预算 · ${budget}` : '',
        gateText ? `门禁 · ${gateText}` : '',
        capability.style ? `视觉风格 · ${capability.style}` : '',
        styleOptions.length ? `可选风格 · ${styleOptions.join(' / ')}` : '',
        library ? `组件库 · ${library} 个` : '',
        modules.length ? `本版模块 · ${modules.join(' · ')}` : '',
        capability.variant ? `方案编号 · ${capability.variant}` : '',
        Number.isFinite(state.humanness_report?.score)
          ? `人味 · ${state.humanness_report.score}/100` : '',
      ].filter(Boolean).join('\n');
      const chip = capabilityExists ? capabilityChip(themeLabel) : null;
      if (chip) {
        const shown = Boolean(nextPreview);
        chip.hidden = !shown;
        chip.style.display = shown ? '' : 'none';
        chip.textContent = [
          mode,
          styleName ? `风格 · ${styleName}` : '',
          (moduleCount || library) ? `组件能力 · ${moduleCount} 模块${library ? ` / ${library} 组件库` : ''}` : '',
        ].filter(Boolean).join(' · ');
        chip.title = themeLabel.title;
      } else if (capabilityChipEl) {
        capabilityChipEl.hidden = true; capabilityChipEl.style.display = 'none';
      }
    }
    $('input').placeholder = hasDraft
      ? (stepMode ? '例如：检查文章、只改开头、减少 AI 味……' : '例如：调整排版风格、让标题更醒目……')
      : hasChoices ? '例如：选第 2 个方向，或告诉我想换什么角度……'
        : '例如：补充读者、语气或文章目的……';
    updateBusy();
    if (nearBottom) messageRoot.scrollTop = messageRoot.scrollHeight;
  }
  async function list() {
    const sequence = epoch;
    const result = await api('/sessions');
    if (sequence !== epoch) return;
    $('history').replaceChildren(new Option('历史创作', ''));
    $('history-warning').hidden = !result.legacy_migration_error;
    result.sessions.forEach(row => $('history').append(new Option(row.title, row.id)));
    $('history').value = session?.id || '';
    $('pricing').textContent = result.pricing;
  }
  async function poll() {
    if (!session || polling || !active) return;
    polling = true; const id = session.id, sequence = epoch;
    try {
      const result = await api(`/sessions/${id}`);
      if (sequence !== epoch || session?.id !== id) return;
      const previousDraft = session.state?.article_state?.draft;
      const changed = result.session.version !== session.version;
      const activeId = active?.id;
      const turnDone = activeId && !(result.session.turns || [])
        .some(turn => turn.id === activeId && ['queued', 'running'].includes(turn.status));
      session = result.session;
      $('error').hidden = true;
      render();
      if (turnDone) {
        // The task just finished. active used to stay set until open()/new(),
        // so the "!active" branch below never ran and the review/revise result
        // stayed on the draft tab: users saw no change and thought it hung.
        active = null;
        updateBusy();
        await list();
        tab(targetTab(session.state));
        presentMobileResult(previousDraft);
      } else if (!active && changed) {
        await list();
        tab(targetTab(session.state));
        presentMobileResult(previousDraft);
      }
    } catch (error) { if (sequence === epoch) reportError(error); }
    finally { polling = false; }
  }
  async function open(id) {
    await save();
    const sequence = ++epoch;
    const result = await api(`/sessions/${encodeURIComponent(id)}`);
    if (sequence !== epoch) return;
    session = result.session; active = null; dirty = false; shownVersion = ''; previewKey = ''; forceBrief = false;
    localStorage.setItem(key('active'), session.id);
    setMobileEditing(false);
    $('error').hidden = true; render(); tab(targetTab(session.state)); $('history').value = session.id;
    if (mobile.matches && session.state?.article_state?.draft) setMobilePane('doc');
  }
  async function save() {
    if (saving) return saving;
    if (!dirty || !session || shownVersion) return;
    const id = session.id, sequence = epoch, value = editor.value;
    saving = (async () => {
      $('save-state').textContent = '正在保存…';
      const result = await api(`/sessions/${id}/draft`, {method: 'PUT', body: JSON.stringify({draft: value, version: session.version})});
      if (sequence !== epoch || session?.id !== id) return;
      session = result.session; dirty = editor.value !== value; render();
    })();
    try { await saving; } finally { saving = null; }
  }
  async function newSession() {
    await save(); ++epoch; session = null; active = null; dirty = false; shownVersion = '';
    pending = null; localStorage.removeItem(key('active')); previewKey = ''; forceBrief = false;
    setMobileEditing(false);
    setMobilePane('chat');
    $('error').hidden = true; composerFields.forEach(name => { $(name).value = ''; }); editor.value = ''; tab('draft'); render();
  }
  async function send(value) {
    if (pending || active || submitting) return;
    const direct = value !== undefined && value !== null;
    // 只有开场态读结构化字段；进入对话后只读追问框，避免残留主题被拼进新一轮。
    const readBrief = !direct && Boolean($('brief') && !$('brief').hidden);
    let topic = readBrief ? ($('topic-input')?.value || '').trim() : '';
    const material = readBrief ? ($('material-input')?.value || '').trim() : '';
    const sourceUrl = readBrief ? ($('source-input')?.value || '').trim() : '';
    const requirements = readBrief ? ($('requirements-input')?.value || '').trim() : '';
    /* 字数：前端就把用户填的数换算成「±50」的明确区间再拼进需求，
       后端按区间卡稿，用户看到的始终只是自己填的那个数。留空表示不指定，
       沿用原有默认篇幅，不改变没填过的老流程。 */
    const wordCountRaw = readBrief ? String($('length-input')?.value || '').trim() : '';
    const wordCount = wordCountRaw ? Math.round(Number(wordCountRaw)) : 0;
    if (wordCountRaw && (!Number.isFinite(wordCount) || wordCount < 100 || wordCount > 20000)) {
      reportError(new Error('字数请填 100 到 20000 之间的数字；留空按默认篇幅。')); return;
    }
    const supplement = ($('input').value || '').trim();
    // Keep the existing conversational entry point working: a plain message
    // in the composer is treated as the topic when the structured field is
    // empty. This also preserves hotspot/low-follower deep links and old drafts.
    const plainOnly = !direct && !topic && supplement && !material && !sourceUrl && !requirements && !wordCount;
    const content = direct ? String(value).trim() : plainOnly ? supplement : [
      topic ? `文章主题：${topic}` : '', material ? `文章素材：\n${material}` : '',
      sourceUrl ? `参考链接：${sourceUrl}` : '', requirements ? `写作要求：${requirements}` : '',
      supplement && supplement !== topic ? `补充说明：${supplement}` : '',
      wordCount ? `篇幅：${wordCount - 50}—${wordCount + 50} 字（正文汉字数，目标 ${wordCount} 字左右）` : '',
    ].filter(Boolean).join('\n\n');
    if (!content || (!direct && !topic && !supplement && !session?.state?.article_state?.draft)) {
      reportError(new Error('请先填写文章主题；素材、链接和写作要求都可以留空。')); return;
    }
    // 改稿 chip 会把「修改正文：」预填进输入框。用户直接按发送时，后端一看
    // 「修改正文」就清空 draft 重跑 draft，扣 4 积分却什么都没改。这里是
    // 占位提示，不是指令，拦住并引导写清楚改哪一段。
    const bareEdit = String(content).replace(/[\s：:]/g, '');
    if (['修改正文', '改一下正文', '继续修改正文', '修改文章内容', '改正文'].includes(bareEdit)) {
      reportError(new Error('请输入具体修改要求，写清楚改哪一段、怎么改，再点发送。'));
      if ($('input')) $('input').focus();
      return;
    }
    if (!owner) {
      if (direct) $('topic-input').value = content;
      showAuth('登录后可继续创作，已填写的内容会保留。');
      return;
    }
    const sequence = epoch; $('error').hidden = true; submitting = true; updateBusy();
    try {
      await save();
      if (sequence !== epoch) return;
      if (!session) {
        const result = await api('/sessions', {method: 'POST', body: JSON.stringify({title: content.slice(0,40)})});
        if (sequence !== epoch) return;
        session = result.session; localStorage.setItem(key('active'), session.id);
        window.trackWorkbenchBehavior?.('plus_session_created');
      }
      // Store the exact request before publishing. A transport retry uses the
      // same idempotency key rather than creating another generation.
      pending = {session: session.id, message: content, version: session.version, idempotency_key: uuid()};
      localStorage.setItem(key('pending'), JSON.stringify(pending)); updateBusy();
      await publishPending();
    } catch (error) { if (sequence === epoch) reportError(error); }
    finally { submitting = false; updateBusy(); }
  }
  async function publishPending() {
    if (!pending) return;
    const sequence = epoch, request = pending;
    window.trackWorkbenchBehavior?.('plus_message_submit');
    const previousDraft = session?.state?.article_state?.draft;
    try {
      const result = await api(`/sessions/${request.session}/messages`, {method:'POST', body:JSON.stringify(request), timeoutMs:5000});
      if (sequence !== epoch) return;
      pending = null; localStorage.removeItem(key('pending'));
      window.trackWorkbenchBehavior?.(['queued','running'].includes(result.turn.status) ? 'plus_message_queued' : 'plus_completed');
      composerFields.forEach(name => { $(name).value = ''; }); forceBrief = false; active = result.turn;
      session.turns = [result.turn, ...(session.turns || []).filter(turn => turn.id !== result.turn.id)];
      if (!['queued', 'running'].includes(result.turn.status)) {
        const latest = await api(`/sessions/${request.session}`);
        if (sequence !== epoch) return;
        session = latest.session;
      }
      render();
      if (!active) presentMobileResult(previousDraft);
      requestAnimationFrame(() => { messageRoot.scrollTop = messageRoot.scrollHeight; });
    } catch (error) {
      if (sequence !== epoch) return;
      window.trackWorkbenchBehavior?.(error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'plus_message_timeout' : 'plus_message_failed');
      reportError(error);
      if ([400, 402, 404, 409, 422].includes(error?.status)) {
        // 确定性失败：402/400/422 重试也没用；404 是会话已被删/失效，
        // 重试永远撞同一个 404。这些都必须清掉 pending，否则 updateBusy
        // 会把发送/输入/历史/新建全部 disabled，用户只能整页刷新。
        pending = null; localStorage.removeItem(key('pending'));
        const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
        const button = text('button', error.status === 409 ? '用最新内容重新发送'
          : error.status === 404 ? '新建创作'
          : timedOut ? '重新确认提交结果' : '知道了'); button.type = 'button';
        if (error.status === 404) {
          // 会话已不存在，引导新建，否则用户对着失效会话反复发消息。
          button.onclick = () => { $('options').replaceChildren(); $('new').click(); };
          reportError(new Error('请重新创建：这次创作已不存在，可能被删除或在其他设备结束了，点「新建创作」重来。'));
        } else if (error.status === 409) {
          button.onclick = async () => {
            try {
              const latest = await api(`/sessions/${request.session}`);
              pending = {session: request.session, message: request.message, version: latest.session.version, idempotency_key: uuid()};
              localStorage.setItem(key('pending'), JSON.stringify(pending)); updateBusy();
              await publishPending();
            } catch (retryError) { reportError(retryError); }
          };
        } else if (timedOut) {
          button.onclick = async () => { pending = request; updateBusy(); await publishPending(); };
          reportError(new Error('请求提交超过 5 秒，暂未拿到任务编号。请点击“重新确认提交结果”，系统会沿用本次请求编号，不会重复扣费。'));
        } else {
          button.onclick = () => { $('options').replaceChildren(); updateBusy(); };
        }
        $('options').replaceChildren(button);
        updateBusy();
      } else if (error?.status === 429) {
        // 限流：请求在提交前就被拦，没有预扣也没排队，保留 pending 等用户
        // 稍后重试是对的。但按钮文案要说清楚是「太频繁」而不是「断线」，
        // 否则用户以为网络出问题，反复连点只会继续撞限流。
        pending = request; updateBusy();
        const button = text('button', '稍后重试'); button.type = 'button';
        button.onclick = async () => { pending = request; updateBusy(); await publishPending(); };
        reportError(new Error('操作太频繁了，请稍等几秒再点「稍后重试」，内容已为你保留。'));
        $('options').replaceChildren(button);
        updateBusy();
      } else {
        // Keep the request recoverable while allowing an explicit retry.
        pending = request; updateBusy();
        const button = text('button', '重新连接，确认提交结果'); button.type='button';
        button.onclick = async () => { pending = request; updateBusy(); await publishPending(); };
        $('options').replaceChildren(button);
      }
    }
  }
  async function ensureLoaded() {
    if (loading || root.hidden) return;
    const account = typeof currentAccount === 'undefined' ? null : currentAccount;
    if (!account?.id) {
      const params = new URLSearchParams(location.search), topic = params.get('topic'), context = params.get('context');
      if (topic && !$('topic-input').value) {
        forceBrief = true; $('topic-input').value = topic;
        if (context && !$('requirements-input').value) $('requirements-input').value = context;
        params.delete('topic'); params.delete('context'); params.delete('type');
        history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
      }
      render(); return;
    }
    if (owner === account.id && timer) return;
    loading = true; owner = account.id;
    const expectedOwner = owner;
    try {
      await list();
      if (owner !== expectedOwner) return;
      const id = localStorage.getItem(key('active'));
      const params = new URLSearchParams(location.search);
      const topic = params.get('topic');
      const context = params.get('context');
      const legacyConversation = params.get('conversation');
      const requestedSession = params.get('session');
      if (topic) {
        forceBrief = true;
        render();
        $('topic-input').value ||= topic;
        if (context && !$('requirements-input').value) $('requirements-input').value = context;
        params.delete('topic'); params.delete('context'); params.delete('type');
        history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
      } else if (forceBrief) {
        render();
      } else if (legacyConversation) {
        const migrated = await api(`/legacy/conversation/${encodeURIComponent(legacyConversation)}`);
        await open(migrated.id);
        params.delete('conversation');
        history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
      } else if (requestedSession) {
        await open(requestedSession);
        params.delete('session');
        history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
      } else if (id) await open(id); else render();
      const stored = JSON.parse(localStorage.getItem(key('pending')) || 'null');
      if (stored && session?.id === stored.session) { pending = stored; updateBusy(); await publishPending(); }
      timer = setInterval(() => { updateBusy(); if (active) poll(); }, 2000);
    } catch(error) { reportError(error); }
    finally { loading = false; }
  }
  $('form').onsubmit = event => {event.preventDefault(); send();};
  ['input','topic-input','material-input','requirements-input','length-input'].forEach(name => $(name)?.addEventListener('keydown', event => {if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {event.preventDefault(); send();}}));
  // 首轮写作区随内容增高。初始高度由 plus-brief-air.css 给定，这里只在输入时放宽。
  const reqField = $('requirements-input');
  reqField?.addEventListener('input', () => {
    const min = parseFloat(getComputedStyle(reqField).minHeight) || 232;
    reqField.style.height = 'auto';
    reqField.style.height = Math.min(Math.max(reqField.scrollHeight, min), 420) + 'px';
  });
  $('new').onclick = () => newSession().catch(reportError);
  $('mobile-new').onclick = $('new').onclick;
  $('history').onchange = () => {if ($('history').value) open($('history').value).catch(reportError);};
  $('cancel').onclick = async () => {
    if (!active || !session) return;
    try { await api(`/sessions/${session.id}/cancel/${active.id}`, {method:'POST'}); await poll(); }
    catch(error) {reportError(error);}
  };
  editor.oninput = () => {dirty = true; $('save-state').textContent = '有未保存修改'; updateBusy();};
  $('save').onclick = () => save().catch(reportError);
  $('mobile-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(editor.value);
      deliveryStatus.textContent = '已复制正文';
    } catch {
      deliveryStatus.textContent = '自动复制失败，可长按正文手动复制。';
    }
  };
  $('mobile-edit').onclick = () => {
    tab('draft');
    setMobileEditing(true);
    editor.focus();
  };
  $('mobile-save').onclick = async () => {
    try {
      await save();
      setMobileEditing(false);
      paintReader();
    } catch (error) {reportError(error);}
  };
  const openInFormat = async () => {
    try {
      if (!editor.value || !window.MpFormat?.loadDraft || typeof setActiveView !== 'function') return;
      const input = document.querySelector('[data-mpf-input]');
      if (input.value.trim() && input.value !== editor.value &&
          !window.confirm('排版页已有原稿。要用当前正文替换吗？')) return;
      await save();
      window.MpFormat.loadDraft(editor.value);
      setActiveView('mp-format', true);
    } catch (error) {deliveryStatus.textContent = error.message || '暂时无法打开排版。';}
  };
  $('mobile-format').onclick = openInFormat;
  $('desktop-format').onclick = openInFormat;
  $('versions').onchange = async () => {
    const targetVersion = $('versions').value;
    try {
      await save(); shownVersion = targetVersion;
      const version = session?.state.versions?.find(value => String(value.number) === shownVersion);
      editor.value = version ? version.draft : session?.state.article_state?.draft || '';
      render();
    } catch(error) {reportError(error);}
  };
  root.querySelectorAll('[data-wp-tab]').forEach(button => {button.onclick = () => tab(button.dataset.wpTab);});
  root.querySelector('[data-wp-prompt]').onclick = event => send(event.currentTarget.dataset.wpPrompt);
  $('import').onclick = () => {
    forceBrief = true; render();
    setMobilePane('chat');
    $('topic-input').value = '修改这篇文章';
    $('materials').open = true;
    $('material-input').value = '';
    $('material-input').focus();
  };
  $('copy').onclick = async () => {try {await navigator.clipboard.writeText(editor.value); $('save-state').textContent='已复制';} catch(error) {reportError(error);}};
  $('copy-html').onclick = async () => {
    try {
      await save();
      const state = session?.state || {}, article = state.article_state || {};
      const legacy = Boolean(state.legacy_preview_html && article.draft === state.legacy_original_draft && !dirty);
      if ((!article.formatted_output && !legacy) || shownVersion) throw new Error('正文已修改，请重新排版后复制。');
      const response = await fetch(`/api/wechat-plus/sessions/${session.id}/${article.formatted_output ? 'preview' : 'legacy-preview'}`, {credentials:'same-origin', cache:'no-store', signal:AbortSignal.timeout(30000)});
      await window.AccountLifecycle?.checkResponse(response);
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('读取排版未完成，请稍后重试。');
      const html = await response.text();
      // 正式产物是「纯正文片段」（全行内样式、ARTICLE START/END 边界）：
      // articleMarkup 原样返回字符串，不做 DOMParser 往返。兼容层只处理存量旧文件 /
      // 未来变体回退到的完整 HTML 文档：删可执行节点、剥工具栏与手机框、压平 <style>。
      // 统一走 PublisherCopy.copyHtml：压平行内样式 → 写入 → 回读校验 → 失败降级。
      // 公众号后台只认行内 style，<style> 块和 class 一点都不留。
      const report = await window.PublisherCopy.copyHtml(articleMarkup(html));
      $('save-state').textContent = report?.inlined
        ? '排版已复制（已转为行内样式），可粘贴到公众号编辑器'
        : `排版已复制（${report?.styleCount || 0} 处样式），可粘贴到公众号编辑器`;
    } catch(error) {reportError(error);}
  };
  $('download').onclick = () => {
    const url = URL.createObjectURL(new Blob([editor.value], {type:'text/markdown;charset=utf-8'}));
    const link = document.createElement('a'); link.href=url; link.download='公众号文章.md'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  window.addEventListener('beforeunload', event => {if (dirty) {event.preventDefault(); event.returnValue='';}});
  window.addEventListener('before-account-change', event => {if (dirty) event.detail.pending.push(save());});
  window.addEventListener('account-changed', () => {
    const next = typeof currentAccount === 'undefined' ? null : currentAccount?.id || null;
    if (owner === next) return;
    setMobileEditing(false);
    const signingIn = !owner && Boolean(next);
    const resumeBrief = signingIn && (forceBrief || composerFields.some(name => $(name).value));
    if (!signingIn) composerFields.forEach(name => { $(name).value = ''; });
    ++epoch; clearInterval(timer); timer=null; owner=null; session=null; active=null; pending=null; submitting=false; dirty=false; shownVersion=''; previewKey=''; forceBrief=resumeBrief;
    editor.value=''; $('preview').removeAttribute('src'); $('error').hidden=true;
    render(); ensureLoaded();
  });
  window.WechatPlus = {ensureLoaded};
  render();
})();
