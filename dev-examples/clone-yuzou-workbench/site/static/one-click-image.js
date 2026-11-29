/* 一键生图：提示词(+可选参考图锁主体) -> /api/tasks 队列（每张 2 积分）-> 串行出 N 张 */
(() => {
  const root = document.querySelector('#one-click-image');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const form = $('#oc-form'), input = $('#oc-prompt'), count = $('#oc-count');
  const sizeSel = $('#oc-size'), numSel = $('#oc-count-select'), start = $('#oc-start');
  const progress = $('#oc-progress'), progressText = $('#oc-progress-text');
  const errorBox = $('#oc-error'), empty = $('#oc-empty'), result = $('#oc-result');
  const gallery = $('#oc-gallery'), resultTitle = $('#oc-result-title');
  const fileInput = $('#oc-file'), drop = $('#oc-drop');
  const refPreview = $('#oc-ref-preview'), refImg = $('#oc-ref-img'), refName = $('#oc-ref-name');
  const costNum = $('#oc-cost-num'), hint = $('#oc-hint');
  let referenceDataUrl = '';
  let done = 0;
  let galleryUrls = [];

  // 微信内置浏览器对 <a download="data:..."> 支持很差，大图会静默失败。
  // 统一走 blob URL 再触发下载，实测在微信里稳定。
  function dataUrlToBlob(url) {
    const match = /^data:(image\/\w+);base64,(.*)$/s.exec(String(url || ''));
    if (!match) return fetch(url).then(r => r.blob());
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return Promise.resolve(new Blob([bytes], {type: match[1]}));
  }
  function saveImage(url, name) {
    return dataUrlToBlob(url).then(blob => {
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 3000);
      return true;
    }).catch(() => {
      toast('下载失败，可长按图片保存到相册', 'error');
      return false;
    });
  }
  // 点图片放大预览，放大层里再下载。微信里「点图片没反应」的兜底。
  function openPreview(index) {
    if (!galleryUrls[index]) return;
    let layer = root.querySelector('.oc-preview-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'oc-preview-layer';
      layer.innerHTML = '<div class="oc-preview-box"><button type="button" class="oc-preview-close" aria-label="关闭">×</button><img alt="图片预览" /><div class="oc-preview-actions"><button type="button" class="oc-preview-download oc-primary">下载这张 ↓</button><span class="oc-preview-tip"></span></div></div>';
      root.appendChild(layer);
      layer.addEventListener('click', e => { if (e.target === layer || e.target.closest('.oc-preview-close')) layer.hidden = true; });
      const download = layer.querySelector('.oc-preview-download');
      download.addEventListener('click', () => {
        const current = Number(layer.dataset.index || 0);
        const item = galleryUrls[current];
        if (item) saveImage(item.url, `一键生图-${item.index}.png`);
      });
    }
    const item = galleryUrls[index];
    layer.dataset.index = String(index);
    layer.querySelector('img').src = item.url;
    layer.querySelector('.oc-preview-tip').textContent = `第 ${item.index} / ${galleryUrls.length} 张`;
    layer.hidden = false;
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m, t) => { if (typeof showToast === 'function') showToast(m, t); };
  const key = () => globalThis.crypto?.randomUUID?.() || `one-click-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const updateCount = () => { count.textContent = `${input.value.length} / 1000 字`; };
  const updateCost = () => {
    const n = Number(numSel.value) || 1;
    costNum.textContent = `${n * 2} 积分`;
    hint.textContent = referenceDataUrl
      ? `已带参考图 · 生成 ${n} 张同一主体`
      : `提示词越具体，画面越贴近你想要的样子`;
  };
  input.addEventListener('input', updateCount);
  numSel.addEventListener('change', updateCost);
  updateCount(); updateCost();

  // ── 参考图上传：读文件 -> 压到 ≤10MB -> data URL ──
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast('只支持 PNG / JPG / WebP', 'error'); return; }
    try {
      const url = await compressImage(file);
      referenceDataUrl = url;
      refImg.src = url;
      refName.textContent = `${file.name} · ${(file.size / 1024).toFixed(0)}KB`;
      drop.hidden = true;
      refPreview.hidden = false;
      updateCost();
      toast('参考图已就绪，多张图会保持同一主体');
    } catch (err) {
      toast(err.message || '参考图读取失败', 'error');
    }
    fileInput.value = '';
  });
  $('#oc-ref-remove').addEventListener('click', () => {
    referenceDataUrl = ''; refImg.removeAttribute('src'); refName.textContent = '';
    refPreview.hidden = true; drop.hidden = false; fileInput.value = ''; updateCost();
  });

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.onload = () => {
        const raw = String(reader.result || '');
        // 原图够小直接用（data URL 体积 ≈ 文件 * 1.34）
        if (file.size <= 7 * 1024 * 1024) return resolve(raw);
        const img = new Image();
        img.onerror = () => reject(new Error('图片解码失败'));
        img.onload = () => {
          const max = 2048;
          let w = img.width, h = img.height;
          if (Math.max(w, h) > max) { const r = max / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
          const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });
  }

  function setBusy(busy) {
    start.disabled = busy; input.readOnly = busy; sizeSel.disabled = busy; numSel.disabled = busy;
    fileInput.disabled = busy;
    start.textContent = busy ? '生成中…' : '生成图片 →';
    progress.hidden = !busy;
    errorBox.hidden = true;
  }

  async function apiJson(response) {
    let data = {};
    try { data = await response.json(); } catch (_) { /* 空响应 */ }
    if (response.status === 401) {
      if (typeof showAuth === 'function') showAuth(true);
      throw new Error('请先登录');
    }
    if (!response.ok) throw new Error(data.detail || data.error || `请求失败（${response.status}）`);
    return data;
  }

  // 单张任务：提交 -> 轮询 -> 返回图片 url
  async function generateOne(prompt, size, reference) {
    const controller = new AbortController();
    const accepted = await apiJson(await fetch('/api/tasks', {
      method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        type: 'one_click_image', idempotency_key: key(),
        payload: {prompt, size, reference_image: reference || ''},
      }),
      signal: controller.signal,
    }));
    const jobId = accepted.job?.id;
    if (!jobId) throw new Error('任务未返回编号');
    // 轮询必须有上限：否则部署切换打断的任务会永远停在 running，用户只能干等。
    // 8 分钟覆盖正常出图；超时只提示去记录查看，绝不自动重试（幂等键每次随机，重试会重复扣费）。
    const pollDeadline = Date.now() + 5 * 60 * 1000;
    while (true) {
      await new Promise(r => setTimeout(r, 900));
      const state = await apiJson(await fetch(`/api/tasks/${encodeURIComponent(jobId)}`, {credentials:'same-origin', signal: controller.signal}));
      const job = state.job || {};
      if (job.status === 'succeeded') return job.result?.image?.url;
      if (job.status === 'failed' || job.status === 'canceled') throw new Error(job.error || '生成失败，积分已退还');
      if (Date.now() >= pollDeadline) throw new Error('任务处理时间较长，请稍后到创作记录查看结果，不要重复提交');
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (start.disabled) return;
    const prompt = input.value.trim();
    if (!prompt) { toast('先写清楚你想要的画面', 'error'); return; }
    if (typeof currentAccount === 'undefined' || !currentAccount?.id) {
      if (typeof showAuth === 'function') showAuth(true);
      return;
    }
    const total = Number(numSel.value) || 1;
    const size = sizeSel.value;
    const reference = referenceDataUrl;
    setBusy(true); empty.hidden = true; result.hidden = true;
    done = 0;

    let elapsed = 0;
    const tick = setInterval(() => {
      elapsed += 1;
      progressText.textContent = `正在生成第 ${done + 1} / ${total} 张 · 已用时 ${Math.floor(elapsed/60)}分${String(elapsed%60).padStart(2,'0')}秒`;
    }, 1000);
    progressText.textContent = `正在生成第 1 / ${total} 张…`;
    const urls = [], failures = [];

    try {
      for (let i = 0; i < total; i++) {
        progressText.textContent = `正在生成第 ${i + 1} / ${total} 张…`;
        try {
          const url = await generateOne(prompt, size, reference);
          if (url) urls.push({index: i + 1, url});
        } catch (err) {
          failures.push({index: i + 1, msg: err.message || '生成失败'});
        }
        done = i + 1;
      }
      if (!urls.length) throw new Error(failures[0]?.msg || '生成失败，积分已退还');
      // 渲染画廊
      gallery.replaceChildren();
      galleryUrls = urls.slice();
      urls.forEach(({index, url}, position) => {
        const card = document.createElement('div');
        card.className = 'oc-card-img';
        const image = document.createElement('img');
        image.src = url;
        image.alt = `第 ${index} 张`;
        image.title = '点击查看大图';
        image.addEventListener('click', () => openPreview(position));
        const foot = document.createElement('div');
        foot.className = 'oc-card-img-foot';
        const label = document.createElement('span');
        label.textContent = `第 ${index} 张`;
        const download = document.createElement('button');
        download.type = 'button';
        download.className = 'oc-card-download';
        download.textContent = '下载 ↓';
        download.addEventListener('click', () => saveImage(url, `一键生图-${index}.png`));
        foot.append(label, download);
        card.append(image, foot);
        gallery.appendChild(card);
      });
      failures.forEach(f => {
        const el = document.createElement('div'); el.className = 'oc-card-err';
        el.textContent = `第 ${f.index} 张失败：${f.msg}`; gallery.appendChild(el);
      });
      resultTitle.textContent = reference ? `同一主体 · ${urls.length} 张` : `${prompt.slice(0, 18)}${prompt.length > 18 ? '…' : ''}`;
      // 顶栏下载按钮：用 blob 下载多张，微信内 data URL 的 download 属性会静默失败。
      const topDownload = $('#oc-download');
      topDownload.removeAttribute('href');
      topDownload.onclick = () => {
        if (!galleryUrls.length) return;
        galleryUrls.forEach((item, i) => setTimeout(
          () => saveImage(item.url, `一键生图-${item.index}.png`), i * 400));
        toast(`开始下载 ${galleryUrls.length} 张图片`);
      };
      result.hidden = false;
      toast(`已生成 ${urls.length} 张，消耗 ${urls.length * 2} 积分${failures.length ? ` · ${failures.length} 张失败已退款` : ''}`);
    } catch (err) {
      errorBox.textContent = err.message || '生成失败，请稍后重试';
      errorBox.hidden = false; empty.hidden = false;
    } finally {
      clearInterval(tick);
      setBusy(false);
    }
  });

  $('#oc-again').addEventListener('click', () => {
    result.hidden = true; empty.hidden = false; input.focus(); input.select();
  });
})();
