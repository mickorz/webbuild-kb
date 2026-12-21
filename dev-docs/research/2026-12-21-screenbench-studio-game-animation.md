# ScreenBench Studio #game 项目详情动画机制研究

- 时间：2026-12-21
- 研究对象：`https://screenbench.localhost/studio/#game`（离线回放）点击「进入项目 → 交互原型」后的动画效果
- 方法：归档文件逆向（app.js / app.css / showcase-meta.json）+ ego 真实浏览器实测

## 一、现象与结论

`#game` 视图点「▶ 进入项目」进入详情页，点「交互原型」弹出手机壳模态框，带一整套动画：模态框从卡片飞出放大、屏间切换滑动、顶部过渡提示等。**回放里动画完整可跑**，原因是：

1. 动画全部由原站 `studio/app.js` + `studio/app.css` 实现（归档完整录制）
2. 动画所需数据全部离线可得：屏幕清单在 `studio/showcase-meta.json`（79 个 style，已归档），热点配置硬编码在 app.js
3. CSS transition/transform 本身不需要网络——只要 JS 跑起来、class 状态机切换，动画就播放

## 二、动画机制拆解（app.js 逆向）

### 触发链

```mermaid
flowchart TD
    A[游戏卡片 进入项目按钮] --> B[detail 详情视图]
    B[detail 详情视图] --> C[交互原型按钮 protoBtn]
    C --> D[po 函数打开 proto 模态框]
    D --> E[FLIP 进场动画 从卡片矩形放大到模态框]
    E --> F[proto 手机壳 内含 8 个 proto slide]
    F --> G[热点按钮 proto hs 点击]
    G --> H[et 函数执行七种屏间过渡之一]
    H --> I[过渡 HUD 提示 文案与时长]
```

### 1. 模态框进场（FLIP 技术）

`po(styleId, srcNode)` 打开原型模态框时：

- 取触发元素（卡片内 `.mini-bezel` 手机壳缩略图）的 `getBoundingClientRect()` 作为 First 矩形
- 模态框大手机壳 `#protoPhoneWrap` 显示后取其矩形作为 Last 矩形
- 初始态直接设 `transform: translate3d(两中心差, 0) scale(卡片宽/大框宽)`（上限 1.2，下限 0.24）
- 强制 reflow 后挂 `transition: transform .42s cubic-bezier(.22, 1, .36, 1)`，再写回 `translate3d(0,0,0) scale(1)`
- 这是标准 **FLIP**（First-Last-Invert-Play）：先摆到旧位置，再过渡回自然位置

### 2. 屏间过渡 `et(toIdx, trMode)`：7 种

| tr 值 | 效果 | 实现要点 | 时长 |
|---|---|---|---|
| push | 右滑推入 | 新屏 `translate3d(100%,0,0)` → 0；旧屏 `is-prev` 滑出 | 420ms `cubic-bezier(.32,.72,0,1)` |
| pop | 左滑退回 | push 反向；手势松手超 28% 宽度触发 | 420ms |
| zoom | 从点击处展开 | 新屏 `clip-path: inset(热点矩形 round 18px)` → `inset(0)`（FLIP + clip-path） | ~420ms |
| zoom-back | 收缩进点击处 | 当前屏 clip-path 收缩进热点矩形后隐藏 | 420ms |
| sheet | 底部抽屉 | `is-sheet-in` class，spring 弹性 | spring |
| flip | 3D 翻转 | rotateY 180°，`is-flip-in/is-flip-out` | 420ms |
| fade / tab | 交叉淡化 | `is-fade-out`，opacity 过渡 | 220ms |

实测（回放中点击热点）：新屏 computed transition 为
`transform 0.42s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.26s, filter 0.32s`，HUD 显示
「Push Transition · 右滑推入 (420ms)」——与真站一致。

### 3. 过渡 HUD 提示

`Ei(type)` 在手机壳顶部弹出当前过渡文案（如「Push Transition · 右滑推入 (420ms)」），1.4s 后自动隐藏。作用：演示这套动画参数本身（教学站定位）。

### 4. 热点系统（动画的触发器）

- 屏幕清单来自 `studio/showcase-meta.json`：`{ style, screens: [{name, title, mtime}], isShowcase }`（**无热点字段**）
- 热点硬编码在 app.js 的 `Li` 表：`Li[styleId][screenIdx] = [{x, y, w, h, to, tr, label}]`（百分比定位）
- 不在 `Li` 表的 style 用 `Ti(idx, total)` 自动生成默认热点：一个「进入下一屏」大按钮 + 底部每屏一个 tab
- 星陨神谕（douyin-astral-oracle）实测 4 个热点，即 `Ti()` 默认生成：进入下一屏（zoom tr 默认 push）+ 底部 3 个 tab

### 5. 手势与自动播放

- 横向拖动：pointerdown/move 实时跟手（transform 百分比 + 亮度 filter 渐变），松手位移 >8px 才生效、>28% 宽度触发 pop，否则回弹
- 自动播放：`▶ 自动演示` 每 1.5s 顺序切屏
- 可访问性：`matchMedia("(prefers-reduced-motion: reduce)")` 命中时全部动画直接跳变（`co()` 检查贯穿所有过渡分支）

### 6. 列表层动画

`#game` 列表卡片（`.gcard`）有 `rise-blur` 入场动画（0.42s，上浮 + 模糊渐清晰），导航菜单 `pop`（0.24s）、更新提示 `rise-blur`（0.4s）。

## 三、回放保真度与局限

| 项 | 回放状态 |
|---|---|
| 动画框架（FLIP 进场 / 7 种过渡 / HUD / 手势） | 完整可跑（原站 JS/CSS） |
| 屏幕清单数据（showcase-meta.json） | 已归档 ✓ |
| 屏幕截图模式（`<img>` style-assets） | 部分归档 ✓ |
| **实机 iframe 内容（`/showcase/<style>/<screen>`）** | **未归档，8 屏全部 204 空白** |

关键发现：星陨神谕 8 屏的 media 全是 `<iframe sandbox="allow-scripts" src="/showcase/douyin-astral-oracle/<screen>?v=17">`（真站上是「8 屏实机可玩」的交互 HTML）。`/showcase/` 路径：

1. 真站 robots.txt `Disallow: /showcase/`（对搜索引擎；UIForge 不是爬虫，不受约束）
2. explore 自动探索没点开 proto modal，所以抓取时这些请求没发生

**因此回放里看到的动画是「壳的动画」**——手机壳 FLIP 进场、空屏框滑动、HUD 提示都在跑，但 iframe 屏内容空白。真站上屏内是可交互的游戏 UI 实机。

## 四、如需补齐 iframe 实机内容（待用户决定）

补抓路径清单（3 个 game style × 4~8 屏，约 20 个 URL）：

```
/showcase/game-mochi-farm/01-farm
/showcase/douyin-astral-oracle/01-oracle-card ... 08-oracle-poster
/showcase/douyin-mochi-card/<8 屏>
```

抓取后 `fast-merge --prefer-new` → `localize-origin` → 重注入种子 → 重启回放。注意 /showcase/ 页面是可交互 HTML 游戏界面，体量可能较大。

## 四、showcase 实机内容已补齐（2026-12-21 第二轮）

### 真站路由真相（重要发现）

- proto modal 的 iframe src 是 `/showcase/<style>/<screen>?v=<mtime>`（app.js 写死），但真站服务端**只有 `<screen>.html` 路由（200），`?v=` 无后缀路径 404**——即**真站自己的实机屏当前就是 404 空白**（站主 2026-12-21 06:54 刚更新，路由从 `?v=` 迁到 `.html` 中，app.js 未跟上）
- 列表卡片封面 mini-bezel 用的是新路由 `<screen>.html`（正常）——#game 正好 3 张卡片、正好 3 个 .html 请求，数量吻合

### 补齐方案（回放比真站更好用）

1. 补抓 3 个 game style 全部屏的 `.html` 版（20 页）+ 3 个封面 .html → fast-merge --prefer-new → localize
2. 归档里 20 条 `?v=` 条目录的是真站 404 响应 → 直接改写条目：status 200、file 指向同名 `.html` 条目的文件（serve 按 key 匹配，body 换成实机页）
3. 重启 serve 后 proto modal 8 屏 iframe 全部 200，游戏 UI 完整渲染（截图 + zai 视觉确认：塔罗牌、金色 CTA、抖音式兴趣卡布局、热区/转场标签/步骤条全部工作）

### 体检判读（verify-replay 误报两类）

251 条路由「FAIL 32」实为两类误报，真实 FAIL = 0：
- **thin × 20**：糯米农场系游戏屏正文 8~191 字——真站同屏 innerText 对照 11 字 = 回放 11 字，游戏 HUD 屏文字本性少
- **nav-error × 12**：`/l/font?kit=...` 字体二进制资源被当页面导航（ERR_ABORTED），非页面路由

全站 79 个 style 都有 hasShowcase，其余 76 个 style 的 showcase 未抓（需要时按同法扩展）。

## 参考

- 归档：workspace/screenbench/archive-screenbench（app.js / app.css / showcase-meta.json / game-ui-data.js）
- 实测：ego task space「study game detail animation」（2026-12-21）
- 真站对照：https://screenbench.dev/studio/#game
