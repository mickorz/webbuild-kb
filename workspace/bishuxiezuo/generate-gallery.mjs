// 读取 cards.json，按卡片家族分组成展示页（cards.html）
import { readFileSync, writeFileSync } from 'node:fs'

const DIR = './archive-bishu/files/_gallery'
const items = JSON.parse(readFileSync(`${DIR}/cards.json`, 'utf8'))
// 真实站点数据（构建时从同归档的 index.json + files 抽取），作为真组件演示的 props 来源。
// 不依赖额外中间文件：归档本身是唯一事实源，重新采集后自动跟着变。
const ARCHIVE = `${DIR}/../..`
const CARD_DATA = (() => {
  const readEntry = re => {
    try {
      const idx = JSON.parse(readFileSync(`${ARCHIVE}/index.json`, 'utf8'))
      const hit = idx.entries.filter(e => new RegExp(re).test(e.url))[0]
      return hit ? JSON.parse(readFileSync(`${ARCHIVE}/files/${hit.file}`, 'utf8')) : null
    } catch { return null }
  }
  const character = readEntry('characters/%E9%99%88%E7%83%AC') || { name: '示例角色' }
  const list = readEntry('/api/books/[0-9a-f-]+/characters$')
  const world = readEntry('/api/books/[0-9a-f-]+/world$')
  return {
    character,
    characterNames: (Array.isArray(list) ? list : []).map(c => c.name).slice(0, 6),
    worldDims: world && world.dimensions ? Object.fromEntries(Object.entries(world.dimensions).slice(0, 2)) : {},
    relationships: (character && Array.isArray(character.relationships)) ? character.relationships : [
      { target: '红绡', type: '盟友', note: '共享记忆库密钥' },
      { target: '鬼医', type: '敌对', note: '夺走其兄长遗物' }
    ]
  }
})()
const DATA_JS = 'window.__CARD_DATA = ' + JSON.stringify(CARD_DATA) + ';'

// 类名 → 家族 / 中文名
const FAMILY = [
  { key: 'c-structured-list', family: '结构化键值列表', name: v => v.includes('kv') ? (v.includes('layout-grid') ? '键值 · 网格（列数自适应）' : '键值 · 单列堆叠') : (v.includes('editing') ? '列表 · 编辑中' : '列表 · 堆叠可增删'), note: '最常用于角色/世界观的结构化字段' },
  { key: 'c-titled-text', family: '标题正文', name: v => v.includes('c-content-toolbar-owner') ? '带工具条 · 可编辑' : '纯展示 · 无工具条', note: '小标题 + 段落正文' },
  { key: 'c-character-identity-surface', family: '角色身份卡', name: () => '姓名 + 身份 + 基本信息条', note: '角色表头部（头像图未随镜像抓取，属离线预期）' },
  { key: 'c-character-relationships', family: '角色关系卡', name: () => '关系列表', note: '关系网络 · 敌对/盟友' },
  { key: 'ck-depth', family: '深化阅读卡', name: () => 'col 深层维度 · 可展开', note: 'card-reading 阅读模式' },
  { key: 'ck-voice', family: '角色声音卡', name: () => '台词/语气 · 可展开', note: 'card-reading 阅读模式' },
  { key: 'ck-belief', family: '信念生态卡', name: () => '信念与动机', note: '角色深层维度' },
  { key: 'c-relationship-map', family: '关系图谱', name: () => '图形化节点图', note: '势力/人物关系可视化' },
]

const classify = it => {
  const hit = FAMILY.find(f => it.clsKey.includes(f.key))
  if (!hit) return { family: '其他', name: it.clsKey.split(' ').filter(c => /^c-|^ck-|^cr-/.test(c)).slice(-1)[0] || it.bodyKind, note: '' }
  return { family: hit.family, name: hit.name(it.clsKey), note: hit.note }
}

const enriched = items.map(it => ({ ...it, ...classify(it) }))

// 分组（保持首次出现顺序）
const groups = []
for (const it of enriched) {
  let g = groups.find(x => x.family === it.family)
  if (!g) { g = { family: it.family, note: it.note, items: [] }; groups.push(g) }
  g.items.push(it)
}

const nav = groups.map((g, i) => `<a href="#g${i + 1}">${g.family} <b>${g.items.length}</b></a>`).join('\n')

const body = groups.map((g, gi) => `
<h2 class="g-family" id="g${gi + 1}">${g.family} <span class="g-count">${g.items.length} 种</span>${g.note ? `<em>${g.note}</em>` : ''}</h2>
${g.items.map(it => `
  <section class="g-item">
    <div class="g-meta">
      <span class="g-name">${it.name}</span>
      ${it.editable ? '<span class="g-tag g-edit">编辑中样式</span>' : '<span class="g-tag">只读态样式</span>'}
      ${it.actions.includes('primary') ? '<span class="g-tag g-edit">含 完成/AI 改写</span>' : ''}
      <span class="g-screen">${it.screen}</span>
    </div>
    <details class="g-cls"><summary>类名</summary><code>${it.clsKey}</code></details>
    <div class="g-preview">${it.html}</div>
  </section>`).join('\n')}
`).join('\n')

// ---- 真组件交互区：加载站点自身脚本链（除 app.js，它自启动挂载）----
const SCRIPTS = [
  ['/site-context.js', 'v=20261127_5e81'],
  ['/console/random-uuid-fallback.js', 'v=20261127_5e81'],
  ['/site/page-transition.js', 'v=20261127_5e81'],
  ['/console/vendor/react.production.min.js', ''],
  ['/console/vendor/react-dom.production.min.js', ''],
  ['/console/vendor/admin-components.js', 'v=20261127_5e81'],
  ['/console/vendor/mobile-kit.js', 'v=20261127_5e81'],
  ['/console/admin-ui-primitives.js', 'v=20261127_5e81'],
  ['/console/admin-data-table.js', 'v=20261127_5e81'],
  ['/console/data-console.js', 'v=20261127_5e81'],
  ['/console/portal-cache-core.js', 'v=20261127_5e81'],
  ['/console/book-data-volume-core.js', 'v=20261127_5e81'],
  ['/console/custom-settings-bridge.js', 'v=20261127_5e81'],
  ['/console/api-bridge.js', 'v=20261127_5e81'],
  ['/console/lf-error-dialog.js', 'v=20261127_5e81'],
  ['/console/lf-avatar.js', 'v=20261127_5e81'],
  ['/console/creation-layout.js', 'v=20261127_5e81'],
  ['/console/detail-tools.js', 'v=20261127_5e81'],
  ['/console/screens-shared.js', 'v=20261127_5e81'],
  ['/console/rewrite-diff-core.js', 'v=20261127_5e81'],
  ['/console/rewrite-diff.js', 'v=20261127_5e81'],
  ['/console/rewrite-undo-core.js', 'v=20261127_5e81'],
  ['/console/character-depth.js', 'v=20261127_5e81'],
  ['/console/character-voice.js', 'v=20261127_5e81'],
  ['/console/relationship-map.js', 'v=20261127_5e81'],
  ['/console/field-capabilities-core.js', 'v=20261127_5e81'],
  ['/console/editable.js', 'v=20261127_5e81']
]
// 页面在 /_gallery/ 下：../<去首斜杠的路径>
const NL = String.fromCharCode(10)
const scriptTags = SCRIPTS.map(([p, q]) => `<script src="..${p}${q ? '?' + q : ''}"></script>`).join(NL)
const liveHtml = `
<h2 class="g-family" id="live">真组件交互区 <span class="g-count">8 个家族 · 可编辑</span><em>加载站点自身 React 组件并挂载渲染；点「编辑」走原站逻辑（保存只回显，不写服务端）</em></h2>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">标题正文 · LeadText</span><span class="g-tag">.c-lead-text.cr-wbe.c-editable-surface</span><span class="g-live-hint">点「编辑」→ 就地文本框 →「完成」</span></div>
  <div id="live-lead"></div><div class="g-live-out" data-out="lead">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">标题正文 · TitledTextBlock</span><span class="g-tag">小标题 + 正文</span></div>
  <div id="live-titled"></div><div class="g-live-out" data-out="titled">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">角色身份卡 · CharacterProfileHeader</span><span class="g-tag">.c-character-header.cr-dp-head</span></div>
  <div id="live-profile"></div><div class="g-live-out" data-out="profile">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">角色身份 · CharacterIdentityMeta</span><span class="g-tag">基本信息条</span></div>
  <div id="live-identity"></div><div class="g-live-out" data-out="identity">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">角色关系卡 · CharacterRelationshipNetwork</span><span class="g-tag">.c-character-relationships</span></div>
  <div id="live-relations"></div><div class="g-live-out" data-out="relations">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">信念生态卡 · CharacterBeliefCard</span><span class="g-tag">.ck-belief</span></div>
  <div id="live-belief"></div><div class="g-live-out" data-out="belief">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">深化阅读卡 · CharacterDepthProfile</span><span class="g-tag">.ck-depth</span></div>
  <div id="live-depth"></div><div class="g-live-out" data-out="depth">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">角色声音卡 · CharacterVoiceProfile</span><span class="g-tag">.ck-voice</span></div>
  <div id="live-voice"></div><div class="g-live-out" data-out="voice">（未保存）</div>
</section>
<section class="g-item g-live">
  <div class="g-live-bar"><span class="g-tag g-edit">结构化键值列表 · StructuredList</span><span class="g-tag">.c-structured-list</span></div>
  <div id="live-structured"></div><div class="g-live-out" data-out="structured">（未保存）</div>
</section>
${scriptTags}
<script>${DATA_JS}</script>
<script>
(function () {
  var D = window.__CARD_DATA || {}
  function echo(key) { return function (v) { var n = document.querySelector('[data-out="' + key + '"]'); if (n) n.textContent = '已保存（本地回显）：' + (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 120) } }
  function mount(id, Comp, props) {
    var host = document.getElementById(id)
    if (!host) return
    if (typeof Comp !== 'function') { host.textContent = '组件未就绪（' + id + '）'; return }
    try { ReactDOM.createRoot(host).render(React.createElement(Comp, props)) }
    catch (e) { host.textContent = '挂载失败：' + String(e).slice(0, 120) }
  }
  var ch = D.character || {}
  mount('live-lead', window.LeadText, { value: '真相需付费存储，谎言在断层中增殖，唯有石碑低语穿透迷雾。', editTitle: { zh: '一句话立意', en: 'One-line premise' }, onSave: echo('lead') })
  // TitledTextBlock 是受控的：编辑态由外层传 children(textarea) + actions(完成)，与原站用法一致
  function TitledDemo() {
    var st = React.useState(false), editing = st[0], setEditing = st[1]
    var tt = React.useState('以忆质为薪，燃人格之火；记忆枯竭即生命终结，空壳沦为现实尘埃。'), text = tt[0], setText = tt[1]
    var props = {
      head: '核心法则',
      text: text,
      editing: editing,
      onEdit: function () { setEditing(true) }
    }
    if (editing) {
      props.children = React.createElement('textarea', {
        className: 'se-ta', rows: 3, value: text,
        onChange: function (e) { setText(e.target.value) }
      })
      props.actions = React.createElement(window.DoneActionButton, {
        onClick: function () { setEditing(false); echo('titled')(text) }
      })
    }
    return React.createElement(window.TitledTextBlock, props)
  }
  mount('live-titled', TitledDemo, {})
  mount('live-profile', window.CharacterProfileHeader, { value: ch, onSave: echo('profile') })
  mount('live-identity', window.CharacterIdentityMeta, { value: ch, onSave: echo('identity') })
  mount('live-relations', window.CharacterRelationshipNetwork, { characterName: ch.name, relationships: D.relationships || [], characterOptions: D.characterNames || [], onSave: echo('relations') })
  mount('live-belief', window.CharacterBeliefCard, { value: ch.beliefs || {}, onSave: echo('belief') })
  mount('live-depth', window.CharacterDepthProfile, { value: ch, onSave: echo('depth') })
  mount('live-voice', window.CharacterVoiceProfile, { value: ch.voice || {}, onSave: echo('voice') })
  mount('live-structured', window.StructuredList, { mode: 'list', layout: 'stack', items: [{ key: '外貌', value: '灰白瞳孔，指节有灼痕' }, { key: '随身物', value: '断碑楔子' }], addLabel: '新增条目', editTitle: '基本信息', onSave: echo('structured') })
})();
</script>
`


const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light" data-site="cn">
<head>
<meta charset="UTF-8">
<title>内容卡片形态总览 · ${items.length} 种</title>
<link rel="stylesheet" href="../console/console.css">
<style>
  body { background: #f6f3ec; margin: 0; padding: 40px 56px 90px; font-family: system-ui, -apple-system, "Noto Sans SC", sans-serif; }
  .g-head h1 { font-size: 27px; margin: 0 0 10px; }
  .g-head p { color: #6b6558; margin: 0 0 22px; font-size: 13.5px; line-height: 1.75; max-width: 900px; }
  .g-nav { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 34px; }
  .g-nav a { font-size: 12.5px; padding: 6px 12px; border: 1px solid #d9d3c4; border-radius: 999px; color: #4a4436; text-decoration: none; background: #fffdf8; }
  .g-note-static { border-left: 3px solid #c9a227; padding: 10px 14px; background: #fdf8e7; border-radius: 0 8px 8px 0; }
  .g-note-static a { color: #8a6d1f; }
  .g-nav a:hover { border-color: #b8863b; color: #8a5f1d; }
  .g-nav b { color: #b8863b; }
  .g-live-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
  .g-live-hint { font-size: 12px; color: #6b6558; }
  .g-live-out { margin-top: 10px; font-size: 12.5px; color: #6b6558; font-family: ui-monospace, Consolas, monospace; }
  .g-live-demo { background: #fffdf8; border: 1px solid #e6dfd0; border-radius: 12px; padding: 18px 20px; }
  .g-family { font-size: 17px; margin: 44px 0 6px; padding-bottom: 8px; border-bottom: 1px solid #e2dbcb; scroll-margin-top: 20px; }
  .g-count { font-size: 12px; color: #b8863b; font-weight: 500; margin-left: 6px; }
  .g-family em { display: block; font-size: 12px; color: #9a9280; font-style: normal; margin-top: 6px; font-weight: 400; }
  .g-item { margin: 22px 0 0; }
  /* 静态快照区：卡片上的操作按钮只是被截下来的标记，禁用交互避免误点 */
  #static-catalogue .c-content-action,
  #static-catalogue .c-content-toolbar button,
  #static-catalogue button { pointer-events: none; opacity: .45; cursor: default; }
  #static-catalogue::before { content: "↓ 以下为静态形态目录（按钮已禁用；可交互演示在上方）"; display: block; margin: 46px 0 4px; padding: 10px 14px; font-size: 12.5px; color: #6b6558; background: #f1ece0; border-radius: 8px; }
  .g-meta { display: flex; align-items: center; gap: 9px; font-size: 12.5px; color: #6b6558; margin-bottom: 8px; flex-wrap: wrap; }
  .g-name { font-weight: 600; color: #3f3a2e; }
  .g-tag { background: #eef1ea; color: #4e5a44; padding: 2px 8px; border-radius: 4px; font-size: 11.5px; }
  .g-edit { background: #f6ecdb; color: #8a5f1d; }
  .g-screen { margin-left: auto; color: #a9a190; font-size: 11.5px; }
  .g-cls { margin-bottom: 10px; }
  .g-cls summary { cursor: pointer; font-size: 11.5px; color: #8d8574; }
  .g-cls code { display: block; margin-top: 6px; font-size: 11.5px; color: #6b6558; background: #f1ece0; padding: 8px 10px; border-radius: 6px; line-height: 1.7; word-break: break-all; }
  .g-preview { border: 1px dashed #d9d3c4; border-radius: 10px; padding: 18px; background: #fffdf8; }
  .g-preview > * { margin-top: 0 !important; }
</style>
</head>
<body>
<div class="g-head">
  <h1>内容卡片形态总览</h1>
  <p>离线回放镜像中共复刻 <strong>${items.length}</strong> 种内容卡片形态，归为 <strong>${groups.length}</strong> 个家族。判定依据是「完整类名组合 + 工具条动作集合」；下方每张卡片都是从回放 DOM 里取出的真实 HTML，样式直接引用镜像内的 <code>console.css</code>。</p>
  <p class="g-note-static"><strong>最上面「真组件交互区」是<b>可点</b>的：8 个卡片家族各有一个演示，加载站点自己的 React 组件并用归档里的真实数据挂载，点「编辑」走原站真实逻辑（保存只本地回显）。下面的形态目录是<b>静态</b>快照——按钮已置灰禁用。</strong>完整业务流程请到回放页操作：进入 <a href="../console/console.html">创作控制台</a> → 打开一本书 → 侧栏「世界」→「重新编辑世界观」→「进入编辑」→ 点某个区块的「编辑」，会就地变成可编辑文本框并出现「完成」。</p>
</div>
<div class="g-nav">${nav}</div>
${liveHtml}
<div id="static-catalogue">
${body}
${liveHtml}
</div><!-- /static-catalogue -->
</body>
</html>`

writeFileSync(`${DIR}/cards.html`, html)
console.log(`已生成展示页：${items.length} 种 / ${groups.length} 个家族`)
groups.forEach(g => console.log(`  ${g.family}: ${g.items.length} 种 —— ${g.items.map(i => i.name).join('、')}`))
