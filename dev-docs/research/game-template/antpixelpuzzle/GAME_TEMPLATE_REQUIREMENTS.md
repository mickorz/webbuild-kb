# GAME_TEMPLATE_REQUIREMENTS — 蚂蚁搬画（Ant Pixel Puzzle）

> Game Template Factory v0.4 需求基座文档 · 事实来源：GTA-1~5 分析与运行时验证
> 证据分级：**A** 运行时验证 / **B** 源码直接证据 / **C** 推断（标注未确认问题）
> 源码位置：`index.html` 行号（主脚本 604-13887，即提取脚本 inline-4.js 行号 +602）
> 本文档只描述原游戏能力与边界，**不含任何变体信息**。变体需求见对应 `*_REQUIREMENTS.md`。

## 1. 游戏概述

- **REQ-BASE-001（B）** 一款以像素画为载体的颜色排序解谜：每幅画由彩色方块拼成，玩家从盒子队列取盒放出同色蚂蚁，蚂蚁按最短路啃掉方块搬回巢；清空整画即胜。
- **REQ-BASE-002（B）** 纯 Web 单页：原生 Canvas 2D + 原生 JavaScript，无游戏引擎；单 HTML 文件承载全部逻辑（主脚本约 13285 行，30+ 分节）。
- **REQ-BASE-003（A）** 运行环境：静态 HTTP（file:// 受限）；离线时广告/统计静默失败不影响游玩。
- **REQ-BASE-004（B）** 品牌与内部名：蚂蚁搬画 / Crumb Colony（存档键 `crumb-colony-v2`、BGM 注释）。
- **未确认问题**：`window.claude?.hot` 热更新钩子的完整协议（作者工具链，只见 boot 注入与 snapshot 回调）。

## 2. 游戏功能

### MOD-01 菜单与关卡选择（REQ-BASE-005，B，12934-13045）
功能：菜单屏（screen='menu'）渲染品牌区、每日一关卡、章节分组关卡卡片（CHAPTERS 表分组、懒加载缩略图 paintArt）、总星数（FOODS.length×3）、进度与解锁（stars map，hereLevel 找首个无星关）。
输入：FOODS 定义、CHAPTERS、save.stars。输出：菜单 DOM + 缩略图 canvas。
可变性：卡片文案/章节结构配置化（表驱动）；缩略图程序化生成不依赖图片。

### MOD-02 关卡进入与流程（REQ-BASE-006，B，12919/10435）
- **REQ-BASE-086（B）** 关卡攻略页静态内容（WALKTHROUGH：每关附 SOLVED 验证解可视化，13223）。
- **REQ-BASE-087（B）** 难度弧 HUD（ARCS 五型曲线 + 当前进度点，drawArcHud）。
功能：openLevel(i) → screen='game' → loadLevel(i) 构建关卡并初始化 HUD/教学卡/难度弧；每日一关走 openDaily（同流程 + daily 上下文）。
输入：关卡索引、URL 深链（#level-N、?daily）。输出：game 屏可玩状态。
可变性：入口路由保留；教学卡内容表驱动。

### MOD-03 局内 HUD 与结算（REQ-BASE-007，B，12733/12748/10435）
功能：剩余格数（left）、关卡名/难度弧、道具栏计数、速度切换；胜利结算（星数 3/2/1 按道具使用数 usedBoost===0→3）、失败结算（道具救援入口）。
输入：局内状态。输出：结算弹窗（#winBox/#loseBox）与星数持久化。
可变性：结算文案表驱动；星数规则保留。

### MOD-04 存档系统（REQ-BASE-008，A+B，9760-9788）
功能：localStorage 单键存档：stars（每关星数）、inv（道具库存）、seen（教学/漏斗标记）、daily（每日记录）、invCut；旧域迁移 `#import=` 一次性合并（取大/并集）。
输入：玩家操作。输出：JSON 持久化。附属键：cc-att（尝试数）、cc-pid（统计 id）、cc-music、crumb-colony-lang。
可变性：**键名必须可配置**（变体隔离的前提）；机制保留。

### MOD-05 教学与引导（REQ-BASE-009，B+A，13116/10234）
功能：新机制教学卡（introNext：每日取首个未见机制，普通关取 F.intro；seen 标记持久化）、新手 coach（第 1-4 关手把手）、道具卡（NEW BOOSTER）、卡住提示 stuckNote（li≤3 或未见教程）。
输入：关卡机制构成、save.seen。输出：模态卡（#introBox）+ coach 指引。
可变性：文案/触发条件配置化；机制不变。

### MOD-06 每日一关（REQ-BASE-010，B，10281-10315）
功能：纯函数调度——DAILY_EPOCH 起算期数、DAILY_GAP=60 天不重复、周三/周日困难池、池为**关卡 id 列表**（加关不挪日程）；每日不动 stars、无奖励。
输入：日期、池表、FOODS。输出：当日关卡 + 记录卡。
可变性：池/纪元参数配置化；调度算法保留。

### MOD-07 攻略与帮助（REQ-BASE-011，B，13223）
功能：每关攻略页展示验证过的通关解（SOLVED，window 注入，840 关每关一串列号）；局内提示（tapHint）与时间回溯（RESCUE：静默快进求解回滚）。
输入：SOLVED、LV 状态。输出：指引 UI。
可变性：SOLVED 数据随关卡替换；提示逻辑保留。

## 3. 核心玩法

### MOD-10 取盒规则（REQ-BASE-020，B+A，10689）
功能：4 列盒子队列，点击前排盒入槽（5 槽，可扩至 7）；取盒约束链：锁（需钥匙）→ 排号 → 连体盒（两盒同前排+两空槽）→ 槽满拒绝；k>0 需随手拿道具。
输入：点击列 ci、行 k。输出：盒子入槽 + 各机制 Sync 钩子 + 步骤日志。
A 级：运行时插桩 tc=1，盒子消耗、入槽、蚂蚁出动（GTA-1 验证）。

### MOD-11 蚂蚁行军与啃食（REQ-BASE-021，B+A，10925/10876/11081）
功能：槽内盒按 TICK=1/120 固定步长出蚁（出洞间隔=体长+间隙）；蚂蚁沿画框外扩一圈 BFS 最短路走向同色格（可翻越，代价 14；dist0/爬墙两套惰性计算）；到位咬一口（hp 递减：普通 1、冰 2、大块 n），扛回蚁穴；`reserved` 占位防重复。
输入：槽位、颜色、棋盘。输出：格清除、粒子、音效。
A 级：运行时 ants=10、轨迹渲染验证。

### MOD-12 胜负判定（REQ-BASE-022，B+A，10974/10978）
功能：胜 = left===0 且 ants/keyFlying/特效全静（500ms 延迟结算）；负 = 无可行动且无道具可救（canBite/canTake/pairsOnly/handHelps 综合判定）。全盒出队后 RUSH 8 倍速收尾（结局不变）。
可变性：判定阈值保留；RUSH 保留。

### MOD-13 确定性引擎（REQ-BASE-023，A，10911 注释+10920）
功能：蚂蚁计时按棋盘格数（u 累加）而非像素/帧时/随机速度——同点击序列在任何屏幕/帧率/速度下同结局。**A 级**：speed=3 与 speed=30 结果逐位一致（GTA-2/5 验证）。
这是关卡离线验证与解序列资产的理论基础，**不可变约束**。

### MOD-14 机制目录（REQ-BASE-024，A，10321）
40 个玩法机制（DAILY_MECHS 键序）：link/key/ice/big/web/arc/belt/wrap/noodle/night/pop/snow/crack/tide/hat/order/queue/table/seat/pot/duo/magnet/hop/slump/ticket/mirror/togo/gate/scale/mold/cut/bell/refund/zip/merge/frost/bogo/blast/bridge/uturn。
每关启用集由 levelMechs(LV) 按结构特征判定（A：实测 L1=[]、每日关含所属机制）。
扩展模式：数据标志（F.xxx/diff.layout）→ 生成铺设（tryBuild）→ 实时 Sync 钩子（takeBox/step）→ 绘制 → 指纹标记。

## 4. 模块结构（需求语言，按数据流）

### MOD-20 关卡定义与像素画（REQ-BASE-030，B，71-8481）
功能：FOODS 数组（840 条）——每关 id/name/pal（字符→hex 调色板）/build()（程序化像素画，mkGrid+paint+outline）/chunk（盒容范围）/diff（tier/seed/layout）/hidden/机制标志。
输入：无（静态定义）。输出：关卡静态描述。
可变性：**完全替换**（数据+画函数）；pal 字符集必须与 build 输出字符一致。
源码位置：71-8481；首关示例 71-73。

### MOD-21 关卡生成（REQ-BASE-031，B，9420/9504）
功能：buildLevel(li) → tryBuild(F,li,attempt) 最多 30 次；种子 `rng(9173+(F.sl??li)*7919+attempt*104729+T.seed*7)` 确定性；peel 计划器从画作自动成盒（chunk 加权随机）→ deal 按行分 4 列+洗牌+锁/连体铺设 → **内建可解性自验**（fastSim ideal 留一槽通过才收；tuned tier 用 sensible 胜率匹配 target）→ fromLayout 支持离线调优布局（校验盒数匹配）。
输入：FOODS 条目、li、attempt。输出：LV 运行时对象（cell/hp/cols/keys/bigs/E 等）。
可变性：关卡定义完全替换（六要素 id/name/diff/pal/chunk/build）；生成算法保留。
**A 级**：levelPrint(buildLevel(3)) 三次全等；同 seed 重生成一致。

### MOD-22 指纹与验证纪律（REQ-BASE-032，B，9429）
功能：levelPrint(L) 全量指纹（画作/覆盖/托盘/机制标记 djb2 哈希）——构建流程拒绝「指纹无已验证胜局」的关卡上线（SOLVED 注入自 tools/solutions.json）。
可变性：保留（变体验证复用此纪律）。

### MOD-23 求解器与回放（REQ-BASE-033，B+A，9165/12307）
功能：fastSim（rules-only 快进模拟，无蚂蚁/行走时间）+ smartPlay/fogPlay（look-ahead 玩家）+ playOutG（真实引擎回放原语：quiet loadLevel + idleNow 节奏门 + takeBox + advance）+ RESCUE 时间回溯（局内失败静默搜索着陆点）。
**定位**：求解器是离线验证/难度评估工具，不在用户交互主路径；SOLVED 必须过真实回放校验（作者 verify 纪律）。
**A 级分歧数据**：fastSim 偏保守——GTA-2 原作 19/840 realOnly、GTA-5 变体 16/60 realOnly、0 simOnly；方向不外推，每批需重新抽样。
可变性：**保留为附属能力**（变体验证用），不属于通用模板核心。

### MOD-24 渲染系统（REQ-BASE-034，B，12500/10521）
功能：groundCache（地面底图）+ picCache（画作离屏，咬掉即重绘该格）→ 主 canvas 一次 drawImage；keys/bigs/web/gates/mold/mirror/tide/snow 分层绘制；ants/exitFx 粒子。
可变性：ground 调色板配置化（buildGround 硬编码 hex 11 色）；精灵绘制函数化。

### MOD-25 输入系统（REQ-BASE-035，B，13046+10580）
功能：DOM 按钮直绑 onclick（HUD/道具/广告）；盒子托盘 `.tcol .box.front` 点击 → tapBox→takeBox；首次 pointerdown/keydown 唤醒 AudioContext。
可变性：保留（输入链路是行为验证基线）。

### MOD-26 音频（REQ-BASE-036，B，9791）
功能：BGM Web Audio 实时合成（16 分音符=蚂蚁一步，C 大调五声，menu/level/win/lose 状态驱动交叉淡化）；音效 blip 程序化；开关持久化 cc-music。
可变性：合成器参数（mode/scaleShift）配置化；无音频文件依赖。

## 5. 模块依赖

```mermaid
flowchart LR
    A[FOODS 关卡定义] --> B[tryBuild 生成]
    B --> C[LV 运行时]
    C --> D[takeBox 取盒]
    D --> E[step/advance 推进]
    E --> F[findTarget 寻路]
    F --> G[bite 啃食]
    G --> H[left 计数]
    H --> I[胜负判定]
    C --> J[render 渲染]
    C --> K[fastSim 求解器]
    I --> L[save 存档]
    D --> M[机制 Sync 钩子串]
```
- 关卡定义无反向依赖；机制钩子串是耦合热点（新机制需动 takeBox/step + 4 处插入块 + levelPrint 标记）。
- 统计/广告/微信/攻略为可选外层（域名门禁 STAT、window.WEBADS/PORTAL 钩子、静默失败）。

## 6. 数据结构

- **REQ-BASE-040（B）** FOODS 条目：`{id, name, pal:{字符→hex}, chunk:[min,max], hidden, diff:{tier,seed,layout{cols,links,locks,hidden}}, keys/ice/web/bigs/hats/magnets/...机制标志, intro}`——**变体六要素：id/name/diff/pal/chunk/build**。
- **REQ-BASE-041（B）** LV 运行时：`{W,H,N,cell,under,under2,hp,plan,planL,planBoxL,cols,keys,bigs,sp,sn,colors,tier,E,baseSlots,boxCount,colored,...}`；E 含机制扩展数据。
- **REQ-BASE-042（B）** CHAPTERS：`{key,from,to}` 纯表；save：`{stars,inv,seen,daily,invCut}`。
- **REQ-BASE-043（B）** SOLVED：`window.SOLVED`（每关一串列号 = 真机验证解；构建期从 tools/solutions.json 注入）。

## 7. 美术资源

- **REQ-BASE-050（B）** 像素画：程序化生成（无图片资源）；菜单缩略图由 drawArt 运行时绘制；SEO 页 img/levels/*.png 独立（不影响游戏）。
- **REQ-BASE-051（B）** 字体：Silkscreen（像素英文）+ ZCOOL QingKe HuangYou + Noto Sans SC，fonts.css + woff2 本地化；CSS 变量 --px/--zh/--body 三槽位。
- **REQ-BASE-052（B）** 精灵：蚂蚁 drawAnt 程序化；钥匙/锁 KEY_PX/LOCK_PX 像素表（数组式，可替换）；道具图标 drawBoostArt。
- **REQ-BASE-053（B）** 地面：buildGround 硬编码 11 色 hex（地面 6 + 画框 2 + 洞 3）——配置化点。

## 8. UI 体系

- **REQ-BASE-060（B）** 双屏：#menu / #game 切换（screen 变量）；结算 #winBox/#loseBox；教学 #introBox；广告 #adBox。
- **REQ-BASE-061（B）** 主题：CSS `:root` 13 变量（--soil/--panel/--panel-2/--line/--text/--muted/--amber/--danger/--ink + 三字体）全经 var() 消费。
- **REQ-BASE-062（B）** 布局：#stage 弹性适配 + ResizeObserver 重算 geo；移动端已适配（GTA-5 移动端验证）。

## 9. 外部依赖

- **REQ-BASE-070（B）** 统计：GA4 gtag + sendBeacon /api/ev、/api/run（STAT 域名门禁——非原作域自动静默）；GA4 level_start/level_complete。
- **REQ-BASE-071（B）** 广告：window.WEBADS（H5 Games Ads）/PORTAL SDK 两路 + GAME_AD_HOOKS 暂停钩子；无广告环境全部降级（道具不可补、win 无插播）。
- **REQ-BASE-072（B）** 微信入口：JS 动态插入（wxside/wx-chip/wxnudge），WX_NAME/WX_IMG 常量；小程序专用。
- **REQ-BASE-073（B）** 迁移：`#import=` 一次性旧域存档合并。

## 10. 可变模块（变体支持矩阵）

| 模块 | 原有职责 | 变体支持方式 | 证据 |
|------|---------|------------|------|
| 核心玩法 | 取盒/寻路/啃食/胜负 | **保留**（不可变约束） | 00-02 文档 |
| 关卡系统 | 定义/生成/难度 | **完全替换**（六要素） | MOD-20/21 |
| 像素画 | 程序化 build() | **完全替换**（代码形态，pal 约束） | MOD-20 |
| 主题系统 | CSS 变量/地面色 | **配置化** | REQ-BASE-061/053 |
| 文案系统 | zh-CN 表 + 静态 DOM | **完全替换**（短语级已验证） | GTA-4 i18n 66 处 |
| 菜单/章节 | CHAPTERS 表 | **配置化** | MOD-01 |
| 每日一关 | 池表+纪元 | **配置化**（必换，否则炸 boot） | MOD-06 |
| 存档 | 机制保留 | **保留机制，键名隔离** | MOD-04 |
| SOLVED | 验证解资产 | **替换**（随关卡重生成） | MOD-22/23 |
| 求解器 | fastSim/smartPlay | **保留**（附属验证能力） | MOD-23 |
| 统计/广告/微信 | 外联 | **删除/隔离**（域名门禁自动静默） | §9 |
| 音频 | 合成器 | **参数配置化** | MOD-26 |
| 精灵 | 蚂蚁/道具图标 | **扩展**（像素表/皮肤，成本中） | REQ-BASE-052 |

## 11. 不可变约束

1. **REQ-BASE-080（A）** 确定性引擎（TICK 整格时钟）——破坏则 SOLVED/验证体系失效。
2. **REQ-BASE-081（B）** takeBox→step→findTarget→bite 主链与胜负判定——破坏则玩法变味。
3. **REQ-BASE-082（B）** tryBuild 可解性自验纪律（无验证解不上线）——变体关卡必须沿用。
4. **REQ-BASE-083（A）** 存档键隔离——变体必须换键（否则与原作互染）。
5. **REQ-BASE-084（B）** pal 字符集 ⊆ build 输出字符——违反则画洞。
6. **REQ-BASE-085（B）** 机制钩子串改动需全回归（takeBox/step 是耦合热点）。

## 12. 源码映射（索引）

| 模块 | 源码位置（index.html 行号） |
|------|--------------------------|
| FOODS 定义 | 673-9083 |
| 关卡生成 | 9086-9427（tryBuild 10106 起） |
| 指纹 | 10031（levelPrint） |
| 求解器 | 9767-9906（fastSim/smartPlay/fogPlay） |
| STATE/存档 | 10348-10390 |
| SOUND/BGM | 10393-10722 |
| 取盒核心 | 11291（takeBox） |
| PATHING | 11428-11512 |
| 推进/胜负 | 11522/11576 |
| 渲染 | 13102（render） |
| 菜单/CHAPTERS | 13453-13454 |
| CONTROLS | 13648-13824 |
| LOOP/boot | 13860-13887 |

（换算：inline-4.js 行号 +602；本表为 index.html 直读行号，与 GTA-1 文档的 inline 行号换算一致。）

## 13. 待确认问题（未确认清单）

1. `window.claude?.hot` 热更新钩子完整协议（C 级推断：作者 harness 注入通道）。
2. tuned tier 的 target 值（adv 0.5/hard 0.3/expert 0.15）与玩家实测难度的对应关系（B 级：源码常量，未做玩家侧验证）。
3. 微信小游戏构建（scripts/build-portal.mjs）与本网页版的完整差异清单（仅见注释引用）。
