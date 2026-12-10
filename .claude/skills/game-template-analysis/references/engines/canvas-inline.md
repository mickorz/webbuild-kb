# Engine Profile：原生 Canvas 单文件内联 JS（canvas-inline）

适用：check-engine 判定为 `canvas`（无引擎特征 + canvas 元素 + 无外部游戏库）的单 HTML 游戏主体。

## 一、特征识别

- 单 HTML 文件承载全部游戏逻辑（内联 `<script>`，常见 1-3MB）
- `<canvas>` 元素一个或多个（主画布 / 装饰画布 / HUD 图表）
- 无 GODOT_CONFIG / createUnityInstance / c3runtime / Phaser / PIXI 等引擎特征
- 音频走 WebAudio（AudioContext）或无音频；存档走 localStorage

## 二、源码组织形态与读取策略

| 形态 | 识别方法 | 读取策略 |
|------|---------|---------|
| A 顶层可读 + 分节 banner | 脚本内大量 `/* ===== NAME ===== */` | banner 即模块地图，直接按节阅读 |
| B IIFE / 闭包包裹 | 脚本开头 `(()=>{` 或 `(function(){` | 静态可读；运行时内部符号不可达，用 probe 副本注入 |
| C 半压缩单行 | `wc -l` 极小但字节巨大 | 先 prettier 格式化到 scratch 再分析 |

## 三、分析要点清单

按序定位，每项都要行号证据：

1. **脚本边界**：`grep -n "<script"` 与 `</script>`，排除 ld+json / 统计 / 广告小段
2. **启动入口**：脚本末尾的自调用、`DOMContentLoaded`、或热更新钩子（见下）
3. **主循环**：`requestAnimationFrame` 回调（frame / loop / tick 类命名）
4. **状态管理**：全局 screen / state 变量 + 转换函数（openXxx / showXxx）；SPA 式 screen 切换是这类游戏的常见形态
5. **输入**：canvas 的 pointerdown/click 监听 + 坐标命中逻辑；注意移动端 touch 分支
6. **渲染**：canvas 2d context 获取处、绘制函数分层（drawCell 类逐格 / drawAnts 类精灵 / render 类总装）
7. **关卡数据与生成**：大数组（数据驱动）或生成函数（程序化）；两者混合时区分「定义」与「生成」
8. **存档**：localStorage 键名、读写时机、结构（JSON.parse 的字段）
9. **音频**：AudioContext 创建、音效函数、开关持久化
10. **调试 / 热更新钩子**：搜索 `window.` 挂载的可疑全局（如 `window.claude`）——作者可能留了 dev 工具接口，是动态分析的天然入口

## 四、蚂蚁搬画（antpixelpuzzle）实测经验

首个实测样本的结论，后续游戏分析完在此追加：

- **形态 A**：13890 行 HTML，主脚本 604-13887 行，带 30+ 分节 banner（PIXEL ART 占 8482 行；LEVEL GENERATION / STATE / PATHING / SIMULATION / RENDER / LOOP 等职责命名清晰）
- **作者留了热更新钩子** `window.claude?.hot?.ready(boot)` 与 `.snapshot?.(()=>({screen,li}))`：说明页面在开发期接受外部 harness 注入，闭包内变量可通过预定义 window 钩子捕获（但事后注入抓不到一次性调用，稳妥做法仍是 probe 副本）
- **数据驱动 + 程序化混合**：关卡定义数组（FOODS，含调色板与像素画 build 函数）+ 生成算法（buildLevel / tryBuild）+ 指纹（levelPrint）三件套
- **求解器与游戏本体分离**：SIMULATION 节的 fastSim 类代码是「程序自动通关」验证器，被关卡上线前验证流程调用，不在用户交互路径上
- **同一特性分多处插入**：FROST（冰柜冻槽）在生成 / 实时逻辑 / 绘制三处各有 BEGIN-END 标记，按特性横向汇总才能拼全
- **页面元数据与代码不一致**：SEO/FAQ 写「720 关 36 章」，但 UI 总星数、缩略图编号、FOODS 数组规模另有说法——以运行时真值为准（具体结论见该游戏 00/02 文档）
- **广告 / 统计代码在游戏脚本之外**：gtag、ads.js 与游戏本体无耦合（游戏运行时 `/api/ads-config` 404 不影响玩法），模板化时可整体剥离
- **回放回归的三个坑（GTA-2 实测）**：① page.evaluate 必须传真函数对象，传字符串只会被当表达式求值；② 子进程（本地服务）会保活事件循环，脚本收尾必须显式 process.exit；③ 管道输出有块缓冲，长时间跑批的日志要落文件看；④ speed 提速不改结局（TICK 确定性，实测逐位一致），可用 speed=30 把全量真实引擎回归压到 10 分钟

## 五、其他引擎（占位）

接入 Cocos Creator / Phaser / PixiJS / Unity WebGL 时，各自新建 `references/engines/<engine>.md`，至少包含：项目文件特征、场景/资源组织方式、代码入口定位法、运行时注入法、首个实测样本经验。
