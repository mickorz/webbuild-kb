// 给回放站的 studio/index.html 注入「重播过渡动画」按钮（幂等，可反复执行）
// 用法: node inject-anim-replay-button.mjs
// 逻辑: 详情视图（#swarmReplayBtn 可见）→ 调原站 window.__replaySwarmIntro() 强制重播
//       多 AI 光标线框演示（Claude/Cursor/Codex/Figma/MCP）；列表视图 → 重写可见容器
//       innerHTML 重播卡片逐个浮现动画（rise-blur stagger）。
// 注意: fast-merge --prefer-new 覆盖 index.html 后按钮会丢，重跑本脚本即可恢复。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const HTML = 'archive-screenbench/files/screenbench.dev/studio/index.html'
if (!existsSync(HTML)) { console.error('找不到 ' + HTML + '（请在 workspace/screenbench 目录下运行）'); process.exit(1) }

let html = readFileSync(HTML, 'utf8')
// 支持更新：先移除旧版按钮块（老版本用 animation 重置手法，只有视口内卡片重播）
html = html.replace(/<script data-anim-replay-btn>[\s\S]*?<\/script>/, '')
if (html.includes('data-anim-replay-btn')) { console.log('按钮已存在且无法移除，跳过'); process.exit(0) }

const block = `
<script data-anim-replay-btn>
/* 回放专属：重播列表逐个浮现动画（rise-blur stagger），不影响原站逻辑 */
(function(){
  function replay(){
    /* 优先重播 swarm 过渡动画（进入详情时的多 AI 光标线框演示，调原站强制重播 API） */
    var swarmBtn = document.getElementById('swarmReplayBtn');
    if (typeof window.__replaySwarmIntro === 'function' && swarmBtn && !swarmBtn.hidden) {
      window.__replaySwarmIntro();
      return;
    }
    /* 列表视图：重播卡片逐个浮现（重写可见容器 innerHTML，新元素插入 = 动画从头播） */
    var groups = new Map();
    var reflowed = 0;
    document.querySelectorAll('.gcard, .phone, .update-pill').forEach(function(el){
      var vis;
      try { vis = el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null; } catch(e){ vis = el.offsetParent !== null; }
      if (!vis) return;
      if (el.classList.contains('gcard')) {
        var container = el.parentElement;
        if (container && !groups.has(container)) groups.set(container, container.innerHTML);
      } else {
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
        reflowed++;
      }
    });
    groups.forEach(function(html, container){
      container.innerHTML = '';
      void container.offsetWidth;
      container.innerHTML = html;
    });
    if (!groups.size && !reflowed) console.warn('当前视图没有可重播的卡片');
  }
  var btn = document.createElement('button');
  btn.id = 'animReplayBtn';
  btn.textContent = '重播过渡动画';
  btn.setAttribute('title', '重播卡片逐个浮现动画（回放专属测试按钮）');
  Object.assign(btn.style, {
    position: 'fixed', right: '14px', bottom: '14px', zIndex: 99999,
    padding: '7px 14px', borderRadius: '999px', border: '1px solid rgba(255,255,255,.25)',
    background: 'rgba(17,17,19,.82)', color: '#fff', fontSize: '12px', fontWeight: '700',
    cursor: 'pointer', opacity: '.72', backdropFilter: 'blur(4px)'
  });
  btn.addEventListener('mouseenter', function(){ btn.style.opacity = '1'; });
  btn.addEventListener('mouseleave', function(){ btn.style.opacity = '.72'; });
  btn.addEventListener('click', replay);
  document.body.appendChild(btn);
})();
</script>`

if (!html.includes('</body>')) { console.error('HTML 里没有 </body>'); process.exit(1) }
html = html.replace('</body>', block + '\n</body>')
writeFileSync(HTML, html)
console.log('注入完成: ' + HTML)
