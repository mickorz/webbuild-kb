# 01 源码架构（antpixelpuzzle）

> 行号引用 `inline-4.js`（= index.html 行号 - 602）。证据分级 A/B/C 同 00 文档。

## 1. 启动与主循环

```mermaid
flowchart TD
    A[页面加载] --> B[inline 2 读存档藏列表]
    B --> C[inline 3 注入 SOLVED]
    C --> D[inline 4 顶层执行]
    D --> E[boot 被调用]
    E --> F[pickLang 与 applyText]
    F --> G[initParade 与 renderMenu]
    G --> H{URL 带参数?}
    H -->|daily 参数| I[openDaily]
    H -->|level 锚点| J[openLevel]
    H -->|无| K[停在 menu 屏]
    I --> L[rAF 启动 frame]
    J --> L
    K --> L
```

- 入口 `boot(data)`（13271）：pickLang/applyText → initParade/renderMenu/menuPlace → 深链 `#level-N` / `?daily` 分流 → `requestAnimationFrame(frame)`
- `window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(...)`（13284）：**作者留的热更新钩子**，外部 harness 可注入 boot 参数与 `snapshot(()=>({screen,li}))` 状态快照回调（一次性调用，位于脚本末尾）
- 主循环 `frame(now)`（13261）：rAF 自驱动；游戏 60fps / 菜单 30fps 节流；`screen==='game'&&LV` 时走 `advance(dt)` + `render(now)`，否则 `renderParade`

## 2. 状态管理

无状态机框架，全局可变顶层变量 + 双屏切换（B：STATE 节 9784-9787）：

| 变量 | 含义 |
|------|------|
| `screen` | 'menu' / 'game'（A：运行时切换实测 menu→game） |
| `li` | 当前关卡索引（0-based） |
| `LV` | 当前关运行时对象（buildLevel 产物） |
| `grid/under/under2/hp/lay/reserved` | Int16/Uint8 类型数组棋盘（颜色/覆盖层/血量/预定） |
| `slots/slotCount` | 槽位数组（5 基础 + 道具扩展到 7） |
| `ants/parts/exitFx` | 蚂蚁/粒子/离场特效 |
| `over/paused/speed/handMode/ufoMode` | 局内开关 |
| `save` | localStorage 解析出的存档对象（stars/inv/seen/daily） |

切换函数：`openLevel(i)`（12919）menu→game；`openMenu` game→menu。每日关走 `openDaily`（额外置 `daily` 对象）。

## 3. 核心调用链（玩家一击的完整路径）

```mermaid
flowchart TD
    A[点击盒子 DOM] --> B[takeBox 列 行]
    B --> C{合法性检查}
    C -->|通过| D[盒子入槽 slots]
    D --> E[各机制 xxxSync 钩子]
    E --> F[renderTray 与 updateHud]
    F --> G[frame 下一帧]
    G --> H[advance 固定步长]
    H --> I[step 每 TICK]
    I --> J[findTarget BFS 寻路]
    J --> K[蚂蚁出洞 go 路径]
    K --> L[eat 到位咬一口]
    L --> M[bite 扣血]
    M --> N{血量归零?}
    N -->|是| O[eatCell 或 peelCell]
    N -->|否| P[carry 扛回蚁穴]
    O --> P
    P --> Q[left 计数递减]
    Q --> R{left 为 0 且无活动}
    R -->|是| S[showWin 胜利]
```

| 环节 | 函数 | 位置 | 证据要点 |
|------|------|------|---------|
| 拿盒 | `takeBox(ci,k)` | 10689 | 锁/队列/连体/秤/槽满拒绝分支 → logStep 记录 → 入槽 → 12 个机制 Sync 钩子 → findTarget 预检提示 |
| 推进 | `advance(dt)` | 10920 | 固定步长累加器：`accT+=dt*sp`，按 `TICK=1/120` 消耗调 `step`，上限 160 步/帧 |
| 出蚁 | `step(dt)` | 10925 | 槽位倒计时 → findTarget → `reserved[T.cell]++`（占位防重复）→ `b.n--` → 构造 go/back 双折线 |
| 寻路 | `getBFS(si)` / `findTarget(si,color)` | 10852 / 10876 | 画框外扩一圈的 Dijkstra；`dist0` 纯沿边/啃开通道，`climb()` 爬墙代价 14 惰性计算；`tgtNone` 负缓存（ver/tgtVer 失效） |
| 咬 | `bite(i)` | 11081 | hp-- → 大块/覆盖层(under/under2)/普通三分支 → peelCell/eatCell → 粒子 + 音效 |
| 胜 | step 末尾 | 10974 | `left===0 && ants/keys/fx 全静` → `showWin`（500ms 延迟）；输 = 无可行且无道具可救 → `showLose`（12747） |
| 渲染 | `render(now)` | 12500 | groundCache（底图）→ picCache（画作离屏画布，咬掉即重绘该格）→ keys/bigs/web/gates → slots/exitFx/ants |

**离屏缓存设计**：`buildPic()`（10521）把整幅像素画画进 `picCache` 离屏 canvas；每次 `bite`/`eatCell` 只重绘受影响格子（`drawCell(q,i)`），主循环 `drawImage(picCache)` 一次搬运——840 关大画布的性能支柱。

## 4. 关卡系统（数据 → 运行时对象）

- `FOODS`（71-8481）：840 条定义，字段：`id`（slug）、`name`（中文名）、`pal`（调色板字符→hex）、`build()`（程序化像素画，返回网格）、`chunk:[min,max]`（盒内蚂蚁数范围）、`diff:{tier,seed,layout}`（难度档/种子/托盘布局）、`hidden`（埋藏比例）、机制标志（`keys/ice/web/bigs/hats/magnets/bells/levers/gates/lamps/pops/scale/wrap/noodles/...`）、`intro`（教学卡机制名）
- `buildLevel(li)`（9420）：`tryBuild(F,li,attempt)` 最多 30 次尝试；种子 `rng(9173+(F.sl??li)*7919+attempt*104729+tierSeed*7)` 确定性生成；失败兜底降级 `keys:0,tier:'normal'`
- `tryBuild`（9504）：像素画→cell 数组（pal 键→色号）、蜘蛛网/面条/鞭炮/大块/钥匙/帽子/磁铁/铃铛/闸门/冰铺设、盒子布局校验
- `levelPrint(L)`（9429）：关卡全量指纹（djb2 哈希，含画作/覆盖/托盘/各机制标记）——**构建流程用它把「验证过的通关解」和「关卡内容」绑死**（注释：build refuses to ship a level whose fingerprint has no verified win）
- LV 运行时对象：`W/H/N/cell/under/under2/hp/cols/keys/bigs/sp/sn/plan/planBox/colors/E`（E=机制扩展数据：tide/snow/slush/molds/gates/zones/bridges/tickets...）
- 章节表 `CHAPTERS`（12852）：42 章 × 20 关，纯展示分组

A 级验证：`levelPrint(buildLevel(3))` 三次全等（`16l18pw`）；`openLevel(0)` 后 `LV={W:16,H:16,N:256,baseSlots:5,tier:'intro',name:'太阳蛋'}`。

## 5. 求解器与真实运行逻辑的分离（重要）

| 组件 | 位置 | 性质 |
|------|------|------|
| 真实运行 | takeBox/step/bite/advance | 用户交互路径，固定步长确定性（TICK=1/120，蚂蚁计时按棋盘格而非像素） |
| `fastSim(E,cols0,S,policy,rnd,...)` | 9165 | **离线快进模拟器**：同规则跑整局（policy 决策、stats 统计），供工具验证关卡可解性 |
| `smartPlay` / `fogPlay` | 9288 / 9304 | 快进策略（贪心/雾视搜索），fastSim 的 policy |
| `SOLVED`（window，inline-3） | - | 每关一串列号 = 真机验证过的通关点击序列 |
| RESCUE（时间回溯） | 12233 | **运行时使用求解器的地方**：玩家点击失败后静默快进（job/runJob），找一个还能赢的时间点回滚（replaying 时不计统计不记步骤日志） |

判定依据：fastSim 无 DOM/渲染依赖（纯数组操作）；被 tools/verify.mjs 与 RESCUE 调用；用户正常游玩路径不经过它。**模板化时求解器与游戏本体同权重保留——它是变体关卡验证的核心工具。**

## 6. 存档系统（B + A）

- 键：`crumb-colony-v2`（save：stars 每关星数 / inv 道具库存 / seen 已见机制与漏斗标记 / daily 每日记录 / invCut）；`cc-att`（每关尝试次数）；`cc-pid`（统计随机 id）；`cc-music`、`crumb-colony-lang`
- 迁移：`#import=<base64url>` 一次性合并旧域存档（stars 取大、inv 取大、seen/daily 取并集）
- A：运行时初始 save 实测 `{"stars":{},"inv":{slot:1,hand:1,gun:1,ufo:1},"invCut":1,...}`，与 STATE 节代码一致

## 7. 音频（B）

- BGM：`Music` 模块（9791）——**Web Audio 实时合成，无音频文件**；16 分音符=蚂蚁一步（85.9bpm），C 大调五声音阶；状态驱动（menu/level/win/lose + 章节号 + tension 交叉淡化）
- 音效：`Sound.blip(freq,dur,type,vol,delay,decay)` 全程序化；音效开关 `cc-music` 持久化
- 构建约束：BGM 由 tools/bgm-inline.mjs 从 audio/bgm.js 拷入，拷贝过期构建失败

## 8. 输入（B + A）

- DOM 按钮：全部 `$('#xxx').onclick=` 直接绑定（CONTROLS 13053-13222）：back/win/lose/speed/hint/sound/music/道具/广告确认
- 盒子点击：`.tcol` 列元素（A：运行时 getBoundingClientRect 实测 4 列 77×132px）；canvas pointer 事件按坐标命中
- 首次任意 pointerdown/keydown 唤醒 AudioContext（浏览器自动播放策略）

## 9. 统计与广告的隔离（变体友好性关键）

- 统计上报（LEVEL FLOW 10393-10430）：`STAT=/^(antpixelpuzzle\.com|ants\.pomodiary\.com)$/` 域名门禁——**本地/变体域自动静默**；sendBeacon 到 /api/ev、/api/run
- 步骤日志格式（t/x/g/u/s/r/h 编码）注释完备，dashboard 可回放
- 广告：window.WEBADS（ads.js 延迟加载）/ PORTAL SDK 两路 + `GAME_AD_HOOKS` 暂停钩子；无广告时 `winBreakThen` 直接执行（A：本地无广告全程可玩）
- 每日关/微信入口/攻略页是可选层，剥离不影响核心

## 10. 模块依赖总评

| 模块 | 行数占比 | 依赖方向 |
|------|---------|---------|
| 关卡数据+像素画（FOODS/PIXEL ART） | 64% | 被生成层消费，无反向依赖 |
| 关卡生成（tryBuild） | 3% | FOODS → LV |
| 玩法逻辑（TRAY/PATHING/SIM 前半） | 8% | LV + 全局状态 |
| 机制扩展（FROST×3/各章逻辑内嵌 TRAY） | 5% | 挂在 takeBox/step 的 Sync 钩子上 |
| 渲染/特效 | 6% | 只读全局状态 |
| UI/菜单/控制 | 5% | 调玩法函数 |
| 音频 | 2.5% | 独立 |
| 求解器 | 6% | 只依赖 LV 结构（无渲染/DOM） |
| 每日/统计/广告/微信 | 4% | 独立可选层 |

**结论：数据驱动 + 钩子式扩展 + 严格分层，是单文件代码里对模板化最友好的组织形态。**耦合最深的点是 `takeBox` 与 `step` 末尾的机制钩子串（每加一个机制都改这两处）与全局可变状态。
