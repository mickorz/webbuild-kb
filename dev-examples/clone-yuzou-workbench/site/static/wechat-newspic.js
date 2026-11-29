/* Shared WeChat newspic draft action for tie-tu, viral remix and article visual.
 * No publishing endpoint is called without a deliberate user click.
 */
(() => {
  const BASE = '/api/wechat/newspic';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function jsonFetch(url, options) {
    const response = await fetch(url, {credentials:'same-origin', cache:'no-store', ...options});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '接口请求失败');
    return data;
  }
  function textNode(tag, value, className = '') {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function imagesFor(source) {
    if (source === 'tie-tu') {
      return [...document.querySelectorAll('#tie-result [data-card-index] .card-image-slot img')]
        .map(node => node.getAttribute('src')).filter(Boolean);
    }
    if (source === 'viral-remix') {
      return [...document.querySelectorAll('#viral-remix-result .viral-generated')]
        .sort((a,b) => Number(a.dataset.referenceIndex)-Number(b.dataset.referenceIndex))
        .map(card => card.dataset.currentUrl || card.querySelector('.remix-poster img')?.getAttribute('src'))
        .filter(Boolean);
    }
    return [];
  }
  function mount(parent, config) {
    if (!parent || !config?.sourceId || !config.getPublication) return null;
    const root = document.createElement('section');
    root.className = 'wnp-panel';
    root.setAttribute('aria-label', '推送公众号图片消息草稿');
    parent.append(root);
    const head = document.createElement('div');
    head.className = 'wnp-head';
    head.append(textNode('strong', '发布到公众号'), textNode('span', '图片消息 · 仅存入草稿箱', 'wnp-muted'));
    root.append(head);
    const account = textNode('p', '正在检查公众号绑定…', 'wnp-account');
    root.append(account);
    const selector = document.createElement('label');
    selector.className = 'wnp-title';
    selector.append(textNode('span','推送标题'));
    const choices = document.createElement('select');
    choices.setAttribute('aria-label', '选择要推送的标题');
    const pub = config.getPublication() || {};
    (pub.titles || []).forEach((name,i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = '标题 ' + (i+1) + ' · ' + String(name || '').slice(0,24);
      choices.append(option);
    });
    selector.append(choices);
    root.append(selector);
    const count = textNode('p', '', 'wnp-muted wnp-count');
    root.append(count);
    const note = textNode('p','微信后台草稿可继续编辑。本操作不会发表或群发。','wnp-muted');
    root.append(note);
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'wnp-submit';
    action.textContent = '推送公众号草稿箱';
    root.append(action);
    const feedback = textNode('p','', 'wnp-feedback');
    feedback.setAttribute('role', 'status');
    root.append(feedback);

    let bound = false;
    let working = false;
    const refresh = () => {
      const amount = config.source === 'article-visual'
        ? document.querySelectorAll('#av-gallery .av-card').length
        : imagesFor(config.source).length;
      count.textContent = '当前已生成 ' + amount + ' 张图片 · 按成图顺序上传';
      action.disabled = working || !amount || !bound;
      return amount;
    };
    root.wnpRefresh = refresh;
    const accountWrap = document.createElement('label');
    accountWrap.className = 'wnp-title';
    accountWrap.append(textNode('span', '推送到'));
    const accountSelect = document.createElement('select');
    accountSelect.setAttribute('aria-label', '选择目标公众号');
    accountWrap.append(accountSelect);
    root.insertBefore(accountWrap, selector);
    const manage = document.createElement('a');
    manage.href = '/wechat-accounts';
    manage.className = 'wnp-setup-link';
    manage.textContent = '管理公众号 / 添加账号';
    account.after(manage);
    async function checkAccount() {
      try {
        const current = accountSelect.value;
        const response = await jsonFetch('/api/wechat/accounts');
        const items = response.accounts || [];
        accountSelect.replaceChildren();
        for (const item of items) {
          const option = document.createElement('option');
          option.value = item.id;
          option.textContent = item.name + ' · ' + item.appid_masked +
            (item.is_default ? '（默认）' : '');
          accountSelect.append(option);
        }
        const chosen = items.find(item => item.id === current) ||
          items.find(item => item.is_default) || items[0];
        bound = !!chosen;
        accountSelect.disabled = !bound;
        accountWrap.hidden = items.length <= 1;
        if (chosen) accountSelect.value = chosen.id;
        account.textContent = chosen ?
          '已自动读取：' + chosen.name + ' · ' + chosen.appid_masked :
          '尚未绑定公众号，请先去公众号管理中心设置 AppID';
      } catch (err) {
        bound = false;
        account.textContent = '账号状态读取失败：' + err.message;
      }
      refresh();
    }
    root.wnpCheckAccount = checkAccount;
    accountSelect.addEventListener('change', () => {
      feedback.textContent = '';
      restoreStatus().catch(() => {});
    });
    async function poll(id) {
      for (let i=0; i<200 && root.isConnected; i++) {
        const res = await jsonFetch(BASE+'/drafts/'+encodeURIComponent(id));
        if (res.status==='succeeded') {
          feedback.textContent='草稿创建成功！请前往公众号后台草稿箱确认图片顺序与配文。';
          working=false; refresh(); return;
        }
        if (res.status==='failed' || res.status==='unknown') {
          feedback.textContent = res.error || '微信草稿结果未确认，请在后台核对';
          working=false; refresh(); return;
        }
        feedback.textContent='正在上传图片并创建草稿，请勿重复点击。';
        await sleep(1800);
      }
      if (root.isConnected) feedback.textContent='任务仍在处理中，可稍后回到作品查看推送记录。';
      working=false; refresh();
    }
    action.onclick = async () => {
      if (working) return;
      const countNow=refresh();
      if (!countNow) { feedback.textContent='请先生成图片'; return; }
      const pubNow = config.getPublication() || {};
      const title = String((pubNow.titles || [])[Number(choices.value)||0] || '').trim();
      const content = String(pubNow.body || '').trim() +
        ((pubNow.tags || []).length ? '\n\n'+pubNow.tags.map(t=>('#'+String(t).replace(/^#/,''))).join(' ') : '');
      if (!title || !content.trim()) { feedback.textContent='请先生成并填写标题、配文'; return; }
      if (new TextEncoder().encode(title).length>64) {
        feedback.textContent='标题超过微信限制（64字节），请缩短标题后重试'; return;
      }
      if (!window.confirm('确认将当前图片和配文存入「'+accountSelect.selectedOptions[0]?.textContent+'」的草稿箱？不会直接发表。')) return;
      working=true; refresh(); feedback.textContent='正在准备推送…';
      try {
        if (config.savePublication) await config.savePublication();
        const request = {
          source:config.source, source_id:config.sourceId,
          account_id:accountSelect.value,
          title, content, image_urls:imagesFor(config.source), confirm:true
        };
        const created=await jsonFetch(BASE+'/drafts',{
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify(request)
        });
        if(created.status==='succeeded'){
          feedback.textContent='已创建公众号图片草稿，请到公众号后台核对。';
        } else if(created.status==='failed' || created.status==='unknown') {
          feedback.textContent=created.error||'推送失败，请查看公众号后台';
        } else await poll(created.id);
      } catch(err) {
        feedback.textContent=err.message;
      } finally {
        working=false; refresh();
      }
    };
    async function restoreStatus() {
      if (!root.isConnected || !accountSelect.value) return;
      try {
        const latest = await jsonFetch(BASE + '/last?source=' +
          encodeURIComponent(config.source) + '&source_id=' +
          encodeURIComponent(config.sourceId) + '&account_id=' +
          encodeURIComponent(accountSelect.value));
        const attempt = latest.last;
        if (!attempt || !root.isConnected) return;
        if (attempt.status === 'succeeded') {
          feedback.textContent = '该公众号最近一次推送成功，已存入草稿箱。';
        } else if (attempt.status === 'unknown') {
          feedback.textContent = attempt.error || '最近一次结果未确认，请到公众号后台核对。';
        } else if (attempt.status === 'failed') {
          feedback.textContent = attempt.error || '最近一次推送失败，可修正后重试。';
        } else if (attempt.status === 'pending' || attempt.status === 'running') {
          working = true;
          refresh();
          await poll(attempt.id);
        }
      } catch (_) { /* Older source may lack restorable draft metadata. */ }
    }
    checkAccount().then(restoreStatus).catch(() => {});
    window.addEventListener('focus', () => {
      if (root.isConnected && !working) {
        checkAccount().then(restoreStatus).catch(() => {});
      }
    });
    return root;
  }
  function refresh() {
    document.querySelectorAll('.wnp-panel').forEach(root => root.wnpRefresh?.());
  }
  function reloadAccounts() {
    document.querySelectorAll('.wnp-panel').forEach(root => {
      root.wnpCheckAccount?.().catch(() => {});
    });
  }
  window.WechatNewspic = {mount, refresh, reloadAccounts};
})();