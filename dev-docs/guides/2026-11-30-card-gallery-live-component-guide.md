# 卡片形态与可编辑能力：活体组件挂载复刻指南

日期：2026-11-30
适用：把已用 UIForge 归档的站点，做成「卡片总览页 + 真实可编辑交互」的复刻件
实例：`workspace/bishuxiezuo/generate-gallery.mjs` → 归档内 `_gallery/cards.html`

## 一、先讲清结论（不然后面全是无用功）

**抓下来的卡片 HTML 是 React 渲染后的静态 DOM，它没有 fiber。往这堆 DOM 里注入站点脚本，永远挂不上事件。**

站点的事件来自组件树：`onClick` 是 `React.createElement` 时绑在 fiber 上的。静态快照只有「像」，没有「活」。

所以要可编辑，只有两条路：

| 方案 | 做法 | 结果 |
|------|------|------|
| 注入脚本到静态 DOM | 加载站点 JS，指望它接管已有 DOM | ❌ 无效（无 fiber，选择器命中了也没 handler） |
| **挂载真组件（本文方案）** | 用 `ReactDOM.createRoot` 把站点自己的组件渲染进容器 | ✅ 真事件、真逻辑、真样式 |

类比：静态快照像**拍下来的照片**，你能看到门把手，但不能转动它；挂载组件像**把同一个门把手装到你家门上**——零件是原件，装上去就能用。

## 二、前置条件：站点必须"导出组件"

这套方案的前提，是站点把组件挂到了 `window` 上。判断方法：

```bash
# 1) 有没有导出（关键）
grep -ho "window\.[A-Z][A-Za-z0-9_]* *= *[A-Z][A-Za-z0-9_]*" *.js | sort -u

# 2) 某个类名由谁渲染（定位组件）
grep -l "c-character-relationships" *.js

# 3) 组件是否"自管理编辑"（传 onSave 就会自己变可编辑）
grep -n "selfEditable" *.js
```

笔枢的实测结果：`selfEditable = typeof onSave === 'function'` —— 只要传 `onSave`，组件内部就自己渲染出「编辑」按钮并管理 `editing` 状态。这种组件最省事。

**没导出就换方案**：要么在站点源码里找可复用的构建产物（通常没有），要么退回到「我用原生 JS 重写编辑交互」并在页面上明确标注"非原站实现"。

## 三、复刻流程（可照抄）

```mermaid
flowchart TD
    A[抓取归档] --> B[定位组件与类名]
    B --> C[判断编辑模式]
    C --> D[装载脚本链]
    D --> E[准备真实数据]
    E --> F[挂载组件]
    F --> G[逐家族点击验证]
    G --> H[静态目录禁用交互]
```

### 步骤 1 抓取归档

需要三样东西进屋：

1. 卡片 HTML 片段（做静态目录用）
2. **组件源码 JS**（做活体挂载用）——注意要抓全，缺一个依赖整条链就崩（见坑 4）
3. 组件吃的**数据响应**（如角色详情 JSON），不然只能拿假数据渲染

### 步骤 2 定位组件

每个卡片家族通常对应一个导出组件。笔枢的对照表：

| 卡片家族 | 类名特征 | 组件 | 编辑模式 |
|----------|----------|------|----------|
| 标题正文（lead） | `.c-lead-text.cr-wbe.c-editable-surface` | `window.LeadText` | 自管理（`onSave`） |
| 标题正文（block） | `.c-titled-text` | `window.TitledTextBlock` | **受控**（`editing` + `children` + `actions`） |
| 角色身份卡 | `.c-character-header.cr-dp-head` | `window.CharacterProfileHeader` | 自管理 |
| 角色身份条 | `.c-character-identity-surface` | `window.CharacterIdentityMeta` | 自管理 |
| 角色关系卡 | `.c-character-relationships` | `window.CharacterRelationshipNetwork` | 自管理（`relationships` + `characterOptions`） |
| 信念生态卡 | `.ck-belief` | `window.CharacterBeliefCard` | 自管理 |
| 深化阅读卡 | `.ck-depth` | `window.CharacterDepthProfile` | 自管理（吃整个角色对象） |
| 角色声音卡 | `.ck-voice` | `window.CharacterVoiceProfile` | 自管理（吃 `voice` 子对象） |
| 结构化键值列表 | `.c-structured-list` | `window.StructuredList` / `LF_EDIT.StructuredEditor` | 自管理（`items` + `onSave`） |
| 关系图谱 | `.c-relationship-map` | `window.RelationshipMap` | **全受控**（`editing` / `onItemsChange` / `onFinish`），未接 |

定位命令：

```bash
# 组件签名（能直接看出要哪些 props）
awk '/^function CharacterProfileHeader\(/,/\) \{/' screens-shared.js | head -12
```

### 步骤 3 判断编辑模式（决定接线方式）

**模式 A：自管理**——传数据 + `onSave` 即可

```js
React.createElement(window.LeadText, {
  value: '一句话立意内容',
  editTitle: { zh: '一句话立意', en: 'One-line premise' },
  onSave: async v => { /* 回显或写接口 */ }
})
```

**模式 B：受控**——组件只负责"长什么样"，编辑态由外层给

```js
function TitledDemo() {
  const [editing, setEditing] = React.useState(false)
  const [text, setText] = React.useState('正文内容')
  const props = { head: '核心法则', text, editing, onEdit: () => setEditing(true) }
  if (editing) {
    props.children = React.createElement('textarea', {
      className: 'se-ta', rows: 3, value: text,
      onChange: e => setText(e.target.value)
    })
    props.actions = React.createElement(window.DoneActionButton, {
      onClick: () => { setEditing(false); /* 保存 */ }
    })
  }
  return React.createElement(window.TitledTextBlock, props)
}
```

判断依据：组件签名里出现 `editing` / `onEdit` / `onFinish` / `onItemsChange` → 受控，必须自己管状态。

### 步骤 4 装载脚本链（最容易翻车的一步）

做法：**照抄站点入口页的 `<script src>` 顺序，删掉唯一会自启动挂载的那一个。**

```bash
# 找出会自启动的文件（顶层调用 createRoot/render 的）
grep -ln "createRoot(" *.js      # 笔枢只有 app.js
```

```bash
# 取入口页脚本顺序
grep -o '<script src="[^"]*"' console.html | sed 's/<script src="//;s/"//'
```

笔枢实测：**27 个脚本**（react + react-dom + vendor + 各 core + screens-shared + character-* + rewrite-* + editable），排除 `app.js`。

三条硬规则：

1. **必须带 `?v=...` 原样复制**。站点同一路径有多个 `?v=` 变体（`site-context.js` 有 2 个），不带 query 会命中「多候选 → 歧义拒绝」，回放返回 599。
2. **相对路径别拼出 `//`**。`'..' + '/site-context.js'` 会得到 `//site-context.js`，浏览器当成协议相对 URL 去外网找，全部加载失败。
3. **顺序不能乱**。`editable.js` 依赖 `rewrite-diff.js`（提供 `LF_REWRITE_DIFF`）与 `rewrite-undo-core.js`（`LF_REWRITE_UNDO`），少一个就整段崩。

### 步骤 5 准备真实数据（构建时抽取）

不要手写假数据——真数据能暴露 props 结构错误。做法：生成器直接从归档里抽。

```js
const readEntry = re => {
  const idx = JSON.parse(readFileSync(`${ARCHIVE}/index.json`, 'utf8'))
  const hit = idx.entries.filter(e => new RegExp(re).test(e.url))[0]
  return hit ? JSON.parse(readFileSync(`${ARCHIVE}/files/${hit.file}`, 'utf8')) : null
}
const character = readEntry('characters/%E9%99%88%E7%83%AC')   // 真实角色响应
```

数据形状要点（笔枢实测）：

| 组件 | 吃什么 | 注意 |
|------|--------|------|
| `CharacterDepthProfile` | **整个角色对象** | 内部 `canonicalCharacterDepth()` 会自己挑 `deep_fear`/`secrets`/`traumas`/`contradictions`/`arc_description` |
| `CharacterVoiceProfile` | `character.voice` 子对象 | 内部 `canonicalCharacterVoice()` 认 `syntax_fingerprint`/`emotion_patterns` |
| `CharacterBeliefCard` | `character.beliefs` 子对象 | 传整个对象也能跑，但字段会挑错 |
| `CharacterRelationshipNetwork` | `relationships` 数组 + `characterName` + `characterOptions` | 关系对象是 `{target, type, note}` 形态 |

### 步骤 6 挂载

```js
function mount(id, Comp, props) {
  const host = document.getElementById(id)
  if (typeof Comp !== 'function') { host.textContent = '组件未就绪'; return }
  ReactDOM.createRoot(host).render(React.createElement(Comp, props))
}
```

### 步骤 7 逐家族点击验证（不能只看"渲染出来了"）

必须对**每个家族**都点一次它自己的编辑按钮，断言进入编辑态。验证维度：

```js
const st = {
  ta: host.querySelectorAll('textarea,.se-ta').length,   // 出现文本框
  inputs: host.querySelectorAll('input,select').length,  // 出现表单控件
  done: host.innerText.includes('完成'),                  // 出现完成按钮
  editing: /editing/.test(host.innerHTML)                // 容器进了编辑态类
}
const ok = st.ta > 0 || st.inputs > 0 || st.done
```

笔枢的实测基线（可当回归锚点）：

| 区域 | textarea | inputs |
|------|----------|--------|
| LeadText | 1 | 0 |
| TitledTextBlock | 1 | 0 |
| CharacterProfileHeader | 0 | 2 |
| CharacterIdentityMeta | 1 | 2 |
| CharacterRelationshipNetwork | 4 | 6 |
| CharacterBeliefCard | 2 | 3 |
| CharacterDepthProfile | 19 | 0 |
| CharacterVoiceProfile | 2 | 0 |
| StructuredList | 0 | 0（增删条目 + 完成） |

**每个家族要新开页面单独点**，否则前一个的编辑态会污染判断。

### 步骤 8 静态目录必须"物理上点不动"

同一个页面上既有活体演示又有静态快照时，用户一定先点先看到的那个。所以：

```css
#static-catalogue .c-content-action,
#static-catalogue button { pointer-events: none; opacity: .45; cursor: default; }
```

并且**活体区放页面顶部**。笔枢踩过：活按钮在 y≈6087、静态按钮在 y≈495，用户点了首屏那个死按钮，反馈"没有任何反应"。

## 四、坑清单（全部是实际踩过的）

| # | 现象 | 根因 | 处置 |
|---|------|------|------|
| 1 | 点「编辑」毫无反应 | 点的是静态快照的按钮 | 活体区上移 + 静态按钮 `pointer-events:none` |
| 2 | 所有脚本都没加载、globals 全 undefined | 路径拼出 `//site-context.js`，被当协议相对 URL | 用 `'..' + '/x'` 时先去重斜杠 |
| 3 | `GET /site-context.js` 返回 599 | 该路径有 2 个 `?v=` 变体，无 query 请求触发歧义拒绝 | 照抄入口页的 `?v=` 参数 |
| 4 | `Cannot destructure property 'RewriteDiff' of 'window.LF_REWRITE_DIFF'` | 脚本链缺 `rewrite-diff.js`；`editable.js` 一崩就整段不可用 | 按入口页顺序补齐；本文档初版曾误判为"归档缺文件"，实际是链条漏了 |
| 5 | 点击命中了工具栏按钮而不是编辑按钮 | `querySelector('a.edit, button')` 逗号列表按 **DOM 顺序**命中，不按选择器顺序 | 只用精确选择器 `.cr-wbe-edit, .c-content-action.edit` |
| 6 | 组件渲染了但编辑无效 | 受控组件被当成自管理组件用（只传了 `onSave`） | 签名里见到 `editing`/`onEdit` 就自己管状态 |
| 7 | `head` 传 `{zh,en}` 报 React #31 | 该 prop 期望 string（对象给 `L()` 处理的是别处） | 传字符串 |
| 8 | 保存后数据没进服务端 | 演示只做 `onSave` 回显，没接 `useResourceEditor` + adapter | 要真写接口需再接适配器（见下节） |

## 五、已知边界（别对外宣称超出这些）

1. **保存只回显**：演示的 `onSave` 只把值打到页面上，不 `PUT` 接口。要真写，需要接 `LF_EDIT.useResourceEditor` + 对应资源 adapter（如 `PUT /api/books/<id>/world/information`，body 含 `base_version` / `path` / `value`）。
2. **`RelationshipMap` 未接**：全受控（`editing`/`items`/`onItemsChange`/`onFinish`/`viewState`），需要一套独立状态接线。
3. **`?v=` 被写死在脚本链里**：站点换版本后要同步改，否则命中旧变体或 599。

## 六、换一个站点复刻的检查清单

- [ ] `grep window.X = X` 确认站点导出组件（不导出 → 换方案）
- [ ] `grep -l <卡片类名> *.js` 找到每家族的渲染文件
- [ ] `grep -ln "createRoot(" *.js` 找出自启动文件，装载时排除
- [ ] 抄入口页 `<script src>` 顺序与 `?v=` 参数
- [ ] 从归档 `index.json` + `files` 抽真实数据做 props
- [ ] `awk '/^function X\(/,/\) \{/'` 读 props 签名，区分自管理 / 受控
- [ ] 每个家族单独点一次编辑按钮，记录 textarea/inputs/完成 基线
- [ ] 静态目录按钮 `pointer-events:none`，活体区放顶部
- [ ] 页面明确写出「保存只回显」，不夸大

## 七、类比总结

| 概念 | 类比 |
|------|------|
| 静态 DOM 快照 | 门把手的照片：看得见，转不动 |
| 挂载真组件 | 把同一个门把手装到你家门上：零件是原件 |
| 脚本链顺序 | 装配顺序：轴承没装就先装外壳，整机转不起来 |
| `?v=` 参数 | 零件编号：同一位置有两个版本，不报编号就给你退回来（歧义拒绝） |
| 受控组件 | 半成品门锁：锁体给你了，钥匙（editing 状态）得你自己配 |
| 静态目录按钮禁用 | 展厅里给样品贴上"请勿触摸"，免得人以为坏了 |

## 八、引用

- React 18 `createRoot` 与组件挂载：https://react.dev/reference/react-dom/client/createRoot
- React 与静态 DOM 的关系（为何已有标记不会自动获得事件处理器）：https://react.dev/learn/adding-interactivity
- React 错误 #31（objects are not valid as a React child）：https://react.dev/errors/31
- 本仓库内实现：`workspace/bishuxiezuo/generate-gallery.mjs`、归档内 `_gallery/cards.html`
- 回放服务器与歧义拒绝行为：`.claude/skills/uiforge-site-clone/scripts/replay-serve-v2.mjs`（v2.7）
- 归档缺口与「重启 serve 才生效」等经验：`dev-docs/experience/uiforge-explore-misses-interaction-gated-views.md`
- portless 本地域名：https://github.com/vercel-labs/portless
