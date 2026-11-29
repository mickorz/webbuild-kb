/* Per-user creation records on the #my page. Loaded only when the tab opens. */
(function () {
  'use strict';

  var TYPES = [
    { key: 'all', label: '全部' },
    { key: 'article', label: '文章' },
    { key: 'image', label: '图片' }
  ];
  var KIND_GLYPH = { article: 'Aa', image: '▧' };

  var entry = document.getElementById('creationRecords');
  var root = document.getElementById('creationRecordsDialog');
  var detailRoot = document.getElementById('creationDetailDialog');
  if (!entry || !root || !detailRoot) return;
  var entryCountEl = entry.querySelector('[data-cr-entry-count]');
  var detailBody = detailRoot.querySelector('[data-cr-detail-body]');
  var detailTitle = detailRoot.querySelector('[data-cr-detail-title]');
  var detailKind = detailRoot.querySelector('[data-cr-detail-kind]');
  var detailMeta = detailRoot.querySelector('[data-cr-detail-meta]');
  var detailOpen = detailRoot.querySelector('[data-cr-detail-open]');
  var detailDownload = detailRoot.querySelector('[data-cr-detail-download]');
  var detailCopy = detailRoot.querySelector('[data-cr-detail-copy]');
  var detailFoot = detailRoot.querySelector('[data-cr-detail-foot]');
  var detailPager = detailRoot.querySelector('[data-cr-detail-pager]');
  var detailPrev = detailRoot.querySelector('[data-cr-detail-prev]');
  var detailNext = detailRoot.querySelector('[data-cr-detail-next]');
  var detailIndex = detailRoot.querySelector('[data-cr-detail-index]');
  var detailImages = [];
  var detailAt = 0;
  var detailBodyText = '';

  var tabsEl = root.querySelector('[data-cr-tabs]');
  var gridEl = root.querySelector('[data-cr-grid]');
  var moreEl = root.querySelector('[data-cr-more]');
  var noticeEl = root.querySelector('[data-cr-notice]');
  var noticeTextEl = root.querySelector('[data-cr-notice-text]');
  var retentionEl = root.querySelector('[data-cr-retention]');

  var kind = 'all';
  var cursor = null;
  var loading = false;
  var booted = false;
  var items = [];

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function when(iso) {
    if (!iso) return '';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function renderTabs() {
    tabsEl.textContent = '';
    TYPES.forEach(function (type) {
      var button = el('button', 'cr-tab' + (type.key === kind ? ' active' : ''), type.label);
      button.type = 'button';
      button.setAttribute('data-cr-kind', type.key);
      button.addEventListener('click', function () {
        if (kind === type.key) return;
        kind = type.key;
        cursor = null;
        items = [];
        renderTabs();
        load();
      });
      tabsEl.appendChild(button);
    });
  }

  function card(item) {
    var wrap = el('article', 'cr-card' + (item.archived ? ' is-archived' : ''));
    wrap.setAttribute('data-cr-id', item.id);

    var thumb = el('div', 'cr-thumb');
    if (item.thumb_url && !item.archived) {
      var img = document.createElement('img');
      img.src = item.thumb_url;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', function () {
        thumb.textContent = KIND_GLYPH[item.kind] || '✦';
        img.remove();
      });
      thumb.appendChild(img);
    } else {
      thumb.textContent = KIND_GLYPH[item.kind] || '✦';
    }
    wrap.appendChild(thumb);
    wrap.appendChild(el('span', 'cr-kind', item.kind_label || '文章'));
    wrap.appendChild(el('h3', 'cr-title', item.title || '未命名产物'));
    wrap.appendChild(el('p', 'cr-summary', item.archived ? '图片已按 30 天策略清理，记录保留' : (item.summary || '暂无摘要')));

    var meta = el('div', 'cr-meta');
    meta.appendChild(el('span', 'cr-source', item.app_label || '创作'));
    meta.appendChild(el('span', '', when(item.created_at)));
    wrap.appendChild(meta);

    var actions = el('div', 'cr-actions');
    var open = el('button', 'cr-open', item.kind === 'image' ? '查看大图' : '阅读全文');
    open.type = 'button';
    open.addEventListener('click', function (event) {
      event.stopPropagation();
      openDetail(item);
    });
    actions.appendChild(open);

    var fav = el('button', 'cr-icon' + (item.is_favorite ? ' is-on' : ''), item.is_favorite ? '★' : '☆');
    fav.type = 'button';
    fav.title = item.is_favorite ? '取消收藏（收藏后永久保留）' : '收藏，永久保留';
    fav.setAttribute('aria-label', fav.title);
    fav.addEventListener('click', function (event) {
      event.stopPropagation();
      var next = !item.is_favorite;
      request('/api/me/creations/' + encodeURIComponent(item.id) + '/favorite', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ favorite: next })
      }).then(function () {
        item.is_favorite = next;
        fav.textContent = next ? '★' : '☆';
        fav.classList.toggle('is-on', next);
        fav.title = next ? '取消收藏（收藏后永久保留）' : '收藏，永久保留';
        fav.setAttribute('aria-label', fav.title);
      }).catch(function (err) { window.alert(err.message || '操作失败'); });
    });
    actions.appendChild(fav);

    var del = el('button', 'cr-icon', '×');
    del.type = 'button';
    del.title = '从记录中移除';
    del.setAttribute('aria-label', del.title);
    del.addEventListener('click', function (event) {
      event.stopPropagation();
      if (!window.confirm('从创作记录里移除这条？不会影响原产物文件。')) return;
      request('/api/me/creations/' + encodeURIComponent(item.id), { method: 'DELETE' })
        .then(function () { wrap.remove(); if (!gridEl.children.length) renderEmpty(); })
        .catch(function (err) { window.alert(err.message || '操作失败'); });
    });
    actions.appendChild(del);
    wrap.appendChild(actions);
    wrap.addEventListener('click', function () { openDetail(item); });
    return wrap;
  }

  function detailEmpty(title, text) {
    var box = el('div', 'cr-detail-empty');
    box.appendChild(el('strong', '', title));
    box.appendChild(document.createTextNode(text));
    return box;
  }

  function showDetailImage() {
    var image = detailImages[detailAt];
    if (!image) return;
    detailBody.textContent = '';
    var img = document.createElement('img');
    img.className = 'cr-detail-image';
    img.src = image.url;
    img.alt = detailTitle.textContent || '产物图片';
    img.addEventListener('error', function () {
      detailBody.textContent = '';
      detailBody.classList.remove('is-image');
      detailBody.appendChild(detailEmpty('图片已失效', '文件可能已按 30 天策略清理，记录仍保留。'));
      detailDownload.hidden = true;
      detailPager.hidden = true;
    });
    detailBody.appendChild(img);
    detailDownload.hidden = false;
    detailCopy.hidden = true;
    var many = detailImages.length > 1;
    detailPager.hidden = !many;
    if (many) {
      detailIndex.textContent = (detailAt + 1) + ' / ' + detailImages.length;
      detailPrev.disabled = detailAt === 0;
      detailNext.disabled = detailAt === detailImages.length - 1;
    }
  }

  function renderDetail(data) {
    detailTitle.textContent = data.title || '未命名产物';
    detailKind.textContent = data.kind === 'image' ? '图片' : '文章';
    detailMeta.textContent = (data.app_label || '创作') + ' · ' + when(data.created_at);
    detailImages = data.images || [];
    detailAt = 0;
    detailBodyText = data.body || '';
    detailDownload.hidden = true;
    detailCopy.hidden = true;
    detailCopy.textContent = '复制全文';
    detailCopy.classList.remove('is-done');
    detailPager.hidden = true;
    detailBody.textContent = '';
    detailBody.classList.remove('is-image');
    detailFoot.hidden = !data.source_url;
    detailOpen.href = data.source_url || '#';

    if (data.kind === 'image' && detailImages.length) {
      detailBody.classList.add('is-image');
      showDetailImage();
      return;
    }
    if (data.has_body) {
      detailCopy.hidden = false;
      detailBody.appendChild(el('div', 'cr-detail-text', data.body));
      detailImages.forEach(function (image) {
        var img = document.createElement('img');
        img.className = 'cr-detail-image';
        img.src = image.url;
        img.alt = '';
        detailBody.appendChild(img);
      });
      return;
    }
    detailBody.appendChild(detailEmpty(
      '暂无可预览内容',
      data.archived ? '图片已按 30 天策略清理，记录仍保留。'
        : '这个产物没有随任务结果保存正文或图片，可回到原工具查看。'));
  }

  function openDetail(item) {
    if (typeof detailRoot.showModal === 'function') detailRoot.showModal();
    else detailRoot.setAttribute('open', '');
    // showModal 会自动聚焦第一个按钮（关闭键），带出一圈焦点环；把焦点移到弹层本身。
    try {
      detailRoot.setAttribute('tabindex', '-1');
      detailRoot.focus({ preventScroll: true });
    } catch (e) {}
    detailBody.textContent = '';
    detailBody.classList.remove('is-image');
    detailDownload.hidden = true;
    detailCopy.hidden = true;
    detailCopy.textContent = '复制全文';
    detailCopy.classList.remove('is-done');
    detailPager.hidden = true;
    detailFoot.hidden = true;
    detailBodyText = '';
    detailBody.appendChild(el('div', 'cr-detail-empty', '正在读取产物…'));
    request('/api/me/creations/' + encodeURIComponent(item.id))
      .then(renderDetail)
      .catch(function (err) {
        detailBody.textContent = '';
        detailBody.appendChild(detailEmpty('读取失败', err.message || '稍后再试'));
      });
  }

  function closeDetail() {
    if (typeof detailRoot.close === 'function') detailRoot.close();
    else detailRoot.removeAttribute('open');
  }

  function downloadCurrent() {
    var image = detailImages[detailAt];
    if (!image) return;
    fetch(image.url, { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('download failed');
        return response.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = image.name || 'image.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      })
      .catch(function () { window.open(image.url, '_blank', 'noopener'); });
  }

  function copyText(text) {
    // 微信内置浏览器常没有 navigator.clipboard，必须留 execCommand 兜底。
    return new Promise(function (resolve, reject) {
      function fallback() {
        var area = document.createElement('textarea');
        area.value = text;
        area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px';
        document.body.appendChild(area);
        area.focus();
        area.select();
        try { area.setSelectionRange(0, text.length); } catch (e) {}
        var done = false;
        try { done = document.execCommand('copy'); } catch (e) {}
        area.remove();
        if (done) { resolve(); return; }
        var block = document.createElement('div');
        block.contentEditable = 'true';
        block.textContent = text;
        block.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px';
        document.body.appendChild(block);
        var range = document.createRange();
        range.selectNodeContents(block);
        var selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        try { done = document.execCommand('copy'); } catch (e) {}
        selection.removeAllRanges();
        block.remove();
        if (done) resolve(); else reject(new Error('copy failed'));
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(resolve, fallback);
      } else {
        fallback();
      }
    });
  }

  detailCopy.addEventListener('click', function () {
    if (!detailBodyText) return;
    copyText(detailBodyText).then(function () {
      detailCopy.textContent = '已复制';
      detailCopy.classList.add('is-done');
      setTimeout(function () {
        detailCopy.textContent = '复制全文';
        detailCopy.classList.remove('is-done');
      }, 1600);
    }).catch(function () {
      var textNode = detailRoot.querySelector('.cr-detail-text');
      if (textNode) {
        var range = document.createRange();
        range.selectNodeContents(textNode);
        var selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      detailCopy.textContent = '已全选，长按复制';
      setTimeout(function () { detailCopy.textContent = '复制全文'; }, 2400);
    });
  });

  detailDownload.addEventListener('click', downloadCurrent);
  detailPrev.addEventListener('click', function () {
    if (detailAt > 0) { detailAt -= 1; showDetailImage(); }
  });
  detailNext.addEventListener('click', function () {
    if (detailAt < detailImages.length - 1) { detailAt += 1; showDetailImage(); }
  });
  detailRoot.querySelector('[data-cr-detail-close]').addEventListener('click', closeDetail);
  detailRoot.addEventListener('click', function (event) {
    if (event.target === detailRoot) closeDetail();
  });

  function renderEmpty() {
    gridEl.textContent = '';
    var empty = el('div', 'cr-empty');
    empty.appendChild(el('strong', '', '还没有创作记录'));
    empty.appendChild(document.createTextNode('去首页做一张图或写一篇文章，产物会自动出现在这里。'));
    gridEl.appendChild(empty);
  }

  function request(url, options) {
    return fetch(url, Object.assign({ credentials: 'same-origin' }, options || {}))
      .then(function (response) {
        if (response.status === 401) throw new Error('请先登录');
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok) throw new Error(data.detail || '请求失败');
          return data;
        });
      });
  }

  function render() {
    gridEl.textContent = '';
    if (!items.length) { renderEmpty(); moreEl.hidden = true; return; }
    items.forEach(function (item) { gridEl.appendChild(card(item)); });
    moreEl.hidden = !cursor;
  }

  function load(append) {
    if (loading) return;
    loading = true;
    moreEl.disabled = true;
    var query = '?kind=' + encodeURIComponent(kind) + '&limit=20' +
      (append && cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    request('/api/me/creations' + query).then(function (data) {
      items = append ? items.concat(data.items || []) : (data.items || []);
      cursor = data.next_cursor || null;
      if (data.retention_days) {
        retentionEl.textContent = '产物保留 ' + data.retention_days + ' 天';
      }
      var expiring = data.expiring_count || 0;
      noticeEl.hidden = expiring === 0;
      noticeTextEl.textContent = '有 ' + expiring + ' 个产物将在 3 天内过期，点星标收藏可永久保留。';
      if (entryCountEl) {
        entryCountEl.hidden = expiring === 0;
        entryCountEl.textContent = expiring > 99 ? '99+' : String(expiring);
        entryCountEl.title = expiring + ' 个产物即将过期';
      }
      render();
    }).catch(function (err) {
      gridEl.textContent = '';
      gridEl.appendChild(el('div', 'cr-empty', err.message || '加载失败，稍后再试'));
      moreEl.hidden = true;
    }).finally(function () {
      loading = false;
      moreEl.disabled = false;
    });
  }

  moreEl.addEventListener('click', function () { load(true); });

  function openDialog() {
    if (typeof root.showModal === 'function') root.showModal();
    else root.setAttribute('open', '');
    if (booted) return;
    booted = true;
    renderTabs();
    load(false);
  }

  function closeDialog() {
    if (typeof root.close === 'function') root.close();
    else root.removeAttribute('open');
  }

  entry.addEventListener('click', openDialog);

  // 桌面侧栏「账户」组与「更多」菜单里的创作记录入口是锚点链接
  // （href="#creation-records"）。app-navigation 对带 hash 的链接不做路由
  // 拦截，这里接管点击直接弹窗，避免切视图白屏或跳 hash。「更多」菜单的
  // choice 还会再触发一次 link.click()，用 root.open 防重复 showModal。
  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest
      ? event.target.closest('a[href="#creation-records"]') : null;
    if (!link) return;
    event.preventDefault();
    if (root.open) return;
    openDialog();
  });

  var closeBtn = root.querySelector('[data-cr-close]');
  if (closeBtn) closeBtn.addEventListener('click', closeDialog);
  root.addEventListener('click', function (event) {
    if (event.target === root) closeDialog();
  });
})();
