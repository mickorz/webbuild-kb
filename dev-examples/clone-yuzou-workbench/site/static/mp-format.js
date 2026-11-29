/* 公众号排版 · 独立 Tab（正文交给公众号排版 Skill，不接创作流程，不要求公众号授权）。
 *
 * 流程：粘贴（Markdown / 纯文本 / Word·飞书富文本 / .md·.txt 导入）
 *      → 选版式 × 配色 × 字号·行距·段距 → 实时预览 → 一键复制富文本 → 贴进公众号后台。
 *
 * 复制底线：产物是「元素级内联样式」的 HTML，没有 <style>、没有 JS、没有
 * Flex/Grid、没有伪元素，天生抗微信编辑器清洗。复制走 PublisherCopy.copyHtml
 * （ClipboardItem 双写 text/html + text/plain，回读校验，失败自动降级为选区复制）。
 * 微信后台真机效果：尚未实测，UI 内有明确标注。
 */
(() => {
  const root = document.querySelector('#mp-format');
  if (!root) return;
  const $ = name => root.querySelector(`[data-mpf-${name}]`);
  /* 顶栏与文末动作条各有一个「复制到公众号」，两个都要能点、都要同步禁用态 */
  const $$ = name => Array.from(root.querySelectorAll(`[data-mpf-${name}]`));
  const THEMES = window.MP_FORMAT_THEMES || [];
  const PRO_THEMES = window.GZH_LAYOUT_PRO_THEMES || [];
  /* 六套固定排版以 PRO_THEMES 为准：基础主题脚本加载失败也不能让主题区空白 */
  if (!THEMES.length && !PRO_THEMES.length) return;

  /* ───────────── 基础工具 ───────────── */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const attr = v => String(v || '').replace(/"/g, "'");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  /* 元素存取都走这三个：节点缺失时静默跳过，不让单个笔误拖垮整个页面。 */
  const setText = (name, value) => { const el = $(name); if (el) el.textContent = value; };
  const setRange = (name, value) => { const el = $(name); if (el) el.value = value; };
  const on = (name, event, handler) => { const el = $(name); if (el) el.addEventListener(event, handler); return el; };

  /* 颜色 <-> HSL。recolor 只动「彩色」：饱和度过低或过亮过暗的灰阶保持原样。 */
  function hexToRgb(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l * 100];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
    return [h * 60, s * 100, l * 100];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360; s /= 100; l /= 100;
    if (s === 0) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => {
      t = ((t % 1) + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  const hslHex = (h, s, l) => '#' + hslToRgb(h, s, l).map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

  /* 六套配色：null = 主题原色，其余是目标主色相。 */
  // 主题卡上不露英文分类值，统一成中文短语。
  const CATEGORY_LABEL = {minimal: '极简', creative: '创意', business: '商务', tech: '科技', story: '故事', wechat: '公众号', wenyan: '古风'};
  const categoryLabel = theme => CATEGORY_LABEL[theme.category] || theme.category || '';

  const PALETTES = [
    {id: 'origin', name: '原色', hue: null, swatch: 'linear-gradient(135deg,#8a8f98 45%,#3d434b 45%)'},
    {id: 'ikb', name: '克莱因蓝', hue: 226, swatch: '#1D3FBF'},
    {id: 'pine', name: '松绿', hue: 152, swatch: '#14684A'},
    {id: 'ember', name: '暖橙', hue: 24, swatch: '#C25E2E'},
    {id: 'wine', name: '酒红', hue: 348, swatch: '#8E2F3C'},
    {id: 'violet', name: '黛紫', hue: 268, swatch: '#5B44A8'},
  ];

  function recolorCss(css, fromAccent, toHue) {
    if (!css || toHue === null || toHue === undefined) return css;
    const from = rgbToHsl(...hexToRgb(fromAccent || '#4B6FE8'));
    const fromHue = from[0], fromSat = Math.max(from[1], 30);
    const mapHex = hex => {
      const [h, s, l] = rgbToHsl(...hexToRgb(hex));
      if (s < 10 || l > 92 || l < 8) return hex;      // 灰阶 / 近白近黑不动
      const ns = clamp(s * (fromSat / Math.max(fromSat, 1)), 12, 78);
      return hslHex(toHue + (h - fromHue), ns, l);
    };
    const mapRgb = (m, r, g, b) => {
      const [h, s, l] = rgbToHsl(+r, +g, +b);
      if (s < 10 || l > 92 || l < 8) return m;
      const ns = clamp(s * (fromSat / Math.max(fromSat, 1)), 12, 78);
      return 'rgb(' + hslToRgb(toHue + (h - fromHue), ns, l).map(v => Math.round(v)).join(',') + ')';
    };
    return String(css)
      .replace(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g, m => mapHex(m))
      .replace(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/g, mapRgb);
  }

  /* 样式微调：字号整体缩放（只乘 px，em 随 root 已等比）、root 行距、段落上下间距。 */
  function adjustCss(css, el, adj) {
    let out = String(css || '');
    if (!out) return out;
    if (adj.fontSize !== 1) {
      out = out.replace(/font-size:\s*([\d.]+)px/g, (m, n) => 'font-size:' + Math.round(+n * adj.fontSize * 10) / 10 + 'px');
    }
    if (el === 'root' && adj.lineHeight) {
      if (/line-height:\s*[\d.]+/.test(out)) out = out.replace(/line-height:\s*[\d.]+/, 'line-height:' + adj.lineHeight);
      else out += ';line-height:' + adj.lineHeight;
    }
    if (el === 'p' && adj.paraSpacing !== 1) {
      let top = 0, bottom = 0, others = '';
      const m = out.match(/margin:\s*([^;]+);?/);
      if (m) {
        const parts = m[1].trim().split(/\s+/).map(v => parseFloat(v) || 0);
        if (parts.length === 1) { top = bottom = parts[0]; others = parts[0] + 'px'; }
        else if (parts.length === 2) { top = bottom = parts[0]; others = parts[0] + 'px ' + parts[1] + 'px'; }
        else if (parts.length === 3) { top = parts[0]; bottom = parts[2]; others = parts[0] + 'px ' + parts[1] + 'px ' + parts[2] + 'px'; }
        else { top = parts[0]; bottom = parts[2]; others = m[1].trim(); }
        out = out.replace(/margin:\s*[^;]+;?/, '');
      }
      const mt = out.match(/margin-top:\s*([\d.]+)px/), mb = out.match(/margin-bottom:\s*([\d.]+)px/);
      if (mt) { top = +mt[1]; out = out.replace(/margin-top:\s*[\d.]+px;?/, ''); }
      if (mb) { bottom = +mb[1]; out = out.replace(/margin-bottom:\s*[\d.]+px;?/, ''); }
      const nt = Math.round(top * adj.paraSpacing), nb = Math.round(bottom * adj.paraSpacing);
      out += ';margin-top:' + nt + 'px;margin-bottom:' + nb + 'px;';
    }
    return out;
  }

  /* ───────────── 内容解析：统一块模型 ─────────────
     block = {type, text?, runs?, items?, src?, alt?, head?, rows?, lang?}
     run   = {t:文本, b/i/u/d/code, href} */
  function parseInline(text) {
    const runs = [];
    const push = (t, flags) => { if (t) runs.push(Object.assign({t}, flags)); };
    let rest = String(text);
    const re = /(`[^`]+`)|(!?\[[^\]]*\]\([^)\s]+\))|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\n]+\*)|(__[^_]+__)/g;
    let last = 0, m;
    while ((m = re.exec(rest))) {
      push(rest.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith('`')) push(tok.slice(1, -1), {code: 1});
      else if (tok.startsWith('![')) {
        const mm = tok.match(/!\[([^\]]*)\]\(([^)\s]+)\)/);
        if (mm) push(mm[1], {img: 1, href: mm[2]});
      } else if (tok.startsWith('[')) {
        const mm = tok.match(/\[([^\]]*)\]\(([^)\s]+)\)/);
        if (mm) push(mm[1], {href: mm[2]});
      } else if (tok.startsWith('**') || tok.startsWith('__')) push(tok.slice(2, -2), {b: 1});
      else if (tok.startsWith('~~')) push(tok.slice(2, -2), {del: 1});
      else push(tok.slice(1, -1), {i: 1});
      last = m.index + tok.length;
    }
    push(rest.slice(last));
    return runs.length ? runs : (text ? [{t: text}] : []);
  }

  function parseMarkdown(src) {
    const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let para = [], quote = [], list = null, inCode = false, codeBuf = [], codeLang = '';
    const flushPara = () => { if (para.length) { blocks.push({type: 'p', runs: parseInline(para.join(' '))}); para = []; } };
    const flushQuote = () => { if (quote.length) { blocks.push({type: 'quote', runs: parseInline(quote.join(' '))}); quote = []; } };
    const flushList = () => { if (list) { blocks.push(list); list = null; } };
    const flushAll = () => { flushPara(); flushQuote(); flushList(); };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (inCode) {
        if (/^\s*```/.test(line)) { blocks.push({type: 'pre', text: codeBuf.join('\n'), lang: codeLang}); codeBuf = []; inCode = false; }
        else codeBuf.push(line);
        continue;
      }
      if (/^\s*```/.test(line)) { flushAll(); inCode = true; codeLang = line.replace(/^\s*```/, '').trim(); continue; }
      if (!line.trim()) { flushAll(); continue; }
      const hm = line.match(/^(#{1,4})\s+(.*)$/);
      if (hm) { flushAll(); blocks.push({type: 'h' + hm[1].length, runs: parseInline(hm[2].trim())}); continue; }
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushAll(); blocks.push({type: 'hr'}); continue; }
      const im = line.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/);
      if (im) { flushAll(); blocks.push({type: 'img', src: im[2], alt: im[1]}); continue; }
      if (/^\s*>/.test(line)) { flushPara(); flushList(); quote.push(line.replace(/^\s*>\s?/, '')); continue; }
      const tb = [];
      if (/^\s*\|.*\|\s*$/.test(line)) {
        const next = lines[i + 1] || '';
        if (/^\s*\|[\s:|-]+\|?\s*$/.test(next) && /-/.test(next)) {
          flushAll();
          const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
          // 单元格必须走 parseInline 转成 run 数组：renderArticle 按 runs 渲染，
          // 直接塞字符串会被逐字符迭代，整张表变成空白。
          const head = cells(line).map(cellText => parseInline(cellText));
          i += 1;
          const rows = [];
          while (i + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[i + 1] || '')) {
            i += 1;
            rows.push(cells(lines[i]).map(cellText => parseInline(cellText)));
          }
          blocks.push({type: 'table', head, rows});
          continue;
        }
      }
      const um = line.match(/^(\s*)[-*+]\s+(.*)$/);
      const om = line.match(/^(\s*)\d+[.、)]\s+(.*)$/);
      if (um || om) {
        flushPara(); flushQuote();
        const kind = um ? 'ul' : 'ol';
        if (!list || list.type !== kind) { flushList(); list = {type: kind, items: []}; }
        list.items.push({runs: parseInline((um || om)[2]), depth: (um || om)[1].length >= 2 ? 1 : 0});
        continue;
      }
      flushQuote(); flushList();
      para.push(line.trim());
    }
    if (inCode && codeBuf.length) blocks.push({type: 'pre', text: codeBuf.join('\n'), lang: codeLang});
    flushAll();
    return blocks;
  }

  /* Word / 飞书等富文本粘贴：白名单清洗后转块模型，脚本与事件属性全部丢弃。 */
  const RT_ALLOWED = {P:'p', DIV:'p', H1:'h1', H2:'h2', H3:'h3', H4:'h4', H5:'h4', H6:'h4',
    BLOCKQUOTE:'quote', UL:'ul', OL:'ol', LI:'li', TABLE:'table', THEAD:'thead', TBODY:'tbody',
    TR:'tr', TH:'th', TD:'td', STRONG:'b', B:'b', EM:'i', I:'i', U:'u', DEL:'del', S:'del',
    CODE:'code', PRE:'pre', A:'a', IMG:'img', BR:'br', HR:'hr', SPAN:'span', FIGURE:'figure', FIGCAPTION:'figcaption'};

  function runsFromDom(node) {
    const runs = [];
    const walk = (n, flags) => {
      for (const child of n.childNodes) {
        if (child.nodeType === 3) { runs.push(Object.assign({t: child.nodeValue}, flags)); continue; }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName;
        if (tag === 'BR') { runs.push({t: '\n'}); continue; }
        if (tag === 'IMG') {
          runs.push({t: child.getAttribute('alt') || '[图片]', img: 1, href: child.getAttribute('src') || ''});
          continue;
        }
        if (!(tag in RT_ALLOWED)) { walk(child, flags); continue; }   // 未知标签：只取文本
        const f = Object.assign({}, flags);
        if (tag === 'STRONG' || tag === 'B') f.b = 1;
        if (tag === 'EM' || tag === 'I') f.i = 1;
        if (tag === 'U') f.u = 1;
        if (tag === 'DEL' || tag === 'S') f.del = 1;
        if (tag === 'CODE') f.code = 1;
        if (tag === 'A') f.href = child.getAttribute('href') || '';
        walk(child, f);
      }
    };
    walk(node, {});
    return runs;
  }

  function blocksFromRichtext(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.querySelectorAll('script,style,meta,link,iframe,object,embed,noscript').forEach(n => n.remove());
    const blocks = [];
    /* 微信编辑器常用 <br><br> 代替分段。以前整篇会渲染成「一段 + 一堆 <br>」，
       段落间距全丢，看着就是没排版。这里遇到连续两个换行就切段。 */
    const pushParagraph = runs => {
      let buf = [], brs = 0;
      const flush = () => {
        const kept = buf.filter(r => (r.t == null ? '' : String(r.t)).trim());
        if (kept.length) blocks.push({type: 'p', runs: kept});
        buf = [];
      };
      for (const r of runs) {
        const isBr = r.t === '\n' && !r.b && !r.i && !r.u && !r.del && !r.code && !r.href && !r.img;
        if (isBr) { brs += 1; if (brs >= 2) flush(); continue; }
        brs = 0;
        buf.push(r);
      }
      flush();
    };
    const walk = container => {
      for (const node of container.childNodes) {
        if (node.nodeType === 3) {
          const text = node.nodeValue.replace(/\s+/g, ' ').trim();
          if (text) blocks.push({type: 'p', runs: [{t: text}]});
          continue;
        }
        if (node.nodeType !== 1) continue;
        const tag = node.tagName;
        if (tag === 'DIV' && node.querySelector('p,h1,h2,h3,h4,ul,ol,table,blockquote,pre')) { walk(node); continue; }
        if (tag === 'UL' || tag === 'OL') {
          const items = [];
          node.querySelectorAll(':scope > li').forEach(li => items.push({runs: runsFromDom(li), depth: 0}));
          blocks.push({type: tag === 'UL' ? 'ul' : 'ol', items});
          continue;
        }
        if (tag === 'TABLE') {
          const head = [], rows = [];
          node.querySelectorAll('tr').forEach((tr, idx) => {
            const cells = [...tr.querySelectorAll('th,td')].map(td => runsFromDom(td));
            if (idx === 0 && tr.querySelector('th')) head.push(...cells);
            else rows.push(cells);
          });
          blocks.push({type: 'table', head, rows});
          continue;
        }
        if (tag === 'BLOCKQUOTE') { blocks.push({type: 'quote', runs: runsFromDom(node)}); continue; }
        if (tag === 'PRE') { blocks.push({type: 'pre', text: node.textContent || ''}); continue; }
        if (tag === 'IMG') { blocks.push({type: 'img', src: node.getAttribute('src') || '', alt: node.getAttribute('alt') || ''}); continue; }
        if (tag === 'HR') { blocks.push({type: 'hr'}); continue; }
        if (/^H[1-6]$/.test(tag)) { blocks.push({type: 'h' + clamp(+tag[1], 1, 4), runs: runsFromDom(node)}); continue; }
        if (tag === 'P' || tag === 'DIV' || tag === 'FIGURE' || tag === 'FIGCAPTION') {
          if (node.querySelector('img') && !node.textContent.trim()) {
            node.querySelectorAll('img').forEach(img => blocks.push({type: 'img', src: img.getAttribute('src') || '', alt: img.getAttribute('alt') || ''}));
            continue;
          }
          const runs = runsFromDom(node);
          if (runs.some(r => r.t.trim())) pushParagraph(runs);
          continue;
        }
        walk(node);
      }
    };
    walk(doc.body);
    return blocks;
  }

  /* 块模型 → 可读 Markdown。富文本粘贴后不再往输入框灌原始 HTML（Word 的
     mso-* 样式汤能塞几千行），改成落一份人看得懂的 Markdown：既能继续改字，
     再解析回块模型也基本等价（parseInline 认粗体/斜体/链接/行内图，parseMarkdown
     认标题/引用/列表/表格/围栏代码）。 */
  function runsToMd(runs) {
    return (runs || []).map(r => {
      if (r.img) return '![' + String(r.t || '图片').replace(/[\[\]]/g, '') + '](' + (r.href || '') + ')';
      let t = String(r.t == null ? '' : r.t).replace(/\s*\n\s*/g, ' ');
      if (!t) return '';
      if (r.code) t = '`' + t + '`';
      const core = t.trim();
      if (core) {
        if (r.b) t = t.replace(core, '**' + core + '**');
        if (r.i) t = t.replace(core, '*' + core + '*');
        if (r.del) t = t.replace(core, '~~' + core + '~~');
      }
      if (r.href) t = '[' + t + '](' + r.href + ')';
      return t;
    }).join('');
  }

  function blocksToMarkdown(blocks) {
    const out = [];
    const cell = c => runsToMd(c).replace(/\|/g, '\\|').trim();
    for (const b of blocks || []) {
      if (!b || !b.type) continue;
      if (b.type === 'p') out.push(runsToMd(b.runs).trim());
      else if (/^h[1-4]$/.test(b.type)) out.push('#'.repeat(+b.type[1]) + ' ' + runsToMd(b.runs).trim());
      else if (b.type === 'quote') out.push('> ' + runsToMd(b.runs).trim());
      else if (b.type === 'pre') out.push('```\n' + (b.text || '').replace(/\n+$/, '') + '\n```');
      else if (b.type === 'img') out.push('![' + String(b.alt || '图片').replace(/[\[\]]/g, '') + '](' + (b.src || '') + ')');
      else if (b.type === 'hr') out.push('---');
      else if (b.type === 'ul' || b.type === 'ol') {
        out.push((b.items || []).map((it, i) =>
          (b.type === 'ol' ? (i + 1) + '. ' : '- ') + runsToMd(it.runs).trim()).join('\n'));
      } else if (b.type === 'table') {
        const head = (b.head && b.head.length) ? b.head : ((b.rows || [])[0] || []);
        if (!head.length) continue;
        const body = (b.head && b.head.length) ? (b.rows || []) : (b.rows || []).slice(1);
        // 表格必须整块单换行输出：parseMarkdown 认「表头下一行就是分隔行」，
        // 行间插空行会被当成普通段落，整张表就散了。
        const lines = ['| ' + head.map(cell).join(' | ') + ' |',
                       '| ' + head.map(() => '---').join(' | ') + ' |'];
        body.forEach(r => lines.push('| ' + r.map(cell).join(' | ') + ' |'));
        out.push(lines.join('\n'));
      }
    }
    return out.filter(s => s && s.trim()).join('\n\n') + '\n';
  }

  /* ───────────── 渲染：元素级内联 ───────────── */
  function themeStyle(theme, palette, adj) {
    const out = {};
    for (const [el, css] of Object.entries(theme.style)) {
      out[el] = adjustCss(recolorCss(css, theme.accent, palette.hue), el, adj);
    }
    /* 正文层差异化。12 套主题原来 p 只有 margin + line-height，公众号复制过来的
       文章往往没有 h2（标题是加粗段落），于是「换版式」在正文上几乎看不出区别。
       这里按 traits 补字号 / 字距 / 首行缩进 / 对齐：衬线走 2em 缩进像书页，无衬线
       不缩进像网页，紧凑主题左对齐、宽松主题加字距。 */
    const tr = theme.traits || {};
    const serif = !!tr.serif;
    const density = tr.density || 'normal';
    const fs = Math.round((serif ? 17 : 16) * (Number(adj && adj.fontSize) || 1) * 10) / 10;
    const ls = density === 'tight' ? '0' : (density === 'airy' ? '0.8px' : '0.4px');
    const extra = 'font-size:' + fs + 'px;letter-spacing:' + ls +
      ';text-indent:' + (serif ? '2em' : '0') + ';text-align:' + (density === 'tight' ? 'left' : 'justify');
    out.p = ((out.p || '').replace(/;+\s*$/, '') + ';' + extra).replace(/^;+/, '');

    /* 「整段加粗的短段落」在公众号里就是小标题，给它一套独立样式，让文章有层次。 */
    const acc = recolorCss(theme.accent, theme.accent, palette.hue) || theme.accent;
    out.sub = 'font-size:' + (Math.round(fs * 1.14 * 10) / 10) + 'px;font-weight:600;letter-spacing:0.6px' +
      ';text-indent:0;text-align:left;color:' + acc +
      ';margin:' + (density === 'airy' ? 30 : (density === 'tight' ? 16 : 22)) + 'px 0 10px';
    return out;
  }

  /* 判断一个段落是不是「事实上的小标题」：整段加粗、短、不带句末标点，
     或者以「一、」「1.」「第一，」「【】」这类编号开头。纯文本判断，不改语义。 */
  function isSubhead(block) {
    if (!block || block.type !== 'p') return false;
    const runs = (block.runs || []).filter(r => (r.t || '').trim());
    if (!runs.length) return false;
    const text = runs.map(r => r.t || '').join('').trim();
    if (!text || text.length > 32) return false;
    if (/[。！？；…]$/.test(text)) return false;
    if (/^(?:点击|点个|关注|转发|点赞|在看|长按|扫码|分享|收藏)/.test(text)) return false;   // CTA 不算小标题
    const numbered = /^(?:[一二三四五六七八九十]+[、.．]|\d+[、.．)）]|第[一二三四五六七八九十]+[、，,：:]|【[^】]{1,20}】)/.test(text);
    if (numbered) return true;
    const allBold = runs.every(r => r.b);
    return allBold && text.length <= 24;
  }

  function runsHtml(runs, s, defaults) {
    const d = defaults || {};
    let html = '';
    for (const r of runs || []) {
      if (r.img && r.href) { html += '<img src="' + esc(r.href) + '" alt="' + esc(r.t) + '" style="' + attr(s.img || d.img || 'max-width:100%;height:auto') + '"/>'; continue; }
      let text = esc(r.t);
      if (r.t === '\n') { html += '<br/>'; continue; }
      if (r.code) text = '<code style="' + attr(s.code || '') + '">' + text + '</code>';
      if (r.b) text = '<strong style="' + attr(s.strong || '') + '">' + text + '</strong>';
      if (r.i) text = '<em style="' + attr(s.em || '') + '">' + text + '</em>';
      if (r.del) text = '<del style="' + attr(s.del || '') + '">' + text + '</del>';
      if (r.u) text = '<u>' + text + '</u>';
      if (r.href) text = '<a href="' + esc(r.href) + '" style="' + attr(s.a || '') + '">' + text + '</a>';
      html += text;
    }
    return html;
  }

  function renderArticle(theme, palette, adj, blocks) {
    if (PRO_THEMES.length) return renderProArticle(theme, adj, blocks);
    const s = themeStyle(theme, palette, adj);
    const g = k => attr(s[k] || '');
    let rootCss = s.root || '';
    if (!/color:/.test(rootCss)) rootCss += ';color:#333333';
    if (!/background/.test(rootCss)) rootCss += ';background-color:#FFFFFF';
    let html = '<section style="' + attr(rootCss) + '">';
    let list = null;
    const closeList = () => { if (list) { html += '</' + list + '>'; list = null; } };

    for (const b of blocks) {
      if (b.type === 'ul' || b.type === 'ol') {
        if (list !== b.type) { closeList(); html += '<' + b.type + ' style="' + g(b.type) + '">'; list = b.type; }
        for (const item of b.items) {
          html += '<li style="' + g('li') + (item.depth ? ';margin-left:1.6em;list-style-type:circle' : '') + '">' +
            runsHtml(item.runs, s) + '</li>';
        }
        continue;
      }
      closeList();
      if (b.type === 'h1') html += '<h1 style="' + g('h1') + '">' + runsHtml(b.runs, s) + '</h1>';
      else if (b.type === 'h2') html += '<h2 style="' + g('h2') + '">' + runsHtml(b.runs, s) + '</h2>';
      else if (b.type === 'h3') html += '<h3 style="' + g('h3') + '">' + runsHtml(b.runs, s) + '</h3>';
      else if (b.type === 'h4') html += '<h4 style="' + g('h4') + '">' + runsHtml(b.runs, s) + '</h4>';
      else if (b.type === 'quote') html += '<blockquote style="' + g('blockquote') + '">' + runsHtml(b.runs, s) + '</blockquote>';
      else if (b.type === 'hr') html += '<hr style="' + g('hr') + '"/>';
      else if (b.type === 'pre') html += '<pre style="' + g('pre') + '"><code style="' + g('precode') + '">' + esc(b.text) + '</code></pre>';
      else if (b.type === 'img') {
        const kind = imgKind(b.src);
        if (kind.level === 'drop') {
          html += '<p style="' + g('p') + '"><span style="border:1px dashed #C88A2E;background:#FDF4E3;color:#8A5A14;padding:8px 12px;border-radius:6px;font-size:13px;display:inline-block">⚠ 图片无法复制保留：' + esc(kind.msg) + '。请先上传图床后使用 HTTPS 链接。</span></p>';
        } else {
          html += '<img src="' + esc(b.src) + '" alt="' + esc(b.alt || '') + '" style="' + g('img') + '"/>';
        }
      } else if (b.type === 'table') {
        html += '<table style="' + g('table') + '">';
        if (b.head && b.head.length) {
          html += '<thead><tr>' + b.head.map(cell => '<th style="' + g('th') + '">' + runsHtml(cell, s) + '</th>').join('') + '</tr></thead>';
        }
        if (b.rows && b.rows.length) {
          html += '<tbody>' + b.rows.map(row => '<tr>' + row.map(cell => '<td style="' + g('td') + '">' + runsHtml(cell, s) + '</td>').join('') + '</tr>').join('') + '</tbody>';
        }
        html += '</table>';
      } else {
        // 加粗短段落按小标题渲染：公众号正文没有 h2 时，全靠这一步把层次做出来。
        // 小标题里的 <strong> 要交出颜色（不然主题 strong 的 color 会盖掉小标题的强调色），
        // 但保留底纹 / 内边距这类装饰。
        const sub = isSubhead(b);
        const ss = sub ? Object.assign({}, s, {
          strong: ((s.strong || 'font-weight:600').replace(/color:\s*[^;]+;?/gi, '') + ';color:inherit').replace(/;;+/g, ';'),
        }) : s;
        html += '<p style="' + (sub ? g('sub') : g('p')) + '">' + runsHtml(b.runs, ss) + '</p>';
      }
    }
    closeList();
    html += '</section>';
    return wrapLeaf(html);
  }

  /* 6 套 PRO 主题的版式变体。依据 vendor/skills/gzh-layout-pro/1.0.0/references
     下各 theme-*.md 的组件规范：摸鱼绿卡片密集、红白编辑风编号章节加签名区、
     石墨超大水印编号、禅意衬线居中大留白、票据虚线硬边、橄榄内刊分节。
     此前渲染器只有一套模板，把 colors 填进去就完事，去掉颜色后 6 套结构完全
     一致，用户点模板只看到换色。这里让「结构、装饰、字体、节奏」都随主题变。
     para = [字号, 行距, 段距, 字距, 对齐]；未调滑块时行距取主题值。 */
  const LAYOUT = {
    'moyu-green': {font: 'sans', para: [14, 1.9, 16, '0.5px', 'justify'], rootPad: '20px 20px', rootLine: 1.75,
      lead: 'bar', h1: 'bar', h2: 'part', quote: 'dashed', li: 'step', hr: 'dots', foot: 'none'},
    'red-white': {font: 'sans', para: [15, 1.8, 20, '0.5px', 'justify'], rootPad: '20px 10px', rootLine: 1.75,
      lead: 'quoteMark', h1: 'quoteMark', h2: 'pill', quote: 'pink', li: 'numeric', hr: 'dots', foot: 'sign'},
    'graphite-minimal': {font: 'sans', para: [15, 1.8, 22, '0.3px', 'justify'], rootPad: '20px 10px', rootLine: 1.8,
      lead: 'lines', h1: 'lines', h2: 'watermark', quote: 'lines', li: 'line', hr: 'thin', foot: 'sign'},
    'zen-whitespace': {font: 'serif', para: [15, 1.95, 28, '0.8px', 'justify'], rootPad: '28px 16px', rootLine: 1.9,
      lead: 'center', h1: 'center', h2: 'kicker', quote: 'center', li: 'line', hr: 'thin', foot: 'end'},
    'moyu-ticket': {font: 'sans', para: [14, 1.9, 16, '0.5px', 'justify'], rootPad: '20px 20px', rootLine: 1.75,
      lead: 'ticket', h1: 'ticket', h2: 'strip', quote: 'card', li: 'ticket', hr: 'dashed', foot: 'cta'},
    'olive-journal': {font: 'sans', para: [14, 1.9, 24, '0.2px', 'justify'], rootPad: '20px 16px', rootLine: 1.75,
      lead: 'masthead', h1: 'masthead', h2: 'part', quote: 'note', li: 'bullet', hr: 'dots', foot: 'sign'},
  };
  const layoutOf = id => LAYOUT[id] || LAYOUT['moyu-green'];

  function renderProArticle(theme, adj, blocks) {
    const t = PRO_THEMES.find(x => x.id === theme.id) || PRO_THEMES[0], c = t.colors;
    const density = settings.design && settings.design.density;
    const heading = settings.design && settings.design.heading;
    const quoteMode = settings.design && settings.design.quote;
    const emphasis = settings.design && settings.design.emphasis;

    /* 纯文本粘贴没有 h1/h2/引用，而 6 套 PRO 主题的识别度全挂在那些块上。
       结果是白底灰字、主题色出现 0 处，用户会以为「排版没生效」。这里给无结构
       的文章补两个锚点：首段做引言卡，正文里明显的短语取主题色。只加内联样式，
       一个字都不改，不用 class / 伪元素 / 外部 CSS，微信编辑器照样吃得下。 */
    const hasStructure = blocks.some(b => /^h[1-4]$/.test(b.type) || b.type === 'quote' || b.type === 'hr' || b.type === 'pre' || b.type === 'table');
    /* 只要没有结构块就给首段加导语装饰，单段落长文也要有主题落点。
       仍用 <p> 承载，不换成 <section>，富文本和单段落的既有断言才不会被打破。 */
    const leadIdx = !hasStructure ? blocks.findIndex(b => b.type === 'p') : -1;
    const HL_RE = /(“[^”]{2,24}”|"[^"]{2,24}"|《[^》]{1,20}》|(?:[一二三四五六七八九十百千万两几]{1,5}|\d+(?:\.\d+)?)(?:多)?(?:年|月|日|岁|元|万|亿|%|％|个|条|种|次|倍|天|小时|分钟|字|人|张|成))/;
    let hlLeft = 6;
    const highlightRuns = runs => {
      if (hlLeft <= 0 || !runs) return runs;
      const out = [];
      let used = false;
      for (const r of runs) {
        if (used || r.b || r.code || r.href || r.img || !r.t) { out.push(r); continue; }
        const m = String(r.t).match(HL_RE);
        if (!m) { out.push(r); continue; }
        const i = m.index, hit = m[0];
        if (i > 0) out.push(Object.assign({}, r, {t: r.t.slice(0, i)}));
        out.push({t: hit, hl: 1});
        if (i + hit.length < r.t.length) out.push(Object.assign({}, r, {t: r.t.slice(i + hit.length)}));
        used = true; hlLeft--;
      }
      return out;
    };
    const span = (text, style) => '<span leaf=""' + (style ? ' style="' + attr(style) + '"' : '') + '>' + text + '</span>';
    const inline = runs => (runs || []).map(r => {
      if (r.img && r.href) return '<img src="' + esc(r.href) + '" alt="' + esc(r.t) + '" style="max-width:100%;height:auto;display:block;margin:12px auto"/>';
      let out = span(esc(r.t));
      if (r.hl) out = '<span style="color:' + c.accent + ';font-weight:600">' + out + '</span>';
      if (r.code) out = '<code style="font-family:monospace;background:' + c.soft + ';padding:2px 4px">' + out + '</code>';
      if (r.b) out = '<strong style="color:' + c.accent + ';font-weight:700">' + out + '</strong>';
      if (r.i) out = '<em>' + out + '</em>';
      if (r.del) out = '<del>' + out + '</del>';
      if (r.u || (emphasis === 'underline' && r.b)) out = '<span style="border-bottom:2px solid ' + c.underline + ';font-weight:600">' + out + '</span>';
      if (r.href && /^https?:\/\//i.test(r.href)) out = '<a href="' + esc(r.href) + '" style="color:' + c.accent + '">' + out + '</a>';
      return out;
    }).join('');
    const L = layoutOf(t.id);
    const size = n => Math.round(n * adj.fontSize * 10) / 10;
    const serifFont = "'Noto Serif SC',Georgia,'Times New Roman',serif";
    const fontStack = L.font === 'serif' ? serifFont : "-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',Arial,sans-serif";
    const densityGap = density === 'airy' ? 1.35 : density === 'compact' ? 0.75 : 1;
    const pLine = adj.lineHeight || L.para[1];         // 用户没拖行距滑块才用主题自己的节奏
    const pGap = Math.round(L.para[2] * adj.paraSpacing * densityGap);
    const para = 'font-size:' + size(L.para[0]) + 'px;line-height:' + pLine + ';margin:0 0 ' + pGap +
      'px;letter-spacing:' + L.para[3] + ';text-align:' + L.para[4] + ';color:' + c.ink;
    let html = '<section style="max-width:677px;margin:0 auto;padding:' + L.rootPad + ';background:' + c.paper +
      ';font-family:' + fontStack + ';color:' + c.ink + ';line-height:' + L.rootLine + ';letter-spacing:' + L.para[3] + '">';
    let chapter = 0, list = '', liIndex = 0;
    const closeList = () => { if (list) { html += '</' + list + '>'; list = ''; liIndex = 0; } };

    /* 每个位置按主题变体出不同结构。中文一律走 span() 包 leaf，不用 class / id /
       position / 伪元素，合规门禁和微信编辑器才都放行。 */
    const h1Html = inner => {
      const base = 'font-size:' + size(27) + 'px;line-height:1.4;color:' + c.title + ';margin:0 0 24px;font-weight:700';
      if (L.h1 === 'quoteMark') return '<h1 style="' + base + '"><span style="display:block;font-size:40px;line-height:0.6;color:' + c.accent + ';font-weight:900">' + span('“') + '</span>' + inner + '</h1>';
      if (L.h1 === 'lines') return '<h1 style="' + base + ';text-align:center;padding:22px 0;border-top:1px solid ' + c.line + ';border-bottom:1px solid ' + c.line + '">' + inner + '</h1>';
      if (L.h1 === 'center') return '<h1 style="' + base + ';text-align:center;font-family:' + serifFont + ';letter-spacing:2px">' + inner + '</h1>';
      if (L.h1 === 'ticket') return '<h1 style="' + base + ';text-align:center;padding:18px;border:2px dashed ' + c.accent + ';border-radius:4px">' + inner + '</h1>';
      if (L.h1 === 'masthead') return '<h1 style="' + base + ';padding:14px 16px;background:' + c.title + ';color:#ffffff;border-radius:4px">' + inner + '</h1>';
      return '<h1 style="' + base + ';padding-left:12px;border-left:5px solid ' + c.accent + '">' + inner + '</h1>';
    };
    const h2Html = (inner, n, isSub) => {
      const base = 'font-size:' + size(isSub ? 18 : 21) + 'px;line-height:1.5;color:' + c.title + ';font-weight:700';
      const num = String(n).padStart(2, '0');
      if (isSub || heading === 'minimal') return '<h2 style="' + base + ';margin:30px 0 14px;border-bottom:1px solid ' + c.line + ';padding-bottom:8px">' + inner + '</h2>';
      if (L.h2 === 'pill') return '<h2 style="' + base + ';margin:40px 0 20px;padding-bottom:12px;border-bottom:3px solid ' + c.accent + '"><span style="display:inline-block;background:' + c.accent + ';color:#ffffff;font-size:15px;font-weight:900;padding:3px 12px;border-radius:5px;margin-right:10px">' + span(num) + '</span>' + inner + '</h2>';
      if (L.h2 === 'watermark') return '<h2 style="' + base + ';margin:44px 0 24px;padding-bottom:16px;border-bottom:1px solid ' + c.line + '"><span style="display:block;font-size:46px;line-height:1;font-weight:900;color:' + c.line + '">' + span(num) + '</span>' + inner + '</h2>';
      if (L.h2 === 'kicker') return '<h2 style="' + base + ';margin:56px 0 26px;text-align:center;font-family:' + serifFont + '"><span style="display:block;font-size:10px;letter-spacing:4px;color:' + c.accent + ';font-weight:600">' + span(num + ' · CHAPTER') + '</span>' + inner + '</h2>';
      if (L.h2 === 'strip') return '<h2 style="' + base + ';margin:36px 0 20px;padding-bottom:10px;border-bottom:2px solid ' + c.title + '"><span style="display:inline-block;background:' + c.accent + ';color:#ffffff;font-size:12px;font-weight:800;padding:4px 10px;margin-right:10px;letter-spacing:2px">' + span(num) + '</span>' + inner + '</h2>';
      return '<h2 style="' + base + ';margin:36px 0 20px;padding-left:12px;border-left:1px solid ' + c.line + '"><span style="display:inline-block;font-size:24px;font-weight:900;color:' + c.accent + ';margin-right:10px">' + span(num) + '</span>' + inner + '</h2>';
    };
    const quoteHtml = inner => {
      let style;
      if (quoteMode === 'plain') style = 'margin:0 0 20px;padding:4px 0;color:' + c.ink;
      else if (quoteMode === 'line') style = 'margin:0 0 20px;padding:8px 0;border-left:1px solid ' + c.line + ';color:' + c.ink;
      else if (quoteMode === 'card') style = 'margin:0 0 20px;padding:14px 16px;background:' + c.soft + ';border-left:3px solid ' + c.accent + ';color:' + c.ink;
      else if (L.quote === 'dashed') style = 'margin:0 0 24px;padding:12px 16px;background:' + c.soft + ';border:1px dashed ' + c.line + ';border-radius:8px;color:' + c.ink;
      else if (L.quote === 'pink') style = 'margin:0 0 24px;padding:16px 20px;background:' + c.soft + ';border-left:4px solid ' + c.accent + ';border-radius:0 8px 8px 0;color:' + c.ink;
      else if (L.quote === 'lines') style = 'margin:0 0 28px;padding:24px 0;border-top:1px solid ' + c.line + ';border-bottom:1px solid ' + c.line + ';text-align:center;font-weight:700;color:' + c.title;
      else if (L.quote === 'center') style = 'margin:0 0 32px;padding:28px 12px;border-top:1px solid ' + c.line + ';border-bottom:1px solid ' + c.line + ';text-align:center;font-family:' + serifFont + ';font-size:' + size(18) + 'px;line-height:1.9;color:' + c.title;
      else if (L.quote === 'card') style = 'margin:0 0 24px;padding:14px 16px;background:' + c.soft + ';border:1px solid ' + c.accent + ';border-left:4px solid ' + c.accent + ';color:' + c.ink;
      else if (L.quote === 'note') style = 'margin:0 0 24px;padding:14px 16px;background:' + c.soft + ';border-top:2px solid ' + c.title + ';color:' + c.ink;
      else style = 'margin:0 0 20px;padding:14px 16px;border-left:3px solid ' + c.accent + ';color:' + c.ink;
      return '<blockquote style="' + style + '">' + inner + '</blockquote>';
    };
    const paraHtml = (inner, isLead) => {
      let extra = '';
      if (isLead) {
        if (L.lead === 'quoteMark') extra = ';padding:18px 20px;background:' + c.soft + ';border-radius:10px';
        else if (L.lead === 'lines') extra = ';padding:20px 0;border-top:1px solid ' + c.line + ';border-bottom:1px solid ' + c.line + ';text-align:center';
        else if (L.lead === 'center') extra = ';padding:28px 0;border-top:1px solid ' + c.line + ';border-bottom:1px solid ' + c.line + ';text-align:center;font-family:' + serifFont;
        else if (L.lead === 'ticket') extra = ';padding:16px;border:2px dashed ' + c.accent + ';border-radius:4px';
        else if (L.lead === 'masthead') extra = ';padding:14px 16px;background:' + c.soft + ';border-top:3px solid ' + c.title;
        else extra = ';background:' + c.soft + ';border-left:3px solid ' + c.accent + ';padding:14px 16px';
      }
      return '<p style="' + para + extra + '">' + inner + '</p>';
    };
    const liHtml = inner => {
      const i = liIndex++;
      if (L.li === 'step') return '<li style="margin:0 0 10px;list-style:none"><span style="display:inline-block;background:' + c.soft + ';color:' + c.accent + ';font-size:11px;font-weight:800;padding:1px 7px;border-radius:3px;margin-right:8px">' + span('STEP ' + (i + 1)) + '</span>' + inner + '</li>';
      if (L.li === 'numeric') return '<li style="margin:0 0 10px;list-style:none"><span style="display:inline-block;background:' + c.accent + ';color:#ffffff;font-size:11px;font-weight:800;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;margin-right:8px">' + span(String(i + 1)) + '</span>' + inner + '</li>';
      if (L.li === 'line') return '<li style="margin:0;padding:8px 0;border-bottom:1px solid ' + c.line + ';list-style:none">' + inner + '</li>';
      if (L.li === 'ticket') return '<li style="margin:0 0 10px;list-style:none;border:1px solid ' + c.line + ';padding:8px 12px">' + inner + '</li>';
      if (L.li === 'bullet') return '<li style="margin:0 0 8px;padding-left:18px;list-style:none"><span style="color:' + c.accent + ';margin-right:8px">' + span('▪') + '</span>' + inner + '</li>';
      return '<li style="margin:0 0 8px">' + inner + '</li>';
    };
    const hrHtml = () => {
      if (L.hr === 'thin') return '<p style="border-top:1px solid ' + c.line + ';margin:40px 0"><span leaf=""><br></span></p>';
      if (L.hr === 'dashed') return '<p style="border-top:2px dashed ' + c.line + ';margin:28px 0"><span leaf=""><br></span></p>';
      if (L.hr === 'dots') return '<p style="margin:28px 0;text-align:center;color:' + c.accent + ';letter-spacing:8px">' + span('● ● ●') + '</p>';
      return '<p style="border-top:1px solid ' + c.line + ';margin:24px 0"><span leaf=""><br></span></p>';
    };
    const footerHtml = () => {
      if (L.foot === 'sign') return '<section style="margin:36px 0 0;text-align:right;font-size:12px;color:' + c.line + ';letter-spacing:2px">' + span('· END ·') + '</section>';
      if (L.foot === 'end') return '<section style="margin:48px 0 0;text-align:center;border-top:1px solid ' + c.line + ';padding-top:20px;font-family:' + serifFont + ';letter-spacing:6px;color:' + c.accent + '">' + span('END') + '</section>';
      if (L.foot === 'cta') return '<section style="margin:32px 0 0;padding:12px 16px;border:2px dashed ' + c.accent + ';text-align:center;font-weight:700;color:' + c.title + '">' + span('◆ 完 ◆') + '</section>';
      return '';
    };
    for (const b of blocks) {
      if (b.type === 'ul' || b.type === 'ol') {
        if (list !== b.type) { closeList(); list = b.type; html += '<' + list + ' style="padding-left:0;margin:0 0 20px">'; }
        for (const item of b.items) html += liHtml(inline(item.runs));
      } else {
        closeList();
        if (b.type === 'h1') html += h1Html(inline(b.runs));
        else if (/^h[234]$/.test(b.type)) {
          if (b.type === 'h2') chapter++;
          html += h2Html(inline(b.runs), chapter, b.type !== 'h2');
        } else if (b.type === 'quote') html += quoteHtml(inline(b.runs));
        else if (b.type === 'hr') html += hrHtml();
        else if (b.type === 'pre') html += '<section style="background:' + c.code + ';color:#fff;padding:12px 14px;margin:18px 0;overflow-x:auto">' + b.text.split('\n').map(line => '<p style="margin:0;line-height:1.6">' + span(esc(line || ' '), 'font-family:monospace;color:#fff') + '</p>').join('') + '</section>';
        else if (b.type === 'img') {
          const kind = imgKind(b.src);
          html += kind.level === 'drop' ? '<p style="' + para + '">' + span('图片需使用可公开访问的 HTTPS 地址：' + esc(b.alt || kind.msg)) + '</p>' : '<p style="margin:14px 0"><img src="' + esc(b.src) + '" alt="' + esc(b.alt || '') + '" style="max-width:100%;height:auto;display:block;margin:0 auto"/></p>';
        } else if (b.type === 'table') {
          html += '<table style="width:100%;border-collapse:collapse;margin:18px 0">';
          if (b.head && b.head.length) html += '<thead><tr>' + b.head.map(x => '<th style="border:1px solid ' + c.line + ';padding:8px;background:' + c.soft + ';text-align:left">' + inline(x) + '</th>').join('') + '</tr></thead>';
          html += '<tbody>' + (b.rows || []).map(row => '<tr>' + row.map(x => '<td style="border:1px solid ' + c.line + ';padding:8px">' + inline(x) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
        } else html += paraHtml(inline(highlightRuns(b.runs)), leadIdx >= 0 && b === blocks[leadIdx]);
      }
    }
    closeList();
    return html + footerHtml() + '</section>';
  }

  function imgKind(src) {
    const s = String(src || '').trim();
    if (!s) return {level: 'drop', msg: '图片地址为空'};
    if (/^data:image\//i.test(s)) return {level: 'warn', msg: 'Base64 图片，公众号后台可能过滤'};
    if (/^(blob:|file:)/i.test(s) || !/^https?:\/\//i.test(s)) return {level: 'drop', msg: '本地或相对路径图片无法带进公众号'};
    if (/^http:\/\//i.test(s)) return {level: 'warn', msg: 'HTTP 图片可能被判定不安全，建议 HTTPS'};
    return {level: 'ok'};
  }

  /* ───────────── leaf 包裹（粘贴不崩的核心保障） ─────────────
     所有含中文的文本节点，外套 <span leaf="">。微信编辑器保存/重开会重写它
     不认识的节点结构，孤立中文文本节点上的样式会被蒸发。包一层 leaf 后它把
     该节点当成稳定叶子保留。校验器豁免 <code> 内部。 */
  function wrapLeaf(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return html;
    const hasCJK = s => /[一-鿿㐀-䶿]/.test(s);
    const walk = node => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const txt = child.nodeValue;
          if (!hasCJK(txt)) continue;
          let p = child.parentElement, underLeaf = false;
          while (p) { if (p.hasAttribute && p.hasAttribute('leaf')) { underLeaf = true; break; } p = p.parentElement; }
          if (underLeaf) continue;
          const span = doc.createElement('span');
          span.setAttribute('leaf', '');
          span.textContent = txt;
          child.parentNode.replaceChild(span, child);
        } else if (child.nodeType === 1) {
          const tag = child.tagName.toLowerCase();
          if (tag === 'code' || tag === 'script' || tag === 'style') continue;
          walk(child);
        }
      }
    };
    walk(root);
    return root.outerHTML;
  }

  /* 颜色解析（hex / rgb），供深色预览用。 */
  function parseColor(v) {
    v = String(v || '').trim();
    if (v.startsWith('#')) {
      let h = v.slice(1).replace(/\s/g, '');
      if (h.length === 3) h = h.split('').map(c => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const m = v.match(/rgba?\(([^)]*)\)/);
    if (m) {
      const p = m[1].split(',').map(x => parseFloat(x));
      if (p.length < 3) return null;
      return [p[0], p[1], p[2]];
    }
    return null;
  }

  /* 深色预览：依微信深色模式行为做近似反色 —— 浅底→深底、深字→浅字，
     中间调与强调色保留，让用户在深色下也能预判排版气质。仅预览，不影响复制物。 */
  function darkenHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return html;
    const remap = val => {
      const rgb = parseColor(val);
      if (!rgb) return val;
      const [r, g, b] = rgb;
      const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (L > 0.80) return '#1A1A1A';
      if (L < 0.16) return '#A3A3A3';
      return val;
    };
    root.querySelectorAll('[style]').forEach(el => {
      const st = el.getAttribute('style') || '';
      const ns = st.replace(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g, m => remap(m));
      el.setAttribute('style', ns);
    });
    return root.outerHTML;
  }

  /* ───────────── 双门禁自检 ─────────────
     合规（确定性）：leaf 包裹覆盖率、禁用属性、半角标点、图片域名。
     布局（启发式）：视觉锚点预算、正文手动换行、图片缺图注。 */
  function complianceGate(html) {
    const errors = [], warns = [];
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.body.firstElementChild;
    let missing = 0, total = 0;
    if (root) {
      const walk = n => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) {
            if (/[一-鿿㐀-䶿]/.test(c.nodeValue)) {
              total++;
              let p = c.parentElement, ok = false;
              while (p) { if (p.hasAttribute && p.hasAttribute('leaf')) { ok = true; break; } p = p.parentElement; }
              if (!ok) missing++;
            }
          } else if (c.nodeType === 1) {
            const tag = c.tagName.toLowerCase();
            if (tag === 'code' || tag === 'script' || tag === 'style') continue;
            walk(c);
          }
        }
      };
      walk(root);
    }
    if (missing > 0) errors.push('有 ' + missing + ' 处中文文本未做 leaf 包裹，粘贴进公众号保存后样式可能蒸发');
    const styles = [];
    let m; const re = /style="([^"]*)"/g;
    while ((m = re.exec(html))) styles.push(m[1]);
    const forbidden = [
      ['position\\s*:', 'position 会被微信删除'],
      ['filter\\s*:', 'filter 会被删除'],
      ['var\\s*\\(', 'CSS 变量整条被删，必须编译期展开'],
      ['!important', '!important 会干扰深色模式改写'],
      ['calc\\s*\\([^)]*\\*', 'calc 里的乘号会让整条声明被删'],
      ['url\\s*\\(', 'url() 仅认 4 个微信域名，外链图必裂'],
    ];
    for (const [pat, msg] of forbidden) {
      if (styles.some(s => new RegExp(pat, 'i').test(s))) errors.push('检出 ' + msg);
    }
    const text = html.replace(/<[^>]+>/g, '');
    const hw = text.match(/[一-鿿㐀-䶿][^，。；！？、\n]{0,8}[,;!?]/g);
    if (hw && hw.length) warns.push('发现 ' + hw.length + ' 处中文混半角标点（,;!?），建议统一全角');
    const imgs = html.match(/<img[^>]+src="([^"]+)"/g) || [];
    for (const im of imgs) {
      const src = (im.match(/src="([^"]+)"/) || [])[1] || '';
      if (!/^https:\/\/mmbiz\.qpic\.cn/i.test(src)) warns.push('图片非微信图床域名（' + src.slice(0, 36) + (src.length > 36 ? '…' : '') + '），粘贴后可能裂图');
    }
    return { errors, warns, leafMissing: missing, leafTotal: total };
  }

  function layoutGate(blocks, html) {
    const notes = [];
    let level = 'ok';
    const hr = (html.match(/<hr/gi) || []).length;
    const bq = (html.match(/<blockquote/gi) || []).length;
    const styled = (html.match(/border-left:[^;"]*solid|background-color:[^;"]*(?:f|e|d)/gi) || []).length;
    const anchors = hr + bq + Math.min(styled, 8);
    if (anchors > 5) { level = 'warn'; notes.push('可见视觉锚点约 ' + anchors + ' 个（分隔线 + 引语块 + 色块），超过 5 个预算，手机端显乱，建议收敛'); }
    const brInP = (html.match(/<p[^>]*>[\s\S]*?<br/gi) || []).length;
    if (brInP > 0) { notes.push(brInP + ' 段正文含手动换行，手机端断行不可控，建议改自然段落'); if (level === 'ok') level = 'warn'; }
    const imgs = (html.match(/<img/gi) || []).length;
    if (imgs > 0 && !/图注|来源|via|credit|©|拍摄|供图/i.test(html)) notes.push('有 ' + imgs + ' 张图但未见图注，建议补一句来源或说明');

    /* 无小标题时，PRO 主题靠首段引言卡与重点着色体现版式（见 renderProArticle）。
       这里只留一条建设性建议，不再当风险标红，避免「通过」状态却挂一堆警告。 */
    const headings = blocks.filter(b => /^h[1-4]$/.test(b.type) || isSubhead(b)).length;
    const paras = blocks.filter(b => b.type === 'p').length;
    if (!headings && paras >= 4) {
      notes.push('全文没有小标题，已用首段引言卡和重点着色体现当前版式；把「一、」「01」这类短句单独成段并加粗，或用 # 标成标题，章节编号和标题装饰会更明显');
    }
    return { level, notes };
  }

  /* ───────────── 兼容性检查（复制前） ───────────── */
  function checkCompat(blocks) {
    const issues = [];
    if (!blocks.length) issues.push({level: 'high', msg: '内容为空，先粘贴或导入文章'});
    let imgCount = 0, maxCols = 0;
    for (const b of blocks) {
      if (b.type === 'img') { imgCount += 1; const k = imgKind(b.src); if (k.level !== 'ok') issues.push({level: k.level, msg: '图片：' + k.msg}); }
      if (b.type === 'ul' || b.type === 'ol') {
        for (const item of b.items) for (const r of item.runs) {
          if (r.img) { imgCount += 1; const k = imgKind(r.href); if (k.level !== 'ok') issues.push({level: k.level, msg: '图片：' + k.msg}); }
        }
      }
      if (b.type === 'table') { maxCols = Math.max(maxCols, (b.head && b.head.length) || 0, ...(b.rows || []).map(r => r.length)); }
      const runs = b.runs || [];
      for (const r of runs) if (r.img) { imgCount += 1; const k = imgKind(r.href); if (k.level !== 'ok') issues.push({level: k.level, msg: '图片：' + k.msg}); }
    }
    if (maxCols > 4) issues.push({level: 'warn', msg: '表格 ' + maxCols + ' 列偏宽，手机端可能横向溢出，建议减列或改列表'});
    if (imgCount > 10) issues.push({level: 'warn', msg: '图片超过 10 张，公众号编辑器粘贴大图时可能卡顿'});
    return issues;
  }

  /* ───────────── 状态与持久化 ───────────── */
  const LS_SETTINGS = 'universe.mp-format.settings';
  const LS_PRESETS = 'universe.mp-format.presets';
  const LS_DRAFT = 'universe.mp-format.draft';
  const DRAFT_MAX_SKILL_HTML = 500 * 1024; // Skill 结果超 500KB 只存原文，避免撑爆 localStorage
  const DEFAULTS = {themeId: (PRO_THEMES[0] || THEMES[0]).id, palette: 'origin', fontSize: 1, lineHeight: 0, paraSpacing: 1, customColor: ''};
  let settings = Object.assign({}, DEFAULTS);
  let presets = [];
  try { Object.assign(settings, JSON.parse(localStorage.getItem(LS_SETTINGS) || '{}')); } catch (e) { /* 忽略脏数据 */ }
  if (PRO_THEMES.length && !PRO_THEMES.some(t => t.id === settings.themeId)) settings.themeId = PRO_THEMES[0].id;
  try { presets = JSON.parse(localStorage.getItem(LS_PRESETS) || '[]'); } catch (e) { presets = []; }
  const saveSettings = () => { try { localStorage.setItem(LS_SETTINGS, JSON.stringify(settings)); } catch (e) { /* 隐私模式等 */ } };
  const savePresets = () => { try { localStorage.setItem(LS_PRESETS, JSON.stringify(presets.slice(0, 12))); } catch (e) { /* 同上 */ } };

  let blocks = [];
  /* Skill 分块生成的完整排版 HTML。本地 renderArticle 始终先出结果，
     Skill 成功才顶上；任务失败/取消时保持空，预览绝不空白。 */
  let skillHtml = '';
  let appliedStyleBrief = '';
  let lastSource = 'md';
  let darkMode = false;
  /* 三步动线状态：1 粘贴文章 → 2 挑个样式 → 3 复制走。 */
  let pickedTheme = false;
  let copiedOnce = false;
  const mobile = matchMedia('(max-width: 760px)');
  let mobilePane = 'edit';
  let mobileRequest = null;
  let frameSizeObserver;

  /* ───────────── 草稿持久化（刷新/后台回收后恢复） ─────────────
     正文和动线状态原本只在内存里，手机切后台被系统回收、F5、浏览器恢复
     标签都会整页重载，用户切回来就是一张空纸。按账号存 localStorage，
     进入时自动恢复； Skill 结果过大时只存原文，宁可重排也不撑爆存储。 */
  let draftOwner = null;      // 当前已加载草稿的账号，避免同账号重复 account-changed 覆盖正在输入的内容
  let draftTimer = null;
  const draftKey = () => `${LS_DRAFT}:${draftOwner || 'guest'}`;
  function saveDraft() {
    if (!draftOwner) return;
    // 空内容直接删草稿，别留一条空记录占空间
    if (!blocks.length) { try { localStorage.removeItem(draftKey()); } catch (e) {} return; }
    const payload = {
      v: 1, markdown: blocksToMarkdown(blocks), lastSource,
      pickedTheme, copiedOnce,
      // Skill 结果太大就不存，恢复后走本地版式，用户可重新点排版
      skillHtml: skillHtml && skillHtml.length <= DRAFT_MAX_SKILL_HTML ? skillHtml : '',
      savedAt: Date.now(),
    };
    try { localStorage.setItem(draftKey(), JSON.stringify(payload)); } catch (e) { /* 超限/隐私模式静默 */ }
  }
  function queueSaveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 600);
  }
  function loadDraftForOwner() {
    const owner = (typeof currentAccount !== 'undefined' && currentAccount?.id) || 'guest';
    if (owner === draftOwner) return; // 同账号重复触发：保留用户正在输入的内容
    draftOwner = owner;
    clearTimeout(draftTimer);
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(draftKey()) || 'null'); } catch (e) { raw = null; }
    if (!raw || raw.v !== 1 || typeof raw.markdown !== 'string' || !raw.markdown) {
      // 换账号后该账号没有草稿：清掉上一账号残留的正文，回到空态。
      // 必须清，否则会看到别人的内容（同设备多账号尤其危险）。
      clearTimeout(inputTimer);
      inputTimer = null;
      cancelAiStructure();
      resetSkill();
      const input = $('input');
      if (input) input.value = '';
      blocks = [];
      pickedTheme = false;
      copiedOnce = false;
      afterContentChange();
      return;
    }
    const input = $('input');
    if (input) input.value = raw.markdown;
    clearTimeout(inputTimer);
    inputTimer = null;
    cancelAiStructure();
    skillSeq++;                    // 作废任何在途 Skill 轮询
    if (skillAbort) { skillAbort.abort(); skillAbort = null; }
    skillBusy = false;
    blocks = parseMarkdown(raw.markdown);
    lastSource = raw.lastSource === 'rich' ? 'rich' : 'md';
    skillHtml = typeof raw.skillHtml === 'string' ? raw.skillHtml : '';
    appliedStyleBrief = '';
    mobileRequest = null;
    pickedTheme = Boolean(raw.pickedTheme);
    copiedOnce = Boolean(raw.copiedOnce);
    progressDone(0);
    if ($('progress')) $('progress').hidden = true;
    afterContentChange();
  }

  const theme = () => (PRO_THEMES.length ? PRO_THEMES : THEMES).find(t => t.id === settings.themeId) || (PRO_THEMES[0] || THEMES[0]);
  const palette = () => {
    const p = PALETTES.find(x => x.id === settings.palette) || PALETTES[0];
    if (p.hue !== null || !settings.customColor) return p;
    const rgb = hexToRgb(settings.customColor);
    const [h, s, l] = rgbToHsl(...rgb);
    if (s < 8) return {id: 'custom', name: '自定义', hue: null, swatch: settings.customColor};
    return {id: 'custom', name: '自定义', hue: h, swatch: settings.customColor};
  };
  const adjustments = () => ({fontSize: settings.fontSize, lineHeight: settings.lineHeight, paraSpacing: settings.paraSpacing});
  const lineHeightOf = () => settings.lineHeight || (parseFloat((theme().traits && theme().traits.lineHeight) || 1.8) || 1.8);

  /* ───────────── 渲染 UI ───────────── */
  function renderPreview() {
    const t = theme(), p = palette();
    let html = skillHtml || renderArticle(t, p, adjustments(), blocks);
    if (darkMode) html = darkenHtml(html);
    const bg = darkMode ? '#111111' : '#fff';
    const doc = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;padding:16px;background:' + bg + ';word-break:break-word}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}pre{white-space:pre-wrap}</style>' +
      '</head><body>' + html + '</body></html>';
    const f = $('frame');
    if (f) {
      /* UI 稿 v5.3：纸面跟页面自然往下滚，不让 iframe 出现内部小滚动条。
         srcdoc 同源，可读 scrollHeight；只改展示高度，不改 HTML 产物。 */
      frameSizeObserver?.disconnect();
      f.onload = () => {
        try {
          const body = f.contentDocument?.body;
          if (!body) return;
          const resize = () => {
            const height = Math.ceil(Math.max(body.getBoundingClientRect().height, body.scrollHeight));
            if (height > 0) f.style.height = Math.max(height + 2, mobile.matches ? 0 : 520) + 'px';
          };
          resize();
          if (typeof ResizeObserver !== 'undefined') {
            frameSizeObserver?.disconnect();
            frameSizeObserver = new ResizeObserver(resize);
            frameSizeObserver.observe(body);
          }
        } catch (e) { /* 跨域兜底：保留 CSS min-height */ }
      };
      f.srcdoc = doc;
    }
    /* 对照副纸复用同一份微信安全 HTML，不另起渲染通道 */
    const cmp = root.querySelector('[data-mpf-compare-frame]');
    if (cmp) cmp.srcdoc = doc;
    return html;
  }

  function renderChecks() {
    const html = skillHtml || renderArticle(theme(), palette(), adjustments(), blocks);
    const compat = checkCompat(blocks);
    const comp = complianceGate(html);
    const layout = layoutGate(blocks, html);
    const box = $('checks');
    if (!box) return [];
    const items = [];
    comp.errors.forEach(m => items.push({level: 'high', msg: m}));
    compat.forEach(i => items.push({level: i.level === 'high' ? 'high' : 'warn', msg: i.msg}));
    comp.warns.forEach(m => items.push({level: 'warn', msg: m}));
    layout.notes.forEach(m => items.push({level: 'warn', msg: m}));
    let status, color;
    if (comp.errors.length) { status = '有风险'; color = 'high'; }
    else if (items.some(i => i.level === 'warn')) { status = '需注意'; color = 'warn'; }
    else { status = '通过'; color = 'ok'; }
    const head = '<div class="mpf-gate-head ' + color + '"><span class="dot"></span><b>双门禁自检 · ' + status + '</b>' +
      '<small>leaf ' + (comp.leafTotal - comp.leafMissing) + '/' + comp.leafTotal +
      ' · 合规 ' + (comp.errors.length ? '✕' + comp.errors.length : '✓') +
      ' · 布局 ' + (layout.level === 'ok' ? '✓' : '⚠') + '</small></div>';
    if (!items.length) {
      box.innerHTML = head + '<p class="mpf-check ok">✓ 双门禁全通过：无外部样式、无脚本、中文已 leaf 包裹、图片均为可复制的 HTTPS 链接。</p>';
      return items;
    }
    box.innerHTML = head + items.map(i =>
      '<p class="mpf-check ' + (i.level === 'high' ? 'high' : 'warn') + '">' +
      (i.level === 'high' ? '✕' : '⚠') + ' ' + esc(i.msg) + '</p>').join('');
    return items;
  }

  /* 渲染控制区。任何一个节点缺失都不能让整块渲染停摆：少哪个就跳哪个，
     否则一次属性名笔误就会让用户看到「空白 + 裸控件」还没法用。 */
  function renderControls() {
    const themesBox = $('themes');
    if (themesBox) {
      /* 主题缩略图按各套主题的真实配色渲染，不是色块。变体类名让缩略图长
         得像对应版式（票据虚线 / 石墨横线 / 禅意留白），一眼能对上号。 */
      const VARIANT = {'moyu-green':'', 'red-white':'red', 'graphite-minimal':'graphite',
        'zen-whitespace':'zen', 'moyu-ticket':'ticket', 'olive-journal':'olive'};
      /* 六套固定排版：名称按版式特征直白命名，副题给适用场景；id / data-theme / Skill 链路一律不动 */
      const DISPLAY_NAME = {'moyu-green':'绿卡片', 'red-white':'红标题', 'graphite-minimal':'灰细线',
        'zen-whitespace':'大留白', 'moyu-ticket':'票据框', 'olive-journal':'橙标注'};
      const DISPLAY_SUB = {'moyu-green':'教程 · 清单', 'red-white':'观点 · 长文', 'graphite-minimal':'科技 · 评论',
        'zen-whitespace':'随笔 · 慢读', 'moyu-ticket':'测评 · 对比', 'olive-journal':'案例 · 复盘'};
      const themeCards = (PRO_THEMES.length ? PRO_THEMES : THEMES).map((t, i) => {
        const tc = t.colors || {};
        const base = tc.accent || t.accent || '#333333';
        const accent = recolorCss(base, base, palette().hue) || base;
        const variant = VARIANT[t.id];
        return '<button type="button" class="mpf-theme' + (pickedTheme && t.id === settings.themeId ? ' on' : '') +
          (variant ? ' v-' + variant : '') + '" data-theme="' + esc(t.id) + '" title="' +
          esc(t.desc || t.category || '') + '" style="--c:' + esc(accent) + '">' +
          '<span class="mpf-ck">✓</span>' +
          '<i class="mpf-theme-n">' + String(i + 1).padStart(2, '0') + '</i>' +
          '<span class="mpf-mini' + (variant ? ' ' + variant : '') + '"></span>' +
          '<b>' + esc(DISPLAY_NAME[t.id] || t.name) + '</b>' +
          '<small>' + esc(DISPLAY_SUB[t.id] || categoryLabel(t)) + '</small></button>';
      }).join('');
      themesBox.innerHTML = themeCards;
      /* V2 桌面 03 卡：与底部 strip 用同一批按钮（同一 data-theme 委托状态），
         自定义模式下不高亮任何预设。 */
      const v2Themes = $('v2Themes');
      if (v2Themes) v2Themes.innerHTML = themeCards;
    }
    const palettesBox = $('palettes');
    if (palettesBox) {
      palettesBox.innerHTML = (PRO_THEMES.length ? [] : PALETTES).map(p =>
        '<button type="button" class="mpf-palette' + (p.id === settings.palette ? ' on' : '') + '" data-palette="' + esc(p.id) + '" title="' + esc(p.name) + '">' +
        '<i style="background:' + esc(p.swatch) + '"></i></button>').join('');
    }
    const paletteSection = $('palettes') && $('palettes').closest('.mpf-sec');
    if (paletteSection) paletteSection.hidden = Boolean(PRO_THEMES.length);
    const colorControl = $('customColor') && $('customColor').closest('.mpf-color');
    if (colorControl) colorControl.hidden = Boolean(PRO_THEMES.length);
    setRange('fontSize', Math.round(settings.fontSize * 100));
    setRange('lineHeight', Math.round(lineHeightOf() * 100));
    setRange('paraSpacing', Math.round(settings.paraSpacing * 100));
    setText('fontSizeVal', Math.round(settings.fontSize * 100) + '%');
    setText('lineHeightVal', lineHeightOf().toFixed(2));
    setText('paraSpacingVal', '×' + settings.paraSpacing.toFixed(2));
    setText('themeNote', theme().name + (PRO_THEMES.length ? '' : ' · ' + palette().name));
    const presetsBox = $('presets');
    if (presetsBox) {
      presetsBox.innerHTML = presets.length
        ? presets.map(p => '<span class="mpf-preset"><button type="button" data-apply="' + esc(p.id) + '">' + esc(p.name) + '</button>' +
            '<button type="button" class="x" data-del="' + esc(p.id) + '" title="删除">×</button></span>').join('')
        : '<span class="mpf-preset-empty">还没有保存的常用样式</span>';
    }
  }

  /* ───────────── Skill 整篇排版（用户主动触发） ─────────────
     服务端把文章分块交给 gzh-layout-pro 组件库，每块只吐几百 token，避开
     「一次生成整篇 HTML 撞 180 秒网关超时」的老问题。本地版始终先出结果，
     Skill 成功才替换；任何失败、超时、取消都保留本地版，不锁按钮不清空预览。 */
  let skillBusy = false, skillAbort = null, skillSeq = 0;

  function resetSkill() {
    skillSeq++;
    if (skillAbort) { skillAbort.abort(); skillAbort = null; }
    skillBusy = false;
    skillHtml = '';
    appliedStyleBrief = '';
    mobileRequest = null;
    if ($('progress')) $('progress').hidden = true;
  }

  function syncMobile() {
    if (!blocks.length) mobilePane = 'edit';
    const preview = mobilePane === 'preview';
    root.dataset.mpfMobilePane = mobilePane;
    $('mobileEdit').setAttribute('aria-pressed', String(!preview));
    $('mobilePreview').setAttribute('aria-pressed', String(preview));
    $('mobilePreview').disabled = !blocks.length;
    const canRetry = !skillBusy && mobileRequest && $('progress').classList.contains('err');
    $('mobileStart').hidden = preview || Boolean(canRetry);
    $('mobileStart').disabled = skillBusy || !blocks.length;
    $('mobileStart').textContent = skillBusy ? '正在排版…' : '开始排版';
    $('mobileCopy').hidden = !preview;
    $('mobileCopy').disabled = skillBusy || !blocks.length;
    $('mobileChange').disabled = skillBusy;
    $('mobileStyle').disabled = skillBusy;
    $('input').readOnly = mobile.matches && skillBusy;
    for (const name of ['mobilePaste', 'demo', 'import', 'clear']) {
      $(name).disabled = mobile.matches && skillBusy;
    }
    $('mobileCost').hidden = preview || skillBusy;
    $('mobileRetry').hidden = !canRetry;
    $('mobileRetry').classList.toggle('mpf-primary', !preview);
    setText('mobileThemeName', appliedStyleBrief ? '自定义风格' : theme().name);
    setText('mobileThemeUse', appliedStyleBrief || theme().category || categoryLabel(theme()));
    $('mobileStyle').style.setProperty('--mpf-swatch', theme().colors?.accent || '#185641');
  }

  function showMobilePane(pane) {
    mobilePane = pane;
    syncMobile();
    root.querySelector('.mpf-workspace').scrollTop = 0;
    if (pane === 'preview') renderPreview();
  }

  /* 「开始排版」按钮状态：没选版式 / 没内容时禁用，否则可点。
     没有进行中的任务时顺手把进度条收起来。 */
  function refreshStart() {
    const btn = $('start');
    if (btn) {
      if (!pickedTheme) { btn.disabled = true; btn.textContent = '请先选择版式'; }
      else if (!blocks.length) { btn.disabled = true; btn.textContent = '先粘贴文章'; }
      else { btn.disabled = false; btn.textContent = '开始排版'; }
    }
    const prog = $('progress');
    if (prog && !skillBusy && !prog.classList.contains('err')) prog.hidden = true;
    syncMobile();
  }

  /* ───────────── V2 显式自定义输入（桌面三卡布局） ─────────────
     桌面端把「自定义排版描述」提升为常驻卡（02），与六套预设（03）互斥。
     状态沿用现有 styleInput（唯一真源）：V2 多行框与旧单行框双向同步，
     手机端仍走旧框（DOM/CSS/逻辑不变），桌面端两套视图共享同一份文本。
     v2Mode：'preset' 传 theme_id；'custom' 传 style_brief，绝不混传。 */
  let v2Mode = 'preset';

  const ARROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function v2IsCustom() { return v2Mode === 'custom' && !!(($('v2StyleInput') || {}).value || '').trim(); }

  /* 把 v2 多行框的文本同步进旧 styleInput（Skill 调用仍只读旧框，单一状态源）。 */
  function v2SyncBrief(value) {
    const box = $('v2StyleInput'), mob = $('styleInputMobile');
    let text = value;
    if (text === undefined) {
      // 谁非空用谁：草稿恢复 / 手机端填的是 mobile 框，桌面首屏 v2 框为空时回填，
      // 反过来亦然。避免任一方向的空值把已有草稿抹掉。
      const a = box ? (box.value || '').trim() : '';
      const b = mob ? (mob.value || '').trim() : '';
      text = a || b;
    }
    if (box && box.value !== text) box.value = text;   // = $('styleInput')，Skill 真源
    if (mob && mob.value !== text) mob.value = text;   // 手机 sheet 里的输入框
  }

  /* 模式切换：custom = 有描述文本；点预设卡 / 清除 = preset。
     切模式不自动调 Skill、不扣费，只让既有生成结果失效。 */
  function v2SetMode(mode, {reset = true} = {}) {
    v2Mode = mode;
    if (reset) resetSkill();
    v2Refresh();
  }

  /* 统一刷新 V2 桌面视图：徽标 / 计数 / chips 高亮 / 清除键 / 主题卡选中 / 状态 / 主按钮。 */
  function v2Refresh() {
    if (mobile.matches) return;
    const box = $('v2StyleInput');
    const text = box ? box.value : '';
    const custom = v2IsCustom();
    const pane = $('v2customPane');
    if (pane) pane.classList.toggle('active', custom);
    setText('v2Badge', custom ? '已启用自定义' : 'AI 自定义');
    setText('v2Counter', text.length + ' / 500');
    const clear = $('v2Clear');
    if (clear) clear.hidden = !text.length;
    root.querySelectorAll('[data-mpf-v2chip]').forEach(c =>
      c.classList.toggle('on', c.getAttribute('data-mpf-v2chip') === text));
    root.querySelectorAll('[data-theme]').forEach(b =>
      b.classList.toggle('on', !custom && pickedTheme && b.dataset.theme === settings.themeId));
    setText('v2Chosen', custom ? '自定义排版' : theme().name);
    setText('v2Meta', custom ? ' · 根据描述生成' : (theme().category || ''));
    v2Status(custom);
    v2MainButton();
    syncRailSteps(custom);
  }

  function v2Status(custom) {
    if (!blocks.length) setText('v2StatusText', '等待粘贴正文');
    else if (skillBusy) setText('v2StatusText', 'Skill 正在按组件库排版…');
    else if (skillHtml) setText('v2StatusText', custom ? '自定义排版 · 已生成，可复制' : (theme().name + ' · 已生成，可复制'));
    else setText('v2StatusText', custom ? '已填写自定义要求 · 点击「按描述排版」生成' : ('实时预览 · ' + theme().name));
    const note = $('v2DemoNote');
    if (note) note.textContent = custom
      ? (skillHtml ? '自定义版式来自公众号排版 Skill · 已按组件库处理' : '自定义排版等待生成 · 右栏暂显示本地版式')
      : '预设版式实时预览 · 点「开始排版」调用排版 Skill 生成完整版式';
  }

  /* 顶部唯一主按钮三态：开始排版 / 按描述排版 / 复制到公众号。 */
  function v2MainButton() {
    const btn = $('v2Main');
    if (!btn) return;
    let label;
    if (skillHtml) label = '复制到公众号';
    else if (skillBusy) label = '排版中…';
    else if (v2IsCustom()) label = '按描述排版';
    else label = '开始排版';
    btn.innerHTML = label + ' ' + ARROW_SVG;
    if (label === '复制到公众号') btn.disabled = !blocks.length;
    else if (label === '按描述排版') btn.disabled = !blocks.length || skillBusy;
    else btn.disabled = !pickedTheme || !blocks.length || skillBusy;
    root.classList.toggle('v2-copy-mode', label === '复制到公众号');
  }

  /* 预览区状态点：等待 / 就绪 / 已生成。 */
  function syncRailSteps(custom) {
    const st = $('v2Status');
    if (st) st.classList.toggle('ready', !!blocks.length);
    if (st) st.classList.toggle('done', !!skillHtml);
  }

  /* 进度条：提交前不确定态（indet），轮询拿到块数后转确定态填充。 */
  function showProgress(indet, label) {
    const prog = $('progress'), fill = $('progressFill'), labelEl = $('progressLabel');
    if (!prog) return;
    prog.hidden = false;
    prog.classList.toggle('indet', !!indet);
    prog.classList.remove('err');
    if (fill && !indet) fill.style.width = '0%';
    if (labelEl) labelEl.textContent = label || '';
  }
  function setProgress(done, total) {
    const prog = $('progress'), fill = $('progressFill'), labelEl = $('progressLabel');
    if (!prog) return;
    prog.classList.remove('indet');
    const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
    if (fill) fill.style.width = pct + '%';
    if (labelEl) labelEl.innerHTML = '排版中 <b>' + (total > 0 ? (done + '/' + total) : '…') + '</b> 块';
  }
  function progressDone(chunks) {
    const prog = $('progress'), fill = $('progressFill'), labelEl = $('progressLabel');
    if (!prog) return;
    prog.classList.remove('indet', 'err');
    if (fill) fill.style.width = '100%';
    if (labelEl) labelEl.innerHTML = '排版完成 · <b>' + (chunks || 0) + '</b> 块';
    setTimeout(() => { if (prog && !skillBusy) prog.hidden = true; }, 1500);
  }
  function progressError(msg) {
    const prog = $('progress'), labelEl = $('progressLabel');
    if (!prog) return;
    prog.classList.remove('indet');
    prog.classList.add('err');
    if (labelEl) labelEl.textContent = msg || '排版失败';
  }

  async function runSkillRender(themeId, styleBrief) {
    if (!blocks.length || skillBusy) return false;
    cancelAiStructure();
    const seq = ++skillSeq;
    if (skillAbort) skillAbort.abort();
    const abort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    skillAbort = abort;
    skillBusy = true;
    mobileRequest = mobile.matches ? {themeId, styleBrief} : null;
    const signal = abort ? abort.signal : undefined;
    const input = $('input');
    const typed = input ? (input.value || '').trim() : '';
    // 导入 .md / 富文本粘贴时输入框可能与 blocks 不同步，用块模型兜底还原。
    const markdown = typed || blocksToMarkdown(blocks);
    if (!markdown) { skillBusy = false; syncMobile(); return false; }
    syncMobile();
    renderPreview();
    setAiState('busy', 'Skill 正在按组件库排版…');
    showProgress(true, '正在调用排版 Skill…');
    v2Refresh();
    // 长文分块多、组件输出量大，给足 6 分钟；本地版一直可见，等待不阻塞复制。
    const timer = setTimeout(() => { if (abort) abort.abort(); }, 360000);
    try {
      const res = await fetch('/api/mp-format/render', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, signal,
        body: JSON.stringify({markdown, theme_id: themeId || null, style_brief: styleBrief || ''}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402) {
        throw new Error('积分不足：本次排版需要 1 积分，请先充值后再试');
      }
      if (!res.ok || !data.ok || !data.job_id) throw new Error(data.detail || data.error || ('HTTP ' + res.status));
      showProgress(true, '已提交，正在调用排版 Skill…');
      let result = null;
      for (let i = 0; i < 360; i++) {
        await new Promise(r => setTimeout(r, 1000));
        if (seq !== skillSeq) return false;
        if (signal?.aborted) throw new Error('排版超时，请重试');
        const poll = await fetch('/api/mp-format/render/' + encodeURIComponent(data.job_id),
          {cache: 'no-store', signal});
        result = await poll.json();
        if (result.status === 'completed') break;
        if (result.status === 'failed' || result.status === 'missing') throw new Error(result.error || '排版任务失败');
        const done = result.done || 0, total = result.total || 0;
        setAiState('busy', total ? 'Skill 排版中 ' + done + '/' + total + ' 块' : 'Skill 正在读组件库…');
        if (total) setProgress(done, total); else showProgress(true, 'Skill 正在读组件库…');
      }
      if (seq !== skillSeq) return false;
      if (!result || result.status !== 'completed' || !result.html) throw new Error('排版超时，已保留本地版式');
      skillHtml = result.html;
      appliedStyleBrief = styleBrief || '';
      renderPreview();
      renderChecks();
      setAiState('done', 'Skill 排版完成 · ' + (result.chunks || 0) + ' 块 · ' + theme().name + ' 组件库');
      progressDone(result.chunks);
      v2Refresh();
      if (mobile.matches) showMobilePane('preview');
      const charged = res.headers.get('X-Points-Charged');
      const balance = res.headers.get('X-Points-Balance');
      toast('已按公众号排版 Skill 生成完整版式' + (charged ? '（消耗 ' + charged + ' 积分，剩余 ' + balance + '）' : ''));
      return true;
    } catch (err) {
      if (seq !== skillSeq) return false;
      setAiState('', '排版未完成，当前内容已保留');
      const message = err.name === 'AbortError' ? '排版超时，原文已保留，可重试。'
        : window.TaskFailure?.message(err) || '排版没有完成，请稍后重试。';
      progressError(message);
      if (mobile.matches) return false;
      if (window.TaskFailure) window.TaskFailure.show(err);
      else toast('排版没有完成，请稍后重试。', true);
      return false;
    } finally {
      clearTimeout(timer);
      if (seq === skillSeq) { skillBusy = false; skillAbort = null; syncMobile(); }
      v2Refresh();
    }
  }

  let copyBusy = false;
  async function copyRich() {
    if (copyBusy) return;
    if (!blocks.length) { toast('先粘贴文章内容', true); return; }
    /* 自检只做旁注不做关卡：这里不再弹 confirm 拦人，风险明细常驻在
       「更多设置」的自检列表里，复制永远一路绿灯。 */
    copyBusy = true;
    const btns = $$('copy');
    btns.forEach(b => { b.disabled = true; });
    const html = skillHtml || renderArticle(theme(), palette(), adjustments(), blocks);
    try {
      const report = await window.PublisherCopy.copyHtml(html);
      copiedOnce = true;
      btns.forEach(b => { b.textContent = '已复制，去粘贴 ✓'; });
      const hint = $('hint');
      if (hint) hint.textContent = '已复制富文本；微信后台可能调整部分样式，粘贴后请检查';
      renderSteps();
      toast(report.mode === 'fallback' ? '已复制（兼容模式）；请粘贴到公众号后台并检查样式' : '富文本已复制；请到公众号后台粘贴并检查效果');
    } catch (err) {
      btns.forEach(b => { b.textContent = '复制失败'; });
      toast(String(err && err.message || err), true);
    } finally {
      setTimeout(() => {
        btns.forEach(b => { b.textContent = '复制到公众号'; b.disabled = !blocks.length; });
      }, 1800);
      copyBusy = false;
    }
  }

  let toastTimer = null;
  function toast(msg, isErr) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.toggle('err', Boolean(isErr));
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }

  /* ───────────── 三步动线 UI（空态层 / 右栏状态条 / 步骤指示） ───────────── */
  function syncEmpty() {
    const empty = root.querySelector('[data-mpf-empty]');
    if (empty) empty.classList.toggle('hide', blocks.length > 0);
    const paperEmpty = root.querySelector('[data-mpf-paperEmpty]');
    if (paperEmpty) paperEmpty.classList.toggle('hide', blocks.length > 0);
    const clearBtn = $('clear');
    if (clearBtn) clearBtn.hidden = !blocks.length;
    // 顶栏文档标题 + 生效徽标：空态隐藏，有内容时由实际文章填充，不再写死示例
    const docEl = root.querySelector('[data-mpf-doc]');
    if (docEl) {
      const runsText = r => Array.isArray(r)
        ? r.map(x => (x && typeof x.t === 'string') ? x.t : '').join('')
        : (typeof r === 'string' ? r : '');
      let title = '';
      if (blocks.length) {
        const head = blocks.find(b => /^h[1-3]$/.test(b.type) && b.runs);
        const para = blocks.find(b => b.type === 'p' && b.runs);
        const src = head || para;
        if (src && src.runs) title = runsText(src.runs).trim().slice(0, 16);
      }
      docEl.textContent = title;
      docEl.hidden = !title;
    }
    const badge = root.querySelector('[data-mpf-badge]');
    if (badge) badge.hidden = !blocks.length;
  }

  /* 右栏一句话状态条：提醒永远不拦复制。黄点旁注只负责告诉用户
     「明细在哪」，动线本身（输入 → 复制）不许被它打断。 */
  function renderStatusLine(items) {
    const ok = $('okline'), risk = $('risk');
    if (!blocks.length) {
      if (ok) ok.hidden = true;
      if (risk) risk.hidden = true;
      return;
    }
    const bad = (items || []).filter(i => i.level === 'high' || i.level === 'warn').length;
    if (bad) {
      if (ok) ok.hidden = true;
      if (risk) { risk.hidden = false; risk.textContent = '有 ' + bad + ' 处小提醒，不妨碍复制，明细在「更多设置」的自检里'; }
    } else {
      if (risk) risk.hidden = true;
      if (ok) ok.hidden = false;
    }
  }

  function renderSteps() {
    queueSaveDraft(); // 动线状态（复制完成/换主题）变化也要落草稿
    const list = root.querySelectorAll('[data-mpf-steps] li[data-step]');
    if (!list.length) return;
    /* 主题永远有一个默认在生效，输入即排版。步骤 2 不等用户手动挑样式，
       跟着内容自动打勾；点主题卡只是换样式，不是必经关卡。 */
    const s1 = blocks.length > 0, s2 = s1, s3 = s2 && copiedOnce;
    const states = [s1, s2, s3];
    let first = -1;
    states.forEach((v, i) => { if (!v && first < 0) first = i; });
    list.forEach((li, i) => {
      li.classList.remove('on', 'done');
      if (states[i]) li.classList.add('done');
      else if (i === first) li.classList.add('on');
      const n = li.querySelector('.n');
      if (n) n.textContent = states[i] ? '✓' : String(i + 1);
    });
  }

  /* ───────────── 输入管线 ───────────── */
  /* 纯文本自动成稿。用户贴一段没有任何标记的稿子，也要立刻有层次，否则渲染
     出来就是一堵字墙。全走形式特征判断，不依赖语义、不调模型：
     ① 首行短且不带句末标点 → h1 标题；
     ② `01　小标题` → h2，编号剥掉（主题会自己补 01/02，不剥会重复）；
     ③ 连号数字行 → 有序列表（前后双向判断，否则列表末行会被误判成标题）；
     ④ 首段明显短于其余段落 → 导语引用块，给整篇一个开头；
     ⑤ 超过 95 字的长段按句号拆开，公众号里一段超过 5 行没人读；
     ⑥ 金额/规模类数字加粗（千万级、近亿元、两毛钱），这是纯文本里唯一
        能靠标点结构稳定识别出来的重点。
     置信度不够的一律不动：不猜标题、不猜分节、不改写文案。 */
  const BOLD_NUM = /((?:\d+(?:\.\d+)?|[零一二三四五六七八九十百千万亿两半]{1,6})(?:万元|亿元|万|亿|元|毛|％|%|倍|级))/g;

  function boldNums(s) {
    if (/[*_`|]/.test(s)) return s;          // 已经有 Markdown 符号，别打架
    return s.replace(BOLD_NUM, '**$1**');
  }

  /* 按句末标点切句再合并，尽量避免把一句话拆成两半。 */
  function splitLong(s, max) {
    if (s.length <= max) return [s];
    const parts = s.match(/[^。！？!?]+[。！？!?]?/g) || [s];
    const out = [];
    let buf = '';
    for (const p of parts) {
      if (buf && buf.length + p.length > max) { out.push(buf); buf = p; }
      else buf += p;
    }
    if (buf) out.push(buf);
    return out;
  }

  function structurePlain(src) {
    const raw = String(src || '').replace(/\r\n?/g, '\n');
    if (/^[ \t]*#{1,4}[ \t]+\S/m.test(raw)) return null;   // 已有 Markdown 标题就别抢戏
    const lines = raw.split('\n');
    const contentLines = lines.map(line => line.trim()).filter(Boolean);
    /* 从公众号 / Word 复制的长文经常是一整段，一千多字全挤在一个 <p> 里，
       主题没有任何落点，用户看到的就是「没排版」。单段且够长时，只在句末
       标点后插入换行、按 ~72 字聚成自然段：一个字不改，也不擅自造标题。
       短段落保持原样，别把本来一句话的文案硬拆开。 */
    if (contentLines.length < 2) {
      const one = contentLines[0] || '';
      if (one.length >= 120) {
        const sents = one.match(/[^。！？；!?;]+[。！？；!?;]?/g) || [one];
        const chunks = [];
        let buf = '';
        for (const s of sents) {
          if (!s.trim()) continue;
          if (buf && buf.length + s.length > 72) { chunks.push(buf); buf = ''; }
          buf += s;
        }
        if (buf) chunks.push(buf);
        if (chunks.length >= 2) return chunks.join('\n\n');
      }
      // A single pasted paragraph has no reliable title or section boundaries.
      // Keep it as body copy instead of promoting its opening sentence to H1.
      return raw.trim();
    }
    const nextNonEmpty = i => { for (let j = i + 1; j < lines.length; j++) if (lines[j].trim()) return lines[j].trim(); return ''; };
    const items = [];
    let firstDone = false, seen = 0, prevNum = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      seen++;
      const numbered = line.match(/^(\d{1,2})\s*[　.、．)）]\s*(\S.*)$/) || line.match(/^(\d{1,2})[.)]\s+(\S.*)$/) || line.match(/^(\d{1,2})[ \t]+(\S.*)$/);
      if (!firstDone) {
        firstDone = true;
        const short = line.length <= 30;
        const noStop = !/[。！？；，、：]$/.test(line);
        if (short && noStop && !numbered && seen === 1) { items.push({k: 'h1', text: line}); continue; }
      }
      if (numbered) {
        const n = parseInt(numbered[1], 10);
        const rest = numbered[2].trim();
        const nxtNum = nextNonEmpty(i).match(/^(\d{1,2})\s*[　.、．)）]\s*\S/) || nextNonEmpty(i).match(/^(\d{1,2})[.)]\s+\S/) || nextNonEmpty(i).match(/^(\d{1,2})[ \t]+\S/);
        /* 前后任一侧能和它接成连号，就是列表不是标题——只看后一行会漏掉
           列表最后一项（后面没行了），把它误判成小节标题。 */
        const isList = (nxtNum && parseInt(nxtNum[1], 10) === n + 1) || prevNum === n - 1;
        prevNum = n;
        if (!isList && rest.length <= 26 && !/[。！？；]$/.test(rest)) { items.push({k: 'h2', text: rest}); continue; }
        items.push({k: 'li', text: line});
        continue;
      }
      prevNum = null;
      items.push({k: 'p', text: line});
    }
    if (!items.length) return '';

    /* 导语：首段短到明显不像正文（不到平均长度的 45%），才当引子。
       判断放在全局，避免把开头一句短话硬提升成引用块。 */
    const paras = items.filter(it => it.k === 'p');
    if (paras.length >= 3) {
      const avg = paras.reduce((n, it) => n + it.text.length, 0) / paras.length;
      const head = items[0];
      if (head.k === 'p' && head.text.length <= 45 && head.text.length < avg * 0.45) head.k = 'quote';
    }

    const out = [];
    for (const it of items) {
      if (it.k === 'p') {
        splitLong(it.text, 95).forEach(seg => out.push({k: 'p', text: boldNums(seg)}));
      } else out.push(it);
    }
    const PREFIX = {h1: '# ', h2: '## ', quote: '> '};
    let md = '';
    out.forEach((it, idx) => {
      const prev = out[idx - 1];
      // 连续列表项之间只留单换行，否则每一项都会被解析成独立列表
      md += (idx ? (it.k === 'li' && prev.k === 'li' ? '\n' : '\n\n') : '') + (PREFIX[it.k] || '') + it.text;
    });
    return md;
  }

  function useMarkdown(text, source, {structure = true} = {}) {
    resetSkill();
    const original = String(text || '');
    let src = original;
    /* 纯文本粘贴时，中文文章的换行几乎就等于分段。以前按 Markdown 软换行处理，
       单换行的多行文本会被合并成一大段，看起来「完全没排版」。 */
    if ((source || 'md') === 'plain') {
      const structured = structurePlain(src);
      if (structured != null) src = structured;
      else if (src.indexOf('\n\n') < 0) {
        src = src.replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()).join('\n\n');
      }
    }
    blocks = parseMarkdown(src);
    lastSource = source || 'md';
    afterContentChange();
    if (structure) scheduleAiStructure(original);
  }

  /* ───────────── AI 拆结构（增强层） ─────────────
     规则层已经先排了一版，模型结果回来再替换。三条硬规矩：
     ① 永不阻塞复制：拿不到就保持规则版，不弹窗、不报错、不转圈等它；
     ② 永不改用户输入框里的字，只替换渲染用的 blocks；
     ③ 迟到的响应直接丢掉（自增序号 + AbortController 双保险）。
     另外，用户自己写了 `# 标题` 就不再调模型，别跟人抢方向盘。 */
  let aiTimer = null, aiSeq = 0, aiAbort = null, aiDone = '';

  function cancelAiStructure() {
    clearTimeout(aiTimer);
    aiTimer = null;
    aiSeq++;
    if (aiAbort) aiAbort.abort();
    aiAbort = null;
    return aiSeq;
  }

  function setAiState(kind, text) {
    const el = root.querySelector('[data-mpf-aistate]');
    if (!el) return;
    el.className = 'mpf-aistate' + (kind ? ' ' + kind : '');
    el.textContent = text || '';
    el.hidden = !text;
  }

  function scheduleAiStructure(text) {
    const src = String(text || '').trim();
    const seq = cancelAiStructure();
    if (src.length < 20) { setAiState('', ''); return; }
    if (src.length > 6000) { setAiState('', '篇幅较长，已先用基础排版'); return; }
    if (src === aiDone) { setAiState('done', 'AI 已分好层次'); return; }
    if (/^[ \t]*#{1,4}[ \t]+\S/m.test(src)) { setAiState('', ''); return; }
    /* 混合 Markdown（尤其是图片、链接、表格和代码）必须保真排版。
       这类内容交给模型做结构整理，模型很容易漏掉 URL、图片或局部标记，
       最终预览就会变成一篇被压缩过的摘要，而不是用户粘贴的原文。 */
    if (/(?:!\[[^\]]*\]\([^\s)]+\)|\[[^\]]+\]\([^\s)]+\)|^\s*\|.*\|\s*$|^\s*```)/m.test(src)) {
      setAiState('', '已按原文结构排版');
      return;
    }
    aiTimer = setTimeout(() => runAiStructure(src, seq), 700);
  }

  async function runAiStructure(src, seq) {
    if (seq !== aiSeq) return;
    aiAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    setAiState('busy', 'AI 正在读这篇，先按规则排着');
    try {
      const res = await fetch('/api/mp-format/structure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: src }),
        signal: aiAbort ? aiAbort.signal : undefined,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (seq !== aiSeq) return;
      const parsed = data && data.ok && data.markdown ? parseMarkdown(data.markdown) : null;
      if (!parsed || !parsed.length) { setAiState('', '自动整理未完成，已保留基础排版'); return; }
      blocks = parsed;
      lastSource = 'plain';
      aiDone = src;
      afterContentChange();
      setAiState('done', 'AI 已分好小节和重点');
    } catch (err) {
      if (seq !== aiSeq) return;
      setAiState('', '自动整理暂不可用，已保留基础排版');
    }
  }

  function useRichtext(html) {
    resetSkill();
    cancelAiStructure();
    setAiState('', '');
    const parsed = blocksFromRichtext(html);
    if (parsed.length) { blocks = parsed; lastSource = 'rich'; }
    afterContentChange();
    /* Word / 飞书粘进来的段落几乎全是 p，过去这里直接收工，主题色一处都不出现。
       把清洗后的 Markdown 交给已有的拆稿通道，模型只补结构，HTML 仍由本地拼。 */
    scheduleAiStructure(blocksToMarkdown(blocks));
  }

  function afterContentChange() {
    queueSaveDraft();
    renderStatusLine(renderChecks());
    renderPreview();
    syncEmpty();
    $$('copy').forEach(b => { b.disabled = !blocks.length; });
    renderSteps();
    const chars = (function count(bList) {
      let n = 0;
      // 递归而不是假设形状：正文、列表项、表格单元格（数组套数组）都走同一条路，
      // 任何一处结构变化都不会让整页渲染崩掉。
      const addRuns = node => {
        if (!node) return;
        if (Array.isArray(node)) { node.forEach(addRuns); return; }
        if (typeof node === 'string') { n += node.replace(/\s/g, '').length; return; }
        if (typeof node.t === 'string') n += node.t.replace(/\s/g, '').length;
      };
      for (const b of bList) {
        addRuns(b.runs);
        addRuns(b.items);
        addRuns(b.rows);
        addRuns(b.head);
        if (typeof b.text === 'string') n += b.text.replace(/\s/g, '').length;
      }
      return n;
    })(blocks);
    setText('wc', chars + ' 字 · ' + ({md: 'Markdown', rich: '富文本', plain: '纯文本'}[lastSource] || ''));
    setText('source', lastSource === 'rich' ? 'Word / 飞书粘贴已转成好读的格式，可以直接改字' : '纯文本 / Markdown 都行，Word、飞书粘贴也能认');
    renderControls();
    refreshStart();
    v2Refresh();
  }

  /* ───────────── 事件绑定 ───────────── */
  let inputTimer = null;
  const looksLikeHtml = text => /^\s*<(?:p|div|section|h[1-6]|ul|ol|table|blockquote|pre|img|figure)\b/i.test(text);

  function readEditor() {
    inputTimer = null;
    const value = $('input')?.value || '';
    if (!value.trim()) { useMarkdown('', 'md'); return; }
    if (looksLikeHtml(value)) { useRichtext(value); return; }
    useMarkdown(value, /^#{1,3}\s|\n#{1,3}\s|\*\*|\n[-*]\s|\n>\s|\n\|/.test(value) ? 'md' : 'plain');
  }

  on('input', 'input', () => {
    clearTimeout(inputTimer);
    inputTimer = setTimeout(readEditor, 300);
  });

  on('input', 'paste', event => {
    if (mobile.matches && skillBusy) return;
    const data = event.clipboardData;
    const html = data && data.getData('text/html');
    if (!html || !/<[a-z][\s\S]*>/i.test(html)) return;   // 纯文本走原生粘贴 + Markdown 管线
    const cleaned = blocksFromRichtext(html);
    if (!cleaned.length) return;
    event.preventDefault();
    const input = $('input');
    // 落一份可读 Markdown，而不是剪贴板里的原始 HTML：富文本源（Word/飞书）带
    // 大量 mso-* 样式，直接灌进框里就是几千行密文，既看不懂也没法改。
    if (input) input.value = blocksToMarkdown(cleaned).slice(0, 200000);
    clearTimeout(inputTimer);
    inputTimer = null;
    resetSkill();
    cancelAiStructure();
    blocks = cleaned;
    lastSource = 'rich';
    afterContentChange();
    toast('富文本已转成可读格式，可以直接改字');
  });

  on('file', 'change', () => {
    const field = $('file');
    const file = field && field.files && field.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('文件超过 2MB，先拆分再导入', true); return; }
    const reader = new FileReader();
    reader.onload = () => {
      clearTimeout(inputTimer);
      inputTimer = null;
      const input = $('input');
      if (input) input.value = String(reader.result || '').slice(0, 200000);
      useMarkdown(input ? input.value : '', 'md');
      toast('已导入 ' + file.name);
    };
    reader.readAsText(file, 'utf-8');
    field.value = '';
  });

  on('clear', 'click', () => {
    if (blocks.length && !confirm('清空当前内容？')) return;
    const input = $('input');
    if (input) input.value = '';
    clearTimeout(inputTimer);
    inputTimer = null;
    resetSkill();
    cancelAiStructure();
    blocks = [];
    pickedTheme = false;
    copiedOnce = false;
    afterContentChange();
    refreshStart();
    if (input) input.focus();
  });

  /* 「更多设置」折叠开关。 */
  on('moreBtn', 'click', () => {
    const card = root.querySelector('[data-mpf-more]');
    if (!card) return;
    const open = card.classList.toggle('open');
    const btn = $('moreBtn');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  /* 空态引导层里的两个快捷入口。 */
  const DEMO = [
    '# 别再把读者当流量',
    '',
    '昨晚十一点半，后台有人留言说，你这篇我转给我妈看了。',
    '',
    '就这一句，比我盯了三个月的数据都管用。',
    '',
    '## 一个很笨的办法',
    '',
    '我写每篇之前只问自己一句，**这条发出去，会不会有人愿意转给朋友**。不会的，再好看也不发。',
    '',
    '> 你写的每一句，都是在跟一个具体的、刚下班累得半死的人说话。',
    '',
    '后来数据自己说话了。爆款不是设计出来的，是一次次把人当人堆出来的。',
    '',
    '- 先想清楚给谁看',
    '- 再想清楚他要什么',
    '- 最后才轮到排版好不好看',
    '',
    '今晚这条，你要是也看进去了，评论区聊聊。',
  ].join('\n');
  on('demo', 'click', () => {
    clearTimeout(inputTimer);
    inputTimer = null;
    const input = $('input');
    if (input) { input.value = DEMO; input.scrollTop = 0; }
    pickedTheme = false;
    copiedOnce = false;
    useMarkdown(DEMO, 'md');
    refreshStart();
    if (input && !mobile.matches) input.focus();
    toast(mobile.matches ? '示例已填入' : '示例贴好了，选一张样式卡再点开始排版');
  });
  on('import', 'click', () => { const f = $('file'); if (f) f.click(); });

  root.addEventListener('click', event => {
    const aiTheme = event.target.closest('[data-ai-theme]');
    if (aiTheme) {
      settings.themeId = aiTheme.dataset.aiTheme;
      pickedTheme = true;
      saveSettings(); resetSkill(); renderControls(); renderPreview(); renderSteps();
      document.querySelectorAll('[data-ai-theme]').forEach(c => c.classList.remove('on'));
      aiTheme.classList.add('on');
      refreshStart();
      return;
    }
    const themeBtn = event.target.closest('[data-theme]');
    if (themeBtn) {
      settings.themeId = themeBtn.dataset.theme; pickedTheme = true;
      /* 选预设进入 preset 模式：保留自定义框里的文本，但本次只传 theme_id。 */
      v2Mode = 'preset';
      saveSettings(); resetSkill(); renderControls(); renderPreview(); renderSteps();
      refreshStart(); v2Refresh();
      return;
    }
    const paletteBtn = event.target.closest('[data-palette]');
    if (paletteBtn) { settings.palette = paletteBtn.dataset.palette; saveSettings(); renderControls(); renderPreview(); return; }
    const applyBtn = event.target.closest('[data-apply]');
    if (applyBtn) {
      const preset = presets.find(p => p.id === applyBtn.dataset.apply);
      if (preset) {
        settings = Object.assign({}, settings, preset.data);
        saveSettings(); renderControls(); renderPreview();
        toast('已应用「' + preset.name + '」');
      }
      return;
    }
    const delBtn = event.target.closest('[data-del]');
    if (delBtn) {
      presets = presets.filter(p => p.id !== delBtn.dataset.del);
      savePresets(); renderControls();
      return;
    }
  });

  ['fontSize', 'lineHeight', 'paraSpacing'].forEach(name => {
    on(name, 'input', () => {
      const field = $(name);
      const raw = field ? +field.value : 100;
      if (name === 'fontSize') settings.fontSize = clamp(raw / 100, 0.85, 1.3);
      if (name === 'lineHeight') { settings.lineHeight = clamp(raw / 100, 1.4, 2.4); setText('lineHeightVal', settings.lineHeight.toFixed(2)); }
      if (name === 'paraSpacing') settings.paraSpacing = clamp(raw / 100, 0.5, 1.8);
      saveSettings();
      clearTimeout(renderControls.timer);
      renderControls.timer = setTimeout(() => { setText('fontSizeVal', Math.round(settings.fontSize * 100) + '%'); setText('paraSpacingVal', '×' + settings.paraSpacing.toFixed(2)); }, 120);
      renderPreview();
    });
  });

  on('customColor', 'input', () => {
    const field = $('customColor');
    if (!field) return;
    settings.customColor = field.value;
    settings.palette = 'custom';
    saveSettings(); renderControls(); renderPreview();
  });

  on('dark', 'click', () => {
    darkMode = !darkMode;
    const b = $('dark');
    if (b) { b.classList.toggle('on', darkMode); b.textContent = darkMode ? '浅色预览' : '深色预览'; }
    renderPreview();
  });

  /* ───────────── AI 读气质自动选主题（Phase2） ─────────────
     复用后端 /api/mp-format/match（typography/match.py 四层引擎），在 12 套前端主题里
     挑最贴文章气质的一套，并展示赛道 / 篇幅 / 气质分析与推荐理由。 */
  let aiBusy = false;
  let styleBusy = false;
  async function applyStyleBrief() {
    if (styleBusy || skillBusy) return;
    const input = $('styleInput');
    const brief = (input && input.value || '').trim();
    if (brief.length < 2) {
      setText('styleState', '请至少输入两个字描述排版风格');
      input?.focus();
      return;
    }
    flushEditor();
    if (!blocks.length) { setText('styleState', '请先在原文页粘贴文章'); return; }
    if (mobile.matches) $('mobileSheet').close();
    styleBusy = true;
    const btn = $('applyStyle'), state = $('styleState');
    if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
    if (state) state.textContent = '正在调用公众号排版 Skill…';
    /* 风格描述直接进入排版 Skill。主题选择属于 Skill 的内部决策，
       不再先调用一个独立的 design 模型，避免两次模型调用和中间态。 */
    try {
      const completed = await runSkillRender(null, brief);
      if (state) state.textContent = completed ? '自定义排版已完成' : '排版未完成，风格描述已保留';
    } catch (e) { if (state) state.textContent = '生成失败，请调整描述后重试'; toast('风格排版失败：' + (e.message || e), true); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '按描述排版'; } styleBusy = false; }
  }
  async function aiMatch() {
    if (aiBusy) return;
    const input = $('input');
    let raw = input ? (input.value || '') : '';
    raw = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!raw) { toast('先粘贴或输入文章内容', true); return; }
    aiBusy = true;
    const btn = $('ai'), orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '分析中…'; }
    try {
      const res = await fetch('/api/mp-format/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: raw, limit: 3 }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.ok || !data.top || !data.top.length) throw new Error('未获得推荐');
      settings.themeId = data.top[0].id;
      pickedTheme = true;
      saveSettings(); resetSkill(); renderControls(); renderPreview(); renderSteps();
      renderAiResult(data, $('ai-result'));
      refreshStart();
      const low = !!(data.profile && data.profile.signal === 'low');
      toast((low ? '正文偏短，仅先试这一套：' : '已按文章气质选好：') + data.top[0].name + '，点「开始排版」生成');
    } catch (e) {
      toast('匹配失败：' + (e && e.message ? e.message : e), true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
      aiBusy = false;
    }
  }

  function renderAiResult(data, box) {
    if (!box) return;
    box.hidden = false;
    const p = data.profile || {};
    // 裸的 0.35 对用户没有意义，换成高/中/低三档（口径来自后端 signal）；低信号单独挂提示条。
    const confLabel = { high: '高', medium: '中', low: '低' }[p.signal] || '中';
    const track = p.track ? (p.track + ' · 置信度 ' + confLabel) : '未识别';
    const band = { short: '短文', medium: '中等篇幅', long: '长文', epic: '超长文' }[p.lengthBand] || (p.lengthBand || '');
    const warm = p.warm ? '偏暖' : '中性';
    const chips = (data.top || []).map((t, i) =>
      '<button type="button" class="mpf-ai-chip' + (i === 0 ? ' on' : '') + '" data-ai-theme="' + esc(t.id) + '" style="--c:' + esc(t.accent || '#333') + '">' +
      '<i></i><span>' + esc(t.name) + '</span>' +
      '<small>' + esc((t.reasons || []).slice(0, 1).join(' · ')) + '</small></button>').join('');
    const noteHtml = p.note ? '<div class="mpf-ai-note">' + esc(p.note) + '</div>' : '';
    box.innerHTML =
      '<div class="mpf-ai-head">AI 分析：赛道 <b>' + esc(track) + '</b> · 篇幅 <b>' + esc(band) + '</b> · 气质 <b>' + esc(warm) + '</b></div>' +
      '<div class="mpf-ai-chips">' + chips + '</div>' + noteHtml;
  }

  on('ai', 'click', aiMatch);
  on('applyStyle', 'click', applyStyleBrief);

  /* 「开始排版」是唯一的 Skill 主动触发入口：选好版式、贴好文章后点它，
     才出进度条并调用云端排版 Skill。点主题 / 推荐只负责选中，不触发。 */
  async function startRender() {
    if (!pickedTheme) { toast('请先在上方选一张版式', true); return; }
    if (!blocks.length) { toast('先粘贴文章内容', true); return; }
    await runSkillRender(settings.themeId, '');
  }
  on('start', 'click', startRender);

  /* ── V2 桌面主按钮：按模式分发到「按描述排版 / 开始排版 / 复制」 ── */
  on('v2Main', 'click', async () => {
    if (!blocks.length) { toast('先粘贴文章内容', true); return; }
    if (skillBusy) return;
    if (skillHtml) { await copyRich(); return; }
    if (v2IsCustom()) {
      const brief = ($('v2StyleInput') || {}).value || '';
      flushEditor();
      if (!blocks.length) { toast('先粘贴文章内容', true); return; }
      const done = await runSkillRender(null, brief.trim());
      setText('styleState', done ? '自定义排版已完成' : '排版未完成，风格描述已保留');
    } else {
      if (!pickedTheme) { toast('请先选择版式，或写一段排版要求', true); return; }
      await runSkillRender(settings.themeId, '');
    }
  });
  on('v2Clear', 'click', () => {
    v2SyncBrief(''); v2SetMode('preset');
    toast('已清除排版要求，回到预设版式');
  });
  on('v2clearSource', 'click', () => { const b = $('clear'); if (b) b.click(); });
  on('v2demo', 'click', () => { const b = $('demo'); if (b) b.click(); });
  on('v2import', 'click', () => { const b = $('file'); if (b) b.click(); });
  on('v2Req', 'click', () => {
    const card = $('v2customPane');
    if (card) card.scrollIntoView({behavior: 'smooth', block: 'center'});
    const input = $('v2StyleInput');
    if (input) setTimeout(() => input.focus({preventScroll: true}), 260);
  });
  on('v2ScrollTop', 'click', () => {
    const stage = $('progress') ? root.querySelector('.mpf-stage') : null;
    const box = root.querySelector('.mpf-reader-wrap') || root.querySelector('.mpf-canvas');
    if (box && box.scrollTo) box.scrollTo({top: 0, behavior: 'smooth'});
    window.scrollTo({top: 0, behavior: 'smooth'});
  });
  root.addEventListener('click', event => {
    const chip = event.target.closest('[data-mpf-v2chip]');
    if (!chip) return;
    const text = chip.getAttribute('data-mpf-v2chip') || '';
    v2SyncBrief(text); v2SetMode('custom');
    const input = $('v2StyleInput');
    if (input) input.focus({preventScroll: true});
    toast('已填入风格示例，可继续修改');
  });
  const v2Input = $('v2StyleInput');
  if (v2Input) {
    v2Input.addEventListener('input', () => {
      v2SyncBrief(v2Input.value);
      v2Mode = v2Input.value.trim() ? 'custom' : 'preset';
      resetSkill();
      v2Refresh();
      refreshStart();
    });
    v2Input.addEventListener('focus', () => {
      if (v2Input.value.trim() && v2Mode !== 'custom') { v2Mode = 'custom'; v2Refresh(); }
    });
  }
  const mobileBriefInput = $('styleInputMobile');
  if (mobileBriefInput) {
    mobileBriefInput.addEventListener('input', () => {
      v2SyncBrief(mobileBriefInput.value);
      v2Mode = mobileBriefInput.value.trim() ? 'custom' : 'preset';
      resetSkill();
    });
  }

  function flushEditor() {
    if (inputTimer === null) return;
    clearTimeout(inputTimer);
    readEditor();
  }

  const styleBriefBox = ($('styleInputMobile') || $('styleInput')).closest('.mpf-style-brief');
  const desktopBrief = styleBriefBox.parentElement;
  const progressBox = $('progress');
  const desktopProgress = progressBox.parentElement;
  const sheet = $('mobileSheet');
  let draftThemeId = '';
  function placeMobileControls() {
    if (mobile.matches) {
      $('mobileBrief').append(styleBriefBox);
      $('mobileProgress').append(progressBox);
      $('applyStyle').textContent = '按描述排版';
    } else {
      sheet.close();
      desktopBrief.insertBefore(styleBriefBox, desktopBrief.querySelector('.mf-gates'));
      /* V2：桌面进度条落在 04 预览区（v2 slot）；没有 slot 时回落到原位。 */
      const v2Slot = $('v2ProgressSlot');
      (v2Slot || desktopProgress).append(progressBox);
      v2SyncBrief();
      v2Refresh();
    }
    syncMobile();
  }
  mobile.addEventListener('change', placeMobileControls);
  placeMobileControls();
  const viewport = window.visualViewport;
  function syncViewport() {
    if (!viewport || viewport.scale !== 1) return;
    root.style.setProperty('--mpf-viewport-height', viewport.height + 'px');
    root.style.setProperty('--mpf-viewport-top', viewport.offsetTop + 'px');
  }
  viewport?.addEventListener('resize', syncViewport);
  viewport?.addEventListener('scroll', syncViewport);
  syncViewport();

  function updateMobileThemes() {
    $('mobileThemes').innerHTML = (PRO_THEMES.length ? PRO_THEMES : THEMES).map(t =>
      '<button type="button" data-mobile-theme="' + esc(t.id) + '" aria-pressed="' +
      (draftThemeId === t.id) + '"><b>' + esc(t.name) + '</b><small>' +
      esc(t.category || categoryLabel(t)) + '</small></button>').join('');
  }
  function openMobileStyles() {
    draftThemeId = settings.themeId;
    updateMobileThemes();
    sheet.showModal();
  }
  on('mobileStyle', 'click', openMobileStyles);
  on('mobileChange', 'click', openMobileStyles);
  on('mobileClose', 'click', () => sheet.close());
  on('mobileThemes', 'click', event => {
    const option = event.target.closest('[data-mobile-theme]');
    if (!option) return;
    draftThemeId = option.dataset.mobileTheme;
    $('mobileThemes').querySelectorAll('button').forEach(button =>
      button.setAttribute('aria-pressed', String(button === option)));
  });
  on('mobileApply', 'click', () => {
    sheet.close();
    if (draftThemeId === settings.themeId && !appliedStyleBrief) return;
    const wasPreview = mobilePane === 'preview';
    resetSkill();
    settings.themeId = draftThemeId;
    pickedTheme = true;
    saveSettings();
    renderControls();
    renderSteps();
    renderPreview();
    syncMobile();
    if (wasPreview) toast('已切换样式，可直接复制');
  });
  on('mobileEdit', 'click', () => showMobilePane('edit'));
  on('mobilePreview', 'click', () => { flushEditor(); showMobilePane('preview'); });
  on('mobileStart', 'click', () => { flushEditor(); runSkillRender(settings.themeId, ''); });
  on('mobileRetry', 'click', () => {
    if (!mobileRequest) return;
    const {themeId, styleBrief} = mobileRequest;
    runSkillRender(themeId, styleBrief);
  });
  on('mobileParams', 'click', () => $('drawerBtn').click());
  on('mobilePaste', 'click', async () => {
    const input = $('input');
    try {
      const value = await navigator.clipboard.readText();
      if (value.trim()) {
        const start = input.selectionStart, end = input.selectionEnd;
        const empty = !input.value.trim();
        input.setRangeText(value, empty ? 0 : start, empty ? input.value.length : end, 'end');
        clearTimeout(inputTimer);
        readEditor();
        return;
      }
    } catch (err) { /* 微信内置浏览器可能不提供剪贴板读取。 */ }
    input.focus();
    toast('长按正文框，选择粘贴');
  });

  $$('copy').forEach(b => b.addEventListener('click', copyRich));
  on('savePreset', 'click', () => {
    const field = $('presetName');
    const name = ((field && field.value) || '').trim();
    if (!name) { toast('先给这套样式起个名字', true); return; }
    presets.unshift({id: uid(), name: name.slice(0, 20), data: {
      themeId: settings.themeId, palette: settings.palette, fontSize: settings.fontSize,
      lineHeight: settings.lineHeight, paraSpacing: settings.paraSpacing, customColor: settings.customColor, design: settings.design,
    }});
    savePresets(); renderControls();
    if (field) field.value = '';
    toast('已保存常用样式「' + name + '」');
  });

  /* ───────── UI 稿 v5.3：视图分段 / 标尺 / 对照 / 沉浸 / 参数抽屉 ─────────
     纯展示层：不碰渲染产物、不碰 Skill 链路、不改业务状态。 */
  const ui = {view: 'read', focus: false, drawer: false};
  const rulerBox = $('ruler'), compareBox = $('compare'), drawerBox = $('drawer');
  const rulerFs = $('r-fs'), rulerLh = $('r-lh'), rulerPs = $('r-ps');
  const cmpFrame = root.querySelector('[data-mpf-compare-frame]');
  const paperBox = root.querySelector('.mpf-paper');

  function syncRuler() {
    if (rulerFs) rulerFs.textContent = Math.round(15 * (settings.fontSize || 1));
    if (rulerLh) rulerLh.textContent = (settings.lineHeight || 1.8).toFixed(2);
    if (rulerPs) rulerPs.textContent = (settings.paraSpacing || 1).toFixed(2);
  }
  function applyView() {
    root.dataset.mpfFocus = ui.focus ? '1' : '0';
    if (rulerBox) rulerBox.hidden = !(ui.view === 'ruler' && !ui.focus);
    if (compareBox) compareBox.hidden = !(ui.view === 'compare' && !ui.focus);
    const exit = $('focusExit');
    if (exit) exit.hidden = !ui.focus;
    root.querySelectorAll('[data-mpf-viewBtn]').forEach(b =>
      b.classList.toggle('on', b.getAttribute('data-mpf-viewBtn') === ui.view));
    if (drawerBox) drawerBox.hidden = !ui.drawer || ui.focus;
    const db = $('drawerBtn');
    if (db) db.classList.toggle('on', ui.drawer);
  }
  root.querySelectorAll('[data-mpf-viewBtn]').forEach(btn => {
    btn.addEventListener('click', () => { ui.view = btn.getAttribute('data-mpf-viewBtn'); applyView(); });
  });
  const drawerBtn = $('drawerBtn'), drawerClose = $('drawerClose');
  if (drawerBtn) drawerBtn.addEventListener('click', () => { ui.drawer = !ui.drawer; applyView(); });
  if (drawerClose) drawerClose.addEventListener('click', () => { ui.drawer = false; applyView(); });
  const focusBtn = $('focusBtn'), focusExit = $('focusExit');
  const toggleFocus = () => { ui.focus = !ui.focus; ui.drawer = false; applyView(); };
  if (focusBtn) focusBtn.addEventListener('click', toggleFocus);
  if (focusExit) focusExit.addEventListener('click', () => { ui.focus = false; applyView(); });
  if (paperBox) paperBox.addEventListener('dblclick', e => {
    if (e.target.closest('button,a,input,textarea,iframe')) return;
    toggleFocus();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (ui.drawer) { ui.drawer = false; applyView(); }
    else if (ui.focus) { ui.focus = false; applyView(); }
  });
  /* 对照副纸跟随页面滚动；只写 scrollTop，不改内容 */
  window.addEventListener('scroll', () => {
    if (ui.view !== 'compare' || !paperBox || !cmpFrame) return;
    const scrolled = Math.max(0, -paperBox.getBoundingClientRect().top);
    try {
      const cd = cmpFrame.contentDocument;
      if (cd && cd.scrollingElement) cd.scrollingElement.scrollTop = scrolled;
    } catch (err) { /* 同源兜底 */ }
  }, {passive: true});
  ['fontSize', 'lineHeight', 'paraSpacing'].forEach(name => {
    const el = $(name);
    if (el) el.addEventListener('input', syncRuler);
  });
  syncRuler();
  applyView();

  /* ───────────── 生命周期 ───────────── */
  renderControls();
  refreshStart();
  renderChecks();
  renderPreview();
  syncEmpty();
  renderSteps();
  v2SyncBrief();
  v2Refresh();
  $$('copy').forEach(b => { b.disabled = true; });

  function loadDraft(markdown) {
    const input = $('input');
    clearTimeout(inputTimer);
    inputTimer = null;
    cancelAiStructure();
    input.value = markdown;
    useMarkdown(markdown, 'md', {structure: false});
    if (mobile.matches) showMobilePane('edit');
  }
  /* 账号就绪后按账号恢复草稿。loadAccount 每次可见性变化都会派发
     account-changed，loadDraftForOwner 内部用 draftOwner 挡住同账号重复加载。 */
  window.addEventListener('account-changed', loadDraftForOwner);

  /* 切回排版页时强制重建 iframe srcdoc。有些浏览器在 section hidden 期间
     会暂停甚至丢弃 iframe 文档，只切 hidden 会看到空白纸。只重渲染，不动
     blocks/skillHtml，用户正在写的内容一个字都不会丢。 */
  function refreshIfVisible() {
    if (root.hidden) return;
    renderPreview();
  }
  window.addEventListener('view-changed', event => {
    if (event.detail?.view === 'mp-format') refreshIfVisible();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshIfVisible();
  });

  window.MpFormat = {loadDraft, useMarkdown, useRichtext, renderPreview, _renderArticle: renderArticle,
    _parse: parseMarkdown, _fromRich: blocksFromRichtext, _toMd: blocksToMarkdown, _isSubhead: isSubhead, _structurePlain: structurePlain};
})();
