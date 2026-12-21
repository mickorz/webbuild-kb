# ScreenBench 列表「逐个浮现」动画（rise-blur stagger）实现分析

- 时间：2026-12-21
- 研究对象：`https://screenbench.localhost/studio/`（离线回放）与真站一致的卡片列表逐个浮现动画
- 方法：归档 CSS/JS 逆向 + ego 真实浏览器 CDP `animationstart` 事件精确测量（导航前注入，零遗漏）

## 一、现象

打开 `/studio/#game`（或任一设计系统列表视图）时，56 张卡片不是同时出现，而是**从下往上带透明渐入地一张接一张浮现**，整个波浪约 1 秒完成。切走再切回视图不会重播，刷新页面才会重播。

## 二、实现机制（三个零件）

### 1. 关键帧：只定义起点

```css
@keyframes rise-blur{
  0%{ opacity:0; transform:translate3d(0,10px,0) }
}
```

**只写了 0% 帧，没写 100%**——CSS 动画缺省帧自动使用元素的自然状态（opacity:1、无位移）。浮现 = 从「完全透明 + 下移 10px」回到本来样子。名字里的 blur 实际没有 blur 滤镜，透明渐入在视觉上近似「由虚变实」。

类比：导演只说「你从台下 10 厘米处爬上来」，不用规定你站定后什么样——站定后就是你平时那样。

### 2. 逐个延迟：CSS 变量做序号

```css
.gcard{
  animation: rise-blur .42s var(--ease) backwards;
  animation-delay: calc(min(var(--i,0),8) * 20ms);
  /* 其它属性略 */
}
--ease: cubic-bezier(.16,1,.3,1);  /* easeOutExpo 类曲线：起步极快、长尾减速 */
```

- JS 渲染列表时用 `map((item, c) => ...)` 把序号内联到每张卡：`style="--i:${c}"`
- `animation-delay: min(var(--i),8) * 20ms`：第 0 张立即播，第 1 张晚 20ms……第 8 张后封顶 160ms（避免长列表尾部等太久）
- **`backwards`（fill 模式）是「逐个」效果的灵魂**：它在 delay 等待期间就应用 0% 帧（保持完全透明）。没有它，后面的卡会在等待时以可见状态杵在页面上，然后突然跳透明再浮现，变成闪烁而不是波浪

类比：合唱团逐排起立的「人浪」。`backwards` 让每个人在轮到自己之前先蹲下（隐形），音乐点到了才起身；没有它，后排的人会提前站着傻等，然后莫名重新蹲一次再起。

同款动画的另外两个使用点：

| 选择器 | 参数 | 场景 |
|---|---|---|
| `.gcard` | 0.42s，delay `min(--i,8)*20ms` | 列表卡片（56 张实测） |
| `.phone` | 0.45s，delay `--i*40ms`（无封顶） | 详情视图手机预览（逐台浮现，间隔大一倍） |
| `.update-pill` | 0.4s，无 delay | 更新提示胶囊单元素浮现 |

### 3. 触发时机：DOM 重建即播放 + 签名去重

```js
if (e.dataset.allSig !== i) {      // 渲染签名（视图数据+语言+Pro态拼接）变了才重建
  e.dataset.allSig = i;
  e.innerHTML = items.map((item, c) => `...style="--i:${c}"...`).join("");
}
```

- CSS animation 的规则：**新元素插入 DOM 即自动播放**。所以动画的触发器就是 innerHTML 重建
- 签名去重（allSig）：同视图切走再切回，签名没变、DOM 没重建 → **不重播**；刷新页面或数据变化 → 重建 → 重播
- 实测（CDP animationstart）：回放 59 个 rise-blur、679ms~1717ms；真站 62 个——56 卡 stagger（56×20ms≈1.1s）+ 0.42s 时长，与理论值吻合

```mermaid
flowchart TD
    A[进入视图或刷新页面] --> B{渲染签名是否变化}
    B -- 变了 --> C[JS 拼接卡片并写入序号变量 i]
    C --> D[innerHTML 重建 DOM]
    D --> E[新元素挂载 CSS animation 自动开始]
    E --> F[每张卡按序号乘 20ms 依次浮现 fill backwards 保证等待期隐形]
    B -- 没变 --> G[复用已有 DOM 不重播动画]
```

## 三、设计细节与降级

1. **`min(var(--i),8)` 封顶**：列表很长时尾部卡片最多等 160ms，波浪感保留在前 9 张，其余近似同时出现——避免长列表尾部干等
2. **`content-visibility:auto`**（.gcard 同时声明）：视口外卡片跳过渲染成本；animationstart 事件仍会按时发出（计时不受影响），滚到视口时卡片多已处于终态——「逐个浮现」的观感主要来自首屏可见的那几张
3. **无障碍降级**：`@media (prefers-reduced-motion: reduce){ *{ animation:none!important; transition:none!important } }` —— 系统开了「减少动态效果」时全部动画一刀切禁用；JS 侧另有 `matchMedia` 检查控制交互原型过渡的分支
4. **回放保真**：动画是纯 CSS + 渲染时机，零网络依赖——归档回放里 59 个动画逐个播放，与真站一致（2026-12-21 实测）。此前「动画消失」的疑云实为站主当日更新了 app.js 版本（8b75078f → acfcf69c），同步后完全一致

## 四、可复刻要点（给自研项目的最小配方）

```css
@keyframes rise{ from{ opacity:0; transform:translate3d(0,10px,0) } }
:root{ --ease: cubic-bezier(.16,1,.3,1) }
.card{ animation: rise .42s var(--ease) backwards; animation-delay: calc(min(var(--i,0),8)*20ms) }
```

```js
container.innerHTML = items.map((it, i) =>
  `<div class="card" style="--i:${i}">...</div>`).join("");
```

三个要点：keyframes 只写 from；`backwards` 不能省；序号用 CSS 变量内联、delay 用 `calc` 算——不需要任何 JS 动画库。

## 五、回放专属增强：「重播动画」测试按钮

在回放站 `studio/index.html` 尾部注入了一个固定右下角按钮（真站没有），点击后当前视图的卡片波浪重新播放一遍。

- 注入脚本：workspace/screenbench/inject-anim-replay-button.mjs（幂等，可反复执行；fast-merge 覆盖 index.html 后重跑一次即可恢复按钮）
- 注入方式：`node inject-anim-replay-button.mjs` 后 `reload-replay.mjs --site screenbench` 重启回放

### 重播手法与两个陷阱

1. **容器 innerHTML 重写**（非 animation:none + reflow 手法）：把当前可见视图的卡片容器（#game/#web 用 #wideGrid，默认视图用 #grid）的 innerHTML 清空再写回——新插入元素等效首次加载，全部卡片按序号重新逐个浮现。前提：容器事件监听是委托式（#grid/#wideGrid 均是），innerHTML 重写不丢交互。
2. **陷阱一（display:none 子树）**：隐藏视图（如默认视图 #gallery 在 #game 激活时 display:none）里的卡片，动画本来就不会播——querySelector 拿到的第一个 .gcard 可能在隐藏视图里，对它做任何重置手法都是无效功。必须先用 checkVisibility() 过滤出**当前可见视图**的元素，重写其容器。
3. **陷阱二（测量方法）**：animation 只播 0.42s，轮询 getAnimations() 抓不到已结束的动画（会误判「动画没播」）；必须用 document 级 animationstart 事件计数（最好 CDP addScriptToEvaluateOnNewDocument 导航前注入）。

实测：#game 视图点击后 +3 个动画（3 张卡全重播）；默认视图点击后 +53 个（全部可见卡重播），250ms 时采样到 opacity 0.99~0.95 的渐变中间态——波浪正在重播。

## 六、swarm 过渡动画：多 AI 光标 + 线框演示（真正的「进入动画」）

用户实际指的「进入逐个组件显示动画」是 **swarm-intro.js**（26KB，module 加载）实现的详情页开场演示：进入某个设计系统详情视图时，画面上出现**多个带名字标签的 AI 工具光标**（Claude 橙 / Cursor 黑 / Codex 绿 / Figma 蓝 / MCP 紫）+ **按视图类型生成的组件线框**（Sidebar/Header/卡片等 box/line，SVG rect 逐个绘制）+ 参考线/拖拽框/测量标注，模拟多个 AI agent 协作生成 UI 的过程。

### 触发与重播机制

```mermaid
flowchart TD
    A[进入详情视图] --> B[app 发 sb detail ready 事件]
    B --> C[swarm intro 检查 sessionStorage seen 标记]
    C -- 该 style 本次会话没看过 --> D[播放 线框逐个绘制 加 五个光标移动]
    C -- 已看过 --> E[不播]
    F[点原站 swarmReplayBtn 或浮动按钮] --> G[调 __replaySwarmIntro 强制重播]
```

- **seen 标记**：`sessionStorage["sb_detail_swarm_seen_v2"]` 记录看过的 style id——**同一会话每个详情只自动播一次**，重复进出同一项目不再自动播（这就是「动画好像没有了」的真正原因：不是坏了，是看过了）
- **强制重播 API**（swarm-intro.js 尾部暴露）：
  - `window.__replaySwarmIntro()` —— 强制重播当前详情的 swarm（无视 seen）
  - `window.__stopSwarmIntro()` —— 停止
  - 原站自带重播按钮 `#swarmReplayBtn`（详情视图里，app.js 控制其 hidden）
- 回放里的浮动「重播过渡动画」按钮逻辑：详情视图（#swarmReplayBtn 可见）→ 调 `__replaySwarmIntro()`；列表视图 → 重播卡片浮现（见第五节）
- 播放验证标记：`#sb-swarm-intro-host`（fixed 宿主 div）出现 + `.guide-h/.guide-v` 参考线、`.drag-box` 拖拽框、SVG rect 线框
- 视图画布尺寸表：dashboard 1280x946 / game 1280x720 / web 1280x860 / watch 410x502 / fold 466x678 / 默认 390x844

## 引用说明

- 归档文件：workspace/screenbench/archive-screenbench/files/screenbench.dev/studio/app.css（.gcard/.phone/@keyframes/媒体查询）、app.js（allSig 渲染与 --i 内联）
- 实测：ego task space「cdp anim trace 3」（Page.addScriptToEvaluateOnNewDocument 注入 animationstart 监听，2026-12-21）
- 关联研究：[2026-12-21-screenbench-studio-game-animation.md](./2026-12-21-screenbench-studio-game-animation.md)（交互原型 FLIP 进场与七种屏过渡）
- 真站参考：https://screenbench.dev/studio/
- MDN 参考知识：CSS animation fill-mode backwards（延迟期间应用首帧）、CSS 自定义属性（--i）与 calc() 动画延迟
