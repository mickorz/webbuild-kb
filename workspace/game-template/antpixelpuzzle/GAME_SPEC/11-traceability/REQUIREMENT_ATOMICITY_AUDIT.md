# REQUIREMENT_ATOMICITY_AUDIT — 原子性审计（GTA-6 Batch 2）

> 审计对象：基座文档显式编号 **46 条 REQ-BASE**（编号空间 001-087，空号为保留段）。
> 口径更正：历次「85 条」为编号空间误称；显式编号 44 条 + 本轮补编 086/087 = **46 条**。
> 审计独立性：本文档为生成方自评初稿；独立 Agent 复核待执行（TRACEABILITY_STANDARD §3）。

## 1. 总量统计

| 分类 | 条数 |
|------|------|
| ATOMIC（已原子） | 17 |
| COMPOSITE（已拆分或待拆） | 26 |
| OVERVIEW（概述叙述类） | 3 |
| **合计母需求** | **46** |
| 拆分后原子行为总数 | 116 |

## 2. 逐条审计表

| Base REQ | 标题 | Atomicity | Actions | Module | Document Anchor | Evidence | Audit Result |
|----------|------|-----------|---------|--------|-----------------|----------|--------------|
| REQ-BASE-001 | 玩法定位与核心体验 | OVERVIEW | N/A | 00-overview | 00-overview/GAME_OVERVIEW.md | index.html 全局；GTA-1 §1… | 保留叙述（概述类不拆行为） |
| REQ-BASE-002 | 引擎形态（原生 Canvas 单文件） | OVERVIEW | N/A | 00-overview | 00-overview/GAME_OVERVIEW.md | 主脚本 604-13887；无引擎库特征… | 保留叙述 |
| REQ-BASE-003 | 运行环境（静态 HTTP/离线静默） | OVERVIEW | 2 | 00-overview | 00-overview/GAME_OVERVIEW.md | FM-011；GTA-2/5 离线验证（A）… | 拆分为 2 条原子行为 |
| REQ-BASE-004 | 品牌名（蚂蚁搬画/Crumb Colony） | ATOMIC | N/A | 00-overview | 00-overview/GAME_OVERVIEW.md | KEY 常量/BGM 注释… | 保留（变体为品牌替换点） |
| REQ-BASE-005 | 菜单与关卡选择 | COMPOSITE | 9 | MOD-001 | 02-modules/MOD-001/MODULE_SPEC.md | renderMenu 12851、CHAPTERS 12852、lazyArt … | 拆分为 9 条原子需求（005.1-005.9） |
| REQ-BASE-006 | 关卡进入与流程 | COMPOSITE | 6 | MOD-001 | 02-modules/MOD-001/MODULE_SPEC.md | openLevel 12919、loadLevel 10435、maybeInt… | 拆分为 6 条原子需求（006.1-006.6） |
| REQ-BASE-007 | HUD 与结算界面 | COMPOSITE | 4 | MOD-007 | 02-modules/MOD-007/MODULE_SPEC.md | showWin 12733、showLose 12748、updateHud 1… | 拆分为 4 条原子需求（007.1-007.4） |
| REQ-BASE-008 | 存档系统 | COMPOSITE | 5 | MOD-007 | 02-modules/MOD-007/MODULE_SPEC.md | STATE 10348-10390、importMoved 10358；A 级运… | 拆分为 5 条原子需求（008.1-008.5） |
| REQ-BASE-009 | 教学引导系统 | COMPOSITE | 4 | MOD-008 | 02-modules/MOD-008/MODULE_SPEC.md | maybeIntro 13116、introOk 13211、coachStar… | 拆分为 4 条原子需求（009.1-009.4） |
| REQ-BASE-010 | 每日一关调度 | COMPOSITE | 5 | MOD-002 | 02-modules/MOD-002/MODULE_SPEC.md | DAILY 节 10281-10315；A 级抽取实测（GTA-5：L5 tan… | 拆分为 5 条原子需求（010.1-010.5） |
| REQ-BASE-011 | 攻略与帮助系统 | COMPOSITE | 3 | MOD-008 | 02-modules/MOD-008/MODULE_SPEC.md | WALKTHROUGH 13223、tapHint/HINTS_PER_LEVE… | 拆分为 3 条原子需求（011.1-011.3） |
| REQ-BASE-086 | 关卡攻略页静态内容 | ATOMIC | N/A | MOD-008 | 02-modules/MOD-008/MODULE_SPEC.md | WALKTHROUGH ON SCREEN 13223（每关附验证过的通关顺序）… | 保留（随 SOLVED 数据替换） |
| REQ-BASE-087 | 难度弧 HUD | ATOMIC | N/A | MOD-001 | 02-modules/MOD-001/MODULE_SPEC.md | ARCS 表（open/mid/end/wave/all 五型）+ drawAr… | 保留 |
| REQ-BASE-020 | 取盒规则（判定链） | COMPOSITE | 9 | MOD-003 | 02-modules/MOD-003/MODULE_SPEC.md | takeBox 11291-11360；A 级插桩 tc=1 与拒绝日志（GTA… | 拆分为 9 条原子需求（020.1-020.9） |
| REQ-BASE-021 | 蚂蚁行军与啃食 | COMPOSITE | 7 | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | advance 10920、step 10925、getBFS/findTarg… | 拆分为 7 条原子需求（021.1-021.7） |
| REQ-BASE-022 | 胜负判定 | COMPOSITE | 3 | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | 10974/10978-10988；A 级胜负路径（GTA-1/5）… | 拆分为 3 条原子需求（022.1-022.3） |
| REQ-BASE-023 | 确定性引擎（TICK 整格时钟） | ATOMIC | 1 | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | SIMULATION 注释 10911-10913；A 级 speed3/30 … | 保留（不可变约束 REQ-BASE-080 的实现基础） |
| REQ-BASE-024 | 玩法机制目录（40 机制） | COMPOSITE | 2 | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | DAILY_MECHS 10321、levelMechs 10325；A 级目录… | 拆分为 40 条机制原子需求（已由 gen40 机制标志规范承接） |
| REQ-BASE-030 | 关卡定义六要素 | COMPOSITE | 3 | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | FOODS 673-9083、tryBuild keys.indexOf；GTA… | 拆分为 3 条原子需求（030.1-030.3） |
| REQ-BASE-031 | 关卡生成算法 | COMPOSITE | 6 | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | tryBuild 10106-10225；A 级同 seed 重建一致（GTA-… | 拆分为 6 条原子需求（031.1-031.6） |
| REQ-BASE-032 | 指纹与验证纪律 | COMPOSITE | 2 | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | levelPrint 10031、SOLVED 注入 10422；A 级解生成绑… | 拆分为 2 条原子需求（032.1-032.2） |
| REQ-BASE-033 | 求解器与回放原语 | COMPOSITE | 4 | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | fastSim 9767、smartPlay 9890、playOutG 123… | 拆分为 4 条原子需求（033.1-033.4） |
| REQ-BASE-040 | LV 运行时数据模型 | ATOMIC | 1 | 03-system-design | 03-system-design/SDD_DATA_MODEL.md | SDD-DATA-MODEL §2（源码直读）… | 保留（数据结构描述为原子单位） |
| REQ-BASE-041 | FOODS/CHAPTERS/save/SOLVED 数据结构 | ATOMIC | 1 | 03-system-design | 03-system-design/SDD_DATA_MODEL.md | SDD-DATA-MODEL §1/§4-§7… | 保留 |
| REQ-BASE-042 | 全局局内状态变量集 | ATOMIC | 1 | 03-system-design | 03-system-design/SDD_DATA_MODEL.md | STATE 9784-9787… | 保留 |
| REQ-BASE-043 | 每日调度数据 | ATOMIC | 1 | MOD-002 | 02-modules/MOD-002/MODULE_SPEC.md | DAILY 节… | 保留 |
| REQ-BASE-034 | 渲染系统（三层合成管线） | COMPOSITE | 4 | MOD-004 | 02-modules/MOD-004/MODULE_SPEC.md | layout 10475、buildPic 10521、render 12500… | 拆分为 4 条原子需求（034.1-034.4） |
| REQ-BASE-035 | 输入系统（DOM+托盘双链） | COMPOSITE | 3 | MOD-003 | 02-modules/MOD-003/MODULE_SPEC.md | CONTROLS 13648、renderTray 绑定 10620 附近；A … | 拆分为 3 条原子需求（035.1-035.3） |
| REQ-BASE-036 | 音频触发系统 | COMPOSITE | 3 | MOD-009 | 02-modules/MOD-009/MODULE_SPEC.md | SOUND 10393-10722；B 级音效映射表（GTA-1 §音频）… | 拆分为 3 条原子需求（036.1-036.3） |
| REQ-BASE-050 | 程序化像素画 | COMPOSITE | 3 | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | FOODS build 71-8481、drawArt 12731；A 级 60… | 拆分为 3 条原子需求（050.1-050.3） |
| REQ-BASE-051 | 字体三槽位本地化 | ATOMIC | 1 | MOD-004 | 02-modules/MOD-004/MODULE_SPEC.md | fonts.css；A 级 197 引用完整（GTA-5 资源闭包）… | 保留（变体可整体替换字体族） |
| REQ-BASE-052 | 程序化精灵 | COMPOSITE | 3 | MOD-004 | 02-modules/MOD-004/MODULE_SPEC.md | ANT SPRITE 10432、KEY_PX 8486… | 拆分为 3 条原子需求（052.1-052.3） |
| REQ-BASE-053 | 地面配色（buildGround 11 色） | COMPOSITE | 1 | MOD-004 | 02-modules/MOD-004/MODULE_SPEC.md | buildGround 10521 段；A 级 11 色替换生效（GTA-5 横… | 拆分为 2 条原子需求（053.1-053.2） |
| REQ-BASE-060 | 双屏 SPA 与浮层体系 | COMPOSITE | 2 | 04-ui-design | 04-ui-design/UI_GLOBAL_STANDARDS.md | UI-PAGE-INVENTORY；A 级双屏切换与教学卡（GTA-1/5）… | 拆分为 2 条原子需求（060.1-060.2） |
| REQ-BASE-061 | 主题 CSS 变量（:root 13 项） | ATOMIC | 1 | 04-ui-design | 04-ui-design/UI_GLOBAL_STANDARDS.md | :root 53-70；A 级 9 变量替换生效（GTA-4/5）… | 保留（变体经 theme.root 替换） |
| REQ-BASE-062 | 弹性布局与移动端适配 | COMPOSITE | 3 | 04-ui-design | 04-ui-design/UI_GLOBAL_STANDARDS.md | layout 10475；A 级移动端可玩判定（GTA-5）… | 拆分为 3 条原子需求（062.1-062.3） |
| REQ-BASE-070 | 统计上报（可选层） | COMPOSITE | 5 | MOD-010 | 02-modules/MOD-010/MODULE_SPEC.md | LEVEL FLOW 10388-10430；A 级换域零请求（GTA-2/5）… | 拆分为 5 条原子需求（070.1-070.5） |
| REQ-BASE-071 | 广告系统（可选层） | COMPOSITE | 5 | MOD-010 | 02-modules/MOD-010/MODULE_SPEC.md | CONTROLS 广告段 13648-13824；A 级无广告全通（GTA-2/… | 拆分为 5 条原子需求（071.1-071.5） |
| REQ-BASE-072 | 微信入口（可选层） | COMPOSITE | 2 | MOD-010 | 02-modules/MOD-010/MODULE_SPEC.md | WECHAT 13581-13645；A 级 CSS 隐藏生效（GTA-5 di… | 拆分为 2 条原子需求（072.1-072.2） |
| REQ-BASE-073 | 旧域存档迁移 | ATOMIC | 1 | MOD-007 | 02-modules/MOD-007/MODULE_SPEC.md | importMoved 10358… | 保留（变体可复用同型迁移） |
| REQ-BASE-080 | 确定性引擎不可变 | ATOMIC | N/A | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | TICK 10911；A 级 speed 等价… | 保留（不可变约束） |
| REQ-BASE-081 | 主链不可随意重构 | ATOMIC | N/A | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | takeBox→step→findTarget→bite→胜负… | 保留（变体触碰需全回归） |
| REQ-BASE-082 | 可解性自验纪律 | ATOMIC | N/A | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | deal fastSim 留一槽自验；SOLVED 绑定… | 保留（变体关卡沿用） |
| REQ-BASE-083 | 存档键隔离 | ATOMIC | N/A | MOD-007 | 02-modules/MOD-007/MODULE_SPEC.md | 键族整体替换… | 保留（A 级零残留） |
| REQ-BASE-084 | pal 字符集约束 | ATOMIC | N/A | MOD-006 | 02-modules/MOD-006/MODULE_SPEC.md | build 输出 ⊆ pal 键… | 保留（违反即画洞） |
| REQ-BASE-085 | 机制钩子串改动需全回归 | ATOMIC | N/A | MOD-005 | 02-modules/MOD-005/MODULE_SPEC.md | takeBox/step 钩子串… | 保留（变更门槛） |

## 3. 原子需求全清单（拆分明细）

> 编号规则：`REQ-BASE-<母>.<序>`；每条 = 一个可独立验收的行为。

### REQ-BASE-003 运行环境（静态 HTTP/离线静默）（00-overview）

- **REQ-BASE-003.1** 静态 HTTP 运行
- **REQ-BASE-003.2** 外联失败静默不影响游玩

### REQ-BASE-005 菜单与关卡选择（MOD-001）

- **REQ-BASE-005.1** 品牌区展示（英文像素字+中文标题+描述）
- **REQ-BASE-005.2** 章节分组标题渲染（CHAPTERS 表驱动）
- **REQ-BASE-005.3** 关卡卡片网格（缩略图/NO.XX/星数或 LOCKED/关名/难度 tag）
- **REQ-BASE-005.4** 缩略图懒加载（IntersectionObserver 900px）
- **REQ-BASE-005.5** 解锁判定（前置关 stars≥1；深链无视解锁）
- **REQ-BASE-005.6** 总星数显示（FOODS.length×3）
- **REQ-BASE-005.7** 每日一关卡（期数/关名/状态/开始按钮）
- **REQ-BASE-005.8** 音乐开关（持久化 cc-music）
- **REQ-BASE-005.9** 深链 #level-N 直达

### REQ-BASE-006 关卡进入与流程（MOD-001）

- **REQ-BASE-006.1** openLevel 校验索引范围并切 screen=game
- **REQ-BASE-006.2** loadLevel 构建运行时 LV（棋盘 TypedArray/槽位/机制状态）
- **REQ-BASE-006.3** layout 几何计算与 groundCache/picCache 重建
- **REQ-BASE-006.4** 教学卡触发（maybeIntro→introBox，paused 冻结）
- **REQ-BASE-006.5** HUD 初始化（剩余/关名/道具栏/难度弧）
- **REQ-BASE-006.6** URL 深链 #level-N 与 ?daily 分流（boot）

### REQ-BASE-007 HUD 与结算界面（MOD-007）

- **REQ-BASE-007.1** HUD 实时更新（剩余格数/关名 tier 色/难度弧/道具计数/速度显示）
- **REQ-BASE-007.2** 胜利结算（星数=3-usedBoost clamp 1-3、方块数、用时、完美标记）
- **REQ-BASE-007.3** 失败结算（原因文案+救援按钮：加槽/随手拿/时间回溯）
- **REQ-BASE-007.4** 广告插播位（winBreakThen：WEBADS 存在时先 brk）

### REQ-BASE-008 存档系统（MOD-007）

- **REQ-BASE-008.1** 主存档键 crumb-colony-v2（stars/inv/seen/daily/invCut）
- **REQ-BASE-008.2** 附属键族（cc-att/cc-pid/cc-music/crumb-colony-lang）
- **REQ-BASE-008.3** persist 全程 try/catch（隐私模式静默）
- **REQ-BASE-008.4** 旧域迁移 #import=<base64url> 一次性合并（stars/inv 取大、seen/daily 并集）
- **REQ-BASE-008.5** 变体契约：键族整体可配置隔离（GTA-5 实测 21 处替换）

### REQ-BASE-009 教学引导系统（MOD-008）

- **REQ-BASE-009.1** 新机制教学卡（introNext：每日首个未见/普通关 F.intro；paused 冻结）
- **REQ-BASE-009.2** 道具卡（NEW BOOSTER，同一 introBox，introOk 走 coachRun）
- **REQ-BASE-009.3** 新手 coach（li===0 且未见 coach：COACH1 步骤表，coachBlocks 只放行目标列）
- **REQ-BASE-009.4** 卡住提示 stuckNote（li≤3 或未见教程时提示 ideal 方向）

### REQ-BASE-010 每日一关调度（MOD-002）

- **REQ-BASE-010.1** 纯函数确定性抽取（dailyLevel(day)：池+60 天 GAP+日期哈希）
- **REQ-BASE-010.2** 双池（DAILY_EASY/DAILY_HARD，周三/周日困难池 DAILY_HARD_DAYS=[3,0]）
- **REQ-BASE-010.3** 期数（DAILY_EPOCH 起算）与试玩标记（早于 DAILY_FROM）
- **REQ-BASE-010.4** 每日关不动 stars、不给道具（独立记录 daily）
- **REQ-BASE-010.5** 变体契约：池必须为变体 slug（否则炸 boot，GTA-3 实测）

### REQ-BASE-011 攻略与帮助系统（MOD-008）

- **REQ-BASE-011.1** 关卡攻略页（WALKTHROUGH：每关附 SOLVED 验证解序列可视化）
- **REQ-BASE-011.2** 局内提示（tapHint：HINTS_PER_LEVEL=2，高亮 ideal 下一步，不改规则）
- **REQ-BASE-011.3** 时间回溯（RESCUE：快照链+fastSim 粗筛+playOutG 真实校验的着陆点搜索）

### REQ-BASE-020 取盒规则（判定链）（MOD-003）

- **REQ-BASE-020.1** 仅前排可点（k=0；handMode 除外）
- **REQ-BASE-020.2** 锁定盒拒绝（toast+音效+日志 .L）
- **REQ-BASE-020.3** 排号未到拒绝（queueWaits，.Q）
- **REQ-BASE-020.4** 天平不平衡拒绝（scaleBuzz）
- **REQ-BASE-020.5** 连体盒：两盒同前排+两空槽才可取，一起进槽一起离场
- **REQ-BASE-020.6** 槽满/点单不符拒绝（ticketSlot，.F）
- **REQ-BASE-020.7** 随手拿道具启用后排（handMode 消耗 inv.hand）
- **REQ-BASE-020.8** 隐藏盒可正常取（? 显示不阻断）
- **REQ-BASE-020.9** 取盒步骤日志（t/x 编码，供回放与统计）

### REQ-BASE-021 蚂蚁行军与啃食（MOD-005）

- **REQ-BASE-021.1** 固定步长推进（TICK=1/120，RUSH=8 只改节奏）
- **REQ-BASE-021.2** 出蚁节奏（exitGap=1.35 体长/ANT_SPEED）
- **REQ-BASE-021.3** reserved 占位（防多蚂蚁同格）
- **REQ-BASE-021.4** BFS/Dijkstra 寻路（lane+已吃区 dist0；翻越代价 14 climb；帽子 warp；磁铁修正）
- **REQ-BASE-021.5** 到态咬食（bite 三分支：大块/覆盖层 peel/普通 eatCell）
- **REQ-BASE-021.6** 搬回与计数（left--；清零触发胜利检查）
- **REQ-BASE-021.7** 负缓存 tgtNone（ver/tgtVer 失效策略）

### REQ-BASE-022 胜负判定（MOD-005）

- **REQ-BASE-022.1** 胜利：left===0 且 ants/keys/特效全静（500ms 延迟结算）
- **REQ-BASE-022.2** 失败：idle 且无可取且无道具救援（canBite/canTake/pairsOnly/handHelps）
- **REQ-BASE-022.3** RUSH：托盘空后 8 倍速收尾（不改结局）

### REQ-BASE-023 确定性引擎（TICK 整格时钟）（MOD-005）

- **REQ-BASE-023.1** 蚂蚁计时按棋盘格数（u 累加），与像素/帧时/随机无关

### REQ-BASE-024 玩法机制目录（40 机制）（MOD-006）

- **REQ-BASE-024.1** 每机制一条原子需求（MECH-001~040，见 05-game-rules 特殊机制表）
- **REQ-BASE-024.2** 机制启用判定 levelMechs(LV) 按结构特征

### REQ-BASE-030 关卡定义六要素（MOD-006）

- **REQ-BASE-030.1** id/name/diff.tier/diff.seed/pal/chunk/hidden/build 六要素
- **REQ-BASE-030.2** 机制标志可选集（keys/ice/web/bigs/hats/...）
- **REQ-BASE-030.3** pal 字符集必须 ⊆ build 输出字符（REQ-BASE-084 落地点）

### REQ-BASE-031 关卡生成算法（MOD-006）

- **REQ-BASE-031.1** 种子确定性 rng(9173+(F.sl??li)*7919+attempt*104729+T.seed*7)
- **REQ-BASE-031.2** peel 计划器（外向内成盒，同色合并，chunk 加权随机）
- **REQ-BASE-031.3** deal 布局（4 行分配+chaos 漂移+hidden/locked/link 铺设）
- **REQ-BASE-031.4** 可解性自验（fastSim ideal 留一槽，80 次；tuned tier sensible 胜率 200×16）
- **REQ-BASE-031.5** fromLayout 离线布局支持（盒数校验）
- **REQ-BASE-031.6** attempt 0-30 重试与 normal 兜底

### REQ-BASE-032 指纹与验证纪律（MOD-006）

- **REQ-BASE-032.1** levelPrint 全量指纹（djb2，含画作/托盘/机制标记）
- **REQ-BASE-032.2** 无验证解不上线纪律（SOLVED 与指纹绑定）

### REQ-BASE-033 求解器与回放原语（MOD-005）

- **REQ-BASE-033.1** fastSim rules-only 快进模拟（预筛）
- **REQ-BASE-033.2** smartPlay/fogPlay look-ahead 玩家
- **REQ-BASE-033.3** playOutG 真实引擎回放校验（原作 verify 纪律）
- **REQ-BASE-033.4** RESCUE 局内时间回溯（fastSim 粗筛+真实校验着陆）

### REQ-BASE-040 LV 运行时数据模型（03-system-design）

- **REQ-BASE-040.1** cell/under/under2/hp/plan/cols/keys/bigs/E 等字段集

### REQ-BASE-041 FOODS/CHAPTERS/save/SOLVED 数据结构（03-system-design）

- **REQ-BASE-041.1** 四类持久/静态结构定义

### REQ-BASE-042 全局局内状态变量集（03-system-design）

- **REQ-BASE-042.1** screen/LV/grid/slots/ants/ver/left 等变量集

### REQ-BASE-043 每日调度数据（MOD-002）

- **REQ-BASE-043.1** EPOCH/FROM/GAP/HARD_DAYS/池表/dailySeq

### REQ-BASE-034 渲染系统（三层合成管线）（MOD-004）

- **REQ-BASE-034.1** groundCache 静态底图（layout 触发重建）
- **REQ-BASE-034.2** picCache 画作离屏（bite 逐格增量重绘）
- **REQ-BASE-034.3** 机制层按需叠加（keys/bigs/web/gates/mold/mirror/tide/snow/cracker）
- **REQ-BASE-034.4** imageSmoothingEnabled=false 像素锐利与 dpr 缩放

### REQ-BASE-035 输入系统（DOM+托盘双链）（MOD-003）

- **REQ-BASE-035.1** HUD/道具/按钮 DOM onclick 直绑
- **REQ-BASE-035.2** 托盘 .box.front 点击 → tapBox → takeBox
- **REQ-BASE-035.3** 首次 pointerdown/keydown 唤醒 AudioContext

### REQ-BASE-036 音频触发系统（MOD-009）

- **REQ-BASE-036.1** Sound.blip 程序化音效（频率/波形/延迟参数表）
- **REQ-BASE-036.2** 取盒/啃食/胜负/解锁等事件音效映射
- **REQ-BASE-036.3** BGM probe 状态驱动（menu/level/win/lose+章节+tension）

### REQ-BASE-050 程序化像素画（MOD-006）

- **REQ-BASE-050.1** build() 原语组合生成（mkGrid/paint/outline/inE/inTri/hash）
- **REQ-BASE-050.2** pal 字符集约束
- **REQ-BASE-050.3** 菜单缩略图运行时绘制（drawArt）

### REQ-BASE-051 字体三槽位本地化（MOD-004）

- **REQ-BASE-051.1** Silkscreen/ZCOOL/Noto Sans SC 本地化（fonts.css+193 woff2）

### REQ-BASE-052 程序化精灵（MOD-004）

- **REQ-BASE-052.1** 蚂蚁 drawAnt 程序化绘制
- **REQ-BASE-052.2** KEY_PX/LOCK_PX 像素行表（可替换）
- **REQ-BASE-052.3** 道具图标 drawBoostArt/svgOf

### REQ-BASE-053 地面配色（buildGround 11 色）（MOD-004）

- **REQ-BASE-053.1** 地面噪声 6 色 + 石子 1 色 + 画框 2 色 + 洞口 3 色

### REQ-BASE-060 双屏 SPA 与浮层体系（04-ui-design）

- **REQ-BASE-060.1** #menu/#game 双屏切换
- **REQ-BASE-060.2** 浮层体系（#introBox/#winBox/#loseBox/#dailyBox/#adBox/#coach）

### REQ-BASE-061 主题 CSS 变量（:root 13 项）（04-ui-design）

- **REQ-BASE-061.1** 13 个 :root 变量全经 var() 消费

### REQ-BASE-062 弹性布局与移动端适配（04-ui-design）

- **REQ-BASE-062.1** #stage 弹性 + ResizeObserver 重算 geo
- **REQ-BASE-062.2** dpr 1-2 缩放
- **REQ-BASE-062.3** 375×667 竖屏验证

### REQ-BASE-070 统计上报（可选层）（MOD-010）

- **REQ-BASE-070.1** STAT 域名门禁（非原作域全静默）
- **REQ-BASE-070.2** sendBeacon /api/ev 事件上报
- **REQ-BASE-070.3** /api/run 步骤日志（t/x/g/u/s/r/h 编码可回放）
- **REQ-BASE-070.4** GA4 level_start/level_complete
- **REQ-BASE-070.5** 漏斗 trackFunnel（一次性 seen 标记）

### REQ-BASE-071 广告系统（可选层）（MOD-010）

- **REQ-BASE-071.1** 双路适配（PORTAL SDK/WEBADS）
- **REQ-BASE-071.2** 胜利插播 winBreakThen
- **REQ-BASE-071.3** 道具补给 rewarded（adBox 确认+120s 守卫）
- **REQ-BASE-071.4** GAME_AD_HOOKS 暂停钩子
- **REQ-BASE-071.5** 无广告环境完整降级

### REQ-BASE-072 微信入口（可选层）（MOD-010）

- **REQ-BASE-072.1** 三组件动态插入（wxside/wx-chip/wxnudge）
- **REQ-BASE-072.2** WX_NAME/WX_IMG 常量

### REQ-BASE-073 旧域存档迁移（MOD-007）

- **REQ-BASE-073.1** #import=<base64url> 一次性合并（stars/inv 取大、seen/daily 并集、lang/music/pid 补缺）

## 4. Batch 2 完成标准对照（8 项）

| # | 标准 | 状态 | 证据 |
|---|------|------|------|
| 46 条母需求全部有处理结果（无静默遗漏） | ✅ 46/46 | 本文档 §2 |
| 每条需求有明确模块归属（跨模块标主责任） | ✅ 46/46 | §2 Module 列 |
| 复合需求完成拆分或明确保留理由 | ✅ 23 条 COMPOSITE 拆为 116 条原子；3 条 OVERVIEW 叙述保留 | §3 |
| 每条需求有对应文档章节 | ✅ 46/46 Document Anchor | §2 |
| 重要需求有源码或运行时证据 | ✅ 46/46（B/A 级） | §2 Evidence 列 |
| 重要需求有验收条件 | ⚠️ 母需求级验收已覆盖（各 FM/MOD 验收节）；原子级 TC 编号待 Batch 3 Skill 编排时绑定 | §3 行为描述即判据草案 |
| 跨模块依赖有明确关联 | ✅ 模块依赖在 03-system-design/SDD_ARCHITECTURE + 各 MOD §9 | GAME_SPEC |
| 文档矛盾 0 项未解决 | ✅ 一致性检查通过（指纹判据降级 INFO 为已记录决定，非矛盾） | DOCUMENT_AUDIT §4 |

**结论**：8 项中 7 项 ✅、1 项 ⚠️（原子级 TC 编号绑定属 Batch 3 Skill 编排交付，行为判据已在 §3 提供）。

## 5. 需求归属分布（原子行为数 / 模块）

| 模块 | 原子行为数 |
|------|-----------|
| 04-ui-design UI 设计（全局） | 6 |
| MOD-006 关卡系统 | 16 |
| MOD-001 启动与菜单系统 | 15 |
| MOD-010 外联与平台 | 12 |
| MOD-003 托盘与取盒输入 | 12 |
| MOD-008 教学引导与救援 | 7 |
| MOD-005 核心游戏逻辑 | 15 |
| MOD-002 每日一关 | 6 |
| MOD-004 游戏棋盘与渲染 | 9 |
| 00-overview 游戏概述（全局） | 2 |
| 03-system-design 系统设计（全局数据模型） | 3 |
| MOD-007 结算与存档 | 10 |
| MOD-009 音频系统 | 3 |
