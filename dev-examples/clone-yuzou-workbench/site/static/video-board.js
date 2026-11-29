/* Read-only local snapshots; never hits the paid upstream API from the browser. */
(() => {
  const root = document.querySelector('#video-board');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (n) => n == null ? '—' : Number(n) >= 10000 ?
    (Number(n)/10000).toFixed(1).replace(/\.0$/,'')+'万' : Number(n).toLocaleString('zh-CN');
  const member = () => window.ViralInsightsMembership?.open?.('video-board');
  const state = { loaded:false,enabled:false,preview:false,industry:'',q:'',sort:'rank',
    days:0,fans:0,offset:0,hasMore:false,loading:false,seq:0,controller:null,items:new Map() };
  let savedOverflow = '';
  // Keep the navigation item hidden until the server confirms the data source
  // and commercial-display switch are both enabled. No upstream API call here.
  const availability = fetch('/api/video-board/meta', {
    credentials: 'same-origin', cache: 'no-store',
  }).then(r => { if (!r.ok) throw Error('unavailable'); return r.json(); })
    .then(meta => {
      document.documentElement.dataset.videoBoardEnabled = meta.enabled ? '1' : '0';
      return meta;
    }).catch(() => {
      document.documentElement.dataset.videoBoardEnabled = '0';
      return null;
    });

  function closeDetail() {
    if ($('#vb-drawer').hidden) return;
    $('#vb-drawer').hidden = $('#vb-shade').hidden = true;
    $('#vb-drawer').innerHTML = '';
    document.body.style.overflow = savedOverflow;
  }
  function detail(id) {
    if (state.preview) { member(); return; }
    const v = state.items.get(id);
    if (!v) return;
    const time = v.publish_at && !Number.isNaN(Date.parse(v.publish_at))
      ? new Date(v.publish_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}) : '未知';
    const metrics = [['播放量',v.play_count],['点赞量',v.like_count],
      ['评论量',v.comment_count],['粉丝量',v.fans_count]];
    $('#vb-drawer').innerHTML = '<div class="vb-drawer-head"><b>低粉爆款 · 详情</b><button class="vb-drawer-close" data-close type="button" aria-label="关闭">×</button></div>'
      + (v.cover_url ? '<img src="'+esc(v.cover_url)+'" referrerpolicy="no-referrer" alt="视频封面">' : '')
      + '<h2>'+esc(v.title)+'</h2><p>'+esc(v.author_name||'未知作者')+' · '+esc(v.industry)+' · '+esc(time)+'</p>'
      + '<div class="vb-metrics">'+metrics.map(([k,n])=>'<div><small>'+k+'</small><strong>'+fmt(n)+'</strong></div>').join('')+'</div>'
      + '<p>数据来源为第三方低粉爆款榜，缺失指标不推算。智能行业分类仅供参考。</p>'
      + '<a class="vb-act primary" href="'+esc(v.video_url)+'" target="_blank" rel="noopener noreferrer">查看抖音原视频 ↗</a>';
    savedOverflow = document.body.style.overflow;
    $('#vb-shade').hidden = $('#vb-drawer').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function card(v,i) {
    const key = v.video_id || 'preview-'+i;
    state.items.set(key,v);
    const cover = v.cover_url ? '<img src="'+esc(v.cover_url)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="">'
      : '<span class="vb-fallback">暂无封面</span>';
    const numbers = state.preview ? '<span>会员解锁指标</span>' :
      '<span>'+fmt(v.play_count)+' 播放</span><span>'+fmt(v.like_count)+' 点赞</span>';
    return '<article class="vb-card"><button type="button" class="vb-cover" data-detail="'+esc(key)+'" aria-label="查看视频详情">'
      +cover+'<span class="vb-rank '+(v.rank_no <= 3 ? 'top':'')+'">#'+esc(v.rank_no)+'</span>'
      +'<span class="vb-play" aria-hidden="true">▶</span><span class="vb-overlay">'+numbers+'</span></button>'
      +'<div class="vb-body"><button type="button" data-detail="'+esc(key)+'" class="vb-title">'+esc(v.title)+'</button>'
      +'<div class="vb-facts"><em>'+esc(v.industry||'其他')+'</em>'
      +(v.industry_source==='inferred'?'<em>智能归类</em>':'')+'</div>'
      +(v.author_name ? '<div class="vb-author">'+esc(v.author_name)+'</div>':'')
      +'<div class="vb-actions"><button type="button" class="vb-act" data-detail="'+esc(key)+'">查看详情</button>'
      +(!state.preview && v.video_url?'<a class="vb-act primary" href="'+esc(v.video_url)+'" target="_blank" rel="noopener noreferrer">原视频 ↗</a>':'')
      +'</div></div></article>';
  }
  function fixImages() {
    $('#vb-grid').querySelectorAll('img').forEach(img => {
      const fallback = () => {
        const span=document.createElement('span');
        span.className='vb-fallback';span.textContent='暂无封面';img.replaceWith(span);
      };
      if (img.complete && !img.naturalWidth) fallback();
      else img.addEventListener('error',fallback,{once:true});
    });
  }
  function empty(title,msg) {
    $('#vb-grid').innerHTML='<div class="vb-state"><strong>'+esc(title)+'</strong>'+esc(msg)+'</div>';
    $('#vb-more').hidden=true;
  }
  function categories(list,total) {
    $('#vb-tracks').innerHTML=[{name:'',count:total},...(list||[])].map(x=>
      '<button type="button" class="vb-track" data-industry="'+esc(x.name)+'" aria-pressed="'+(state.industry===x.name)+'">'
      +esc(x.name||'全部')+' <small>'+esc(x.count)+'</small></button>').join('');
  }
  async function load(append=false) {
    if (append && (state.loading || !state.hasMore || state.preview)) return;
    state.controller?.abort();
    const controller=new AbortController(),seq=++state.seq;
    state.controller=controller;state.loading=true;
    if (!append) { state.offset=0;state.items.clear();empty('正在加载','读取最新可用快照…'); }
    const params=new URLSearchParams({offset:String(state.offset),limit:'24',sort:state.sort});
    if(state.industry)params.set('industry',state.industry);
    if(state.q)params.set('q',state.q);
    if(state.days)params.set('days',String(state.days));
    if(state.fans)params.set('fans_max',String(state.fans));
    try {
      const res=await fetch('/api/video-board?'+params,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error('HTTP '+res.status);
      const data=await res.json();if(seq!==state.seq)return;
      state.preview=!!data.preview;
      const items=data.items||[];
      const markup=items.map((item,i)=>card(item,state.offset+i)).join('');
      if(append)$('#vb-grid').insertAdjacentHTML('beforeend',markup);
      else {$('#vb-grid').innerHTML=markup;categories(data.categories,data.total||0);}
      if(!append && !items.length)empty('暂时没有视频','换个行业或筛选条件，或等下一次采集。');
      fixImages();
      state.offset+=items.length;state.hasMore=!!data.has_more;
      $('#vb-more').hidden=!state.hasMore||state.preview;
      $('#vb-unlock').hidden=!state.preview;
      $('#vb-meta').textContent=(state.preview?'会员预览 · ':'')
        +'共 '+(data.total||0)+' 条 · 快照日期 '+(data.stat_date||'—')
        +(data.degraded?' · 暂未更新':'');
    } catch(e) {
      if(e.name!=='AbortError')empty('榜单暂时不可用','请稍后重试，旧数据不会被删除。');
    } finally {if(seq===state.seq)state.loading=false;}
  }
  async function ensureLoaded() {
    if(state.loaded)return;
    state.loaded=true;
    try {
      const meta = await availability;
      if (!meta) throw Error('meta');
      state.enabled=!!meta.enabled;
      if(!state.enabled){empty('榜单内测准备中','数据源未完成商业授权或功能尚未启用。');return;}
      $('#vb-stamp').textContent=meta.stale?'最近可用榜单':'最近已更新';
      await load();
    }catch{empty('无法读取榜单','请稍后重试。');}
  }
  function change() {if(state.preview){member();return;}if(state.enabled)load();}
  $('#vb-tracks').addEventListener('click',e=>{const el=e.target.closest('[data-industry]');if(el){state.industry=el.dataset.industry;change();}});
  [['#vb-sort','sort',String],['#vb-days','days',Number],['#vb-fans','fans',Number]].forEach(([selector,key,parse])=>{
    $(selector).addEventListener('change',e=>{state[key]=parse(e.target.value);change();});
  });
  let timeout;
  $('#vb-search').addEventListener('input',e=>{
    clearTimeout(timeout);const value=e.target.value.trim().slice(0,80);
    timeout=setTimeout(()=>{state.q=value;change();},350);
  });
  $('#vb-more').addEventListener('click',()=>load(true));
  $('#vb-unlock').addEventListener('click',member);
  $('#vb-grid').addEventListener('click',e=>{const el=e.target.closest('[data-detail]');if(el)detail(el.dataset.detail);});
  $('#vb-drawer').addEventListener('click',e=>{if(e.target.closest('[data-close]'))closeDetail();});
  $('#vb-shade').addEventListener('click',closeDetail);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDetail();});
  window.addEventListener('account-changed',()=>{
    closeDetail();state.controller?.abort();state.loaded=false;state.preview=false;
    state.items.clear();state.loading=false;if(!root.hidden)ensureLoaded();
  });
  window.VideoBoardView={ensureLoaded,closeDetail};
  // 深链直接进入 /video-board 时，app.js（更靠前的 defer 脚本）初始化时本模块
  // 尚未注册，ensureLoaded 被 optional chaining 跳过且不会再触发。这里自检兜底。
  if (!root.hidden) requestAnimationFrame(() => { if (!root.hidden) ensureLoaded(); });
})();
