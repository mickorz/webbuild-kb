# 多 AI 光标线框开场动画（Swarm Intro）实现指南

- 时间：2026-12-21
- 适用场景：其他项目想实现 ScreenBench Studio 那种「多个 AI 工具光标（Claude/Codex/Figma 等）+ 组件线框逐个绘制」的开场演示动画
- 可运行示例：dev-examples/swarm-intro-demo/index.html（单文件 ~430 行、零依赖，对 swarm-intro.js 逆向后的 1:1 复刻，浏览器直接打开，`?selftest` 跑自检）

## 一、结论：ScreenBench 没有用任何第三方库

对归档 `studio/swarm-intro.js`（26KB 单文件）的依赖分析：

| 检查项 | 结果 |
|---|---|
| import / require 外部引用 | 0 处 |
| 动画驱动 | 原生 requestAnimationFrame（4 处）+ cancelAnimationFrame |
| 线框绘制 | 原生 SVG（createElementNS + rect） |
| 光标/参考线/标注 | 原生 DOM（createElement） |
| 缓动函数 | 手写数学公式：easeOutCubic `1-(1-t)^3`、easeInOutCubic、clamp |
| 状态持久化 | sessionStorage（seen 标记） |

全部是浏览器原生能力，26KB 自包含。这类效果完全不需要动画库。

## 二、完全复刻版：逆向后的真实编排（demo 已 1:1 还原）

原站效果的完整架构（demo 已全部实现）：

### 视觉架构（Shadow DOM 层，demo 简化为普通 div + 同名 class）

```mermaid
flowchart TD
    A[swarm host 固定覆盖 stage] --> B[veil 点阵画布遮罩 SVG mask]
    A --> C[Figma 风格标尺 从边缘滑入 每100px刻度]
    A --> D[红色对齐参考线 相同行与首屏左缘]
    A --> E[box layer 蓝色拖框 四角手柄 尺寸标签 图层名]
    A --> F[cursor layer 五个命名光标]
    A --> G[skip 胶囊 Esc 跳过]
```

- **遮罩挖洞机制**：整个 stage 盖一层点阵画布 veil（SVG pattern 24px 点阵 + 底色），SVG mask 里每个屏对应一个黑色 rect（height 从 0 递增）——黑=挖空露出真实页面。每个屏的洞分三段挖：主框完成挖 8% → 屏内组件按 `bandEnd` 逐段推进 → 最后一个组件完成挖满 100%（该屏完全显现）。挖洞动画 220ms easeOutCubic、只增不减
- **演示对象**：详情视图 `#rail .phone` 的每块手机屏（最多 8 个，过滤 40x40 以下与视口外），坐标相对 stage；每屏有 `.device/.bezel/.cap(.num+.ttl)` 结构

### 事件调度（速度差异的来源，常量 1:1）

| 事件 | 移动时长 | 执行时长 | 说明 |
|---|---|---|---|
| 屏主框 drag | 115ms | 210ms | 光标飞到屏左上角，框从 3px 拖大到全屏，光标钉在右下角跟随 |
| cap 打字 type | 80ms | 185ms | 另一光标飞到标题区，type-ghost 逐字显示 + 闪烁 caret，光标跟在文字尾 |
| 屏内组件 box | 72ms | 128ms | 内部线框框（wire 类型：list/text/media/card/pill/pills 决定框内示意内容） |
| 分隔线 pen | 60ms | 95ms | 线段按角度从 0 长到全长，两端白点圆帽 |

- **5 光标并行**：每光标一个时间游标 `C[270,285,300,275,315]`，用完即推进（+移动+执行+16ms）——一个光标拖 A 框时另一个已在画 B；屏序 l 用主光标 `l%5`、打字/交替用 `(l+2)%5`，屏内组件按奇偶在主次光标间轮换
- **波次公式**：第 l 屏主框 `start = max(C[c], 280 + floor(l/5)*680 + (l%5)*45)`——第一波内每屏错峰 45ms，跨波 +680ms
- **移动轨迹**：easeInOutCubic 插值 + `sin(进度×π)×-14` 正弦上抛弧线；拖框/画线/打字进度用 easeOutCubic
- **收尾**：总时长 `clamp(max(事件结束)+340, 2800, 4800)`；空闲光标开场绕舞台中心椭圆盘旋（72x48 半径，5.2 rad/s，仅前 260ms），te 之后向最近角落飞出淡出；veil 加 is-clear 淡出 440ms 后整层移除；Esc/胶囊随时跳过

### 屏内线框坐标表（Ce，相对 bezel 比例坐标）

- 桌面视图（dashboard/game/web/datascreen 共用一套 5 组件：Top HUD / Panel L / Viewport / Panel R / Dock）
- 移动视图按 `序号%4` 轮换 4 套布局（每套 6~8 个组件：Island/Nav/Hero/Tile/Tab Bar 等，含 label 与 wire 类型）
- `.dim` 尺寸标签实时显示「设计尺寸 × 进度」（bezel 到设计画布的换算比：如 mobile 390x844）

## 三、旧版简化说明（已被完全复刻版替代）

```mermaid
flowchart TD
    A[进入详情页] --> B[发 sb detail ready 事件]
    B --> C{sessionStorage seen 标记}
    C -- 本次会话没看过 --> D[按视图类型生成组件线框数据]
    D --> E[rAF 时间轴 线框逐个绘制]
    E --> F[命名光标沿缓动曲线移动到组件]
    F --> G[点击脉冲 选择框 测量标注]
    G --> H[写入 seen 标记 下次不播]
    I[重播按钮] --> J[强制重播 API 无视 seen]
```

类比：这就像舞台剧的「技术彩排解说」——舞台（目标 UI）已经搭好，5 位演员（AI 光标）按剧本（时间轴）依次上台，用激光笔（线框）指给观众看每个布景（组件）是怎么搭的；每个观众（浏览器会话）只完整看一遍首演，之后想看可以点「返场」（强制重播）。

### 零件 1：线框层（框）

- 按视图类型声明组件布局数据（ScreenBench 为每种视图写了线框表：dashboard 1280x946、game 1280x720、web 1280x860 等，每个组件是 `{kind:"box"|"line", x,y,w,h, label, wire:"list"|"text"}` 的相对坐标）
- 播放时用 `createElementNS("http://www.w3.org/2000/svg", "rect")` 生成矩形，rAF 逐帧递增高度（`{el, curH:0, fullH}`）实现「从上往下描线展开」
- 简化替代：普通 div + border + CSS 动画（opacity/scale 渐入）即可达到 80% 观感

### 零件 2：命名光标（小鼠标）

- 一个 div：CSS 三角箭头（border 技巧）+ 圆角名字标签（背景色 = 工具品牌色：Claude #D97757 / Cursor #18181B / Codex #10A37F / Figma #0D99FF / MCP #8B5CF6）
- 移动 = rAF 对 left/top（或 transform）做缓动插值，起点到目标组件中心（`getBoundingClientRect()` 取矩形）
- 点击效果：光标处放一个圆环，加 class 触发一次 scale+fade 动画（重启前 `void offsetWidth` 强制 reflow）

### 零件 3：时间轴编排

- 声明式数据：`[{光标, 移动目标, 动作(draw/click/select)}...]`，按顺序 await 执行
- Promise 化 tween（rAF + 缓动）让「移动/绘制/等待」可以自由组合：`await Promise.all([moveCursor(...), showWire(...)])`
- ScreenBench 用 rAF 主循环 + 帧计数驱动整段编排（`__replaySwarmIntro` / `__stopSwarmIntro` 两个 API 支持重播与停止）

### 零件 4：只播一次 + 强制重播

- `sessionStorage["<前缀>_seen_v2"]` 存「已看过」的 id 集合（JSON 数组）——sessionStorage 按标签页隔离，比 localStorage 更适合「本会话只播一次」
- 暴露全局 API：`window.__replaySwarmIntro()`（无视 seen 强制重播）、`__stopSwarmIntro()`
- ScreenBench 还在详情视图放了重播按钮（`#swarmReplayBtn`），并监听自定义事件 `sb:detail-ready` 接收详情数据启动

## 三、集成到其他项目的最小三步

1. **标记目标组件**：给想被演示的元素加 `data-swarm-id="组件名"`
2. **写时间轴**：声明式数组——哪个光标、飞到哪个组件、做什么动作（draw 线框 / click 点击 / select 框选）
3. **挂触发点**：页面进入目标视图时调 `playSwarm()`；想提供重播入口就加一个按钮调 `playSwarm({force:true})`

完整可拷贝代码见 dev-examples/swarm-intro-demo/index.html（约 230 行，含 `?selftest` 自检：播放、清理、seen 写入三项断言）。

## 四、细节与降级清单（对齐 ScreenBench 的做法）

| 细节 | 做法 | 为什么 |
|---|---|---|
| 每会话只播一次 | sessionStorage seen 集合，按 style/页面 id 记录 | 开场演示重复看会烦；按标签页隔离避免「永远不再见」 |
| 强制重播 | 全局 API + 按钮 | 演示/教学场景需要随时重看 |
| 停止 API | cancelAnimationFrame + 移除层 + 移除事件监听 | 用户中途切视图不能残留动画层 |
| 暗色主题 | 光标色有 darkColor 变体（Cursor 黑底用浅色） | 品牌色在暗背景不可见 |
| 减少动态效果 | `matchMedia("(prefers-reduced-motion: reduce)")` 时跳过整个编排 | 无障碍 |
| 语言 | 标签文案按 `ab-lang`/documentElement.lang 切换 | 中英双语站 |
| 视图适配 | 每种视图一套线框坐标表（相对比例，按画布尺寸换算） | 布局随视口缩放不乱 |

## 五、常见坑（本次研究中实测踩过）

1. **动画只播一次不是坏了**：seen 标记生效，重复进出同一页面不会自动重播——排查前先查 sessionStorage
2. **display:none 子树里动画不播**：多视图容器（一个隐藏一个显示）下，querySelector 拿到的元素可能在隐藏视图里，对它做动画/重置都无效——先 `checkVisibility()` 过滤
3. **测量动画别用轮询 getAnimations()**：0.4s 的动画两次轮询间隔就播完了，会误判「没播」；用 document 级 `animationstart` 事件计数（需在导航前注入才不漏）

## 引用说明

- 反向工程来源：workspace/screenbench/archive-screenbench/files/screenbench.dev/studio/swarm-intro.js（26KB，零依赖分析）、app.js（swarmReplayBtn/sb:detail-ready 触发链）
- 关联研究：dev-docs/research/2026-12-21-screenbench-stagger-rise-blur-animation.md（swarm 触发机制、seen 标记、重播 API）、2026-12-21-screenbench-studio-game-animation.md（交互原型 FLIP 过渡）
- 可运行示例：dev-examples/swarm-intro-demo/index.html
- MDN 参考知识：requestAnimationFrame、SVG createElementNS、sessionStorage、CSS animation fill-mode、prefers-reduced-motion
