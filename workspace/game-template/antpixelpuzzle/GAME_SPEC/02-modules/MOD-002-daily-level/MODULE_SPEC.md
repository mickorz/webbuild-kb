# MOD-002 关卡选择与每日一关

> 状态：Base（基座全量继承）· 来源：REQ-BASE-010、REQ-BASE-006 · 源码：DAILY 节 10281-10315、dailyCard/menuPlace 12934

## 1. 功能目标与职责

每日一关：全玩家同一天同一关（纯函数调度，无服务器依赖）；含期数/ streak/记录卡/分享。

## 2. 调度规则（纯函数，可离线复算）

- `dailyDay(ms)`：北京时间（UTC+8）天数。
- 期数：`dailyNo = day - DAILY_EPOCH + 1`（DAILY_EPOCH=2026-09-30，第 1 期）。
- 抽取起点：DAILY_FROM=2026-07-01（之前日期复用首轮序列）。
- 池：DAILY_EASY（normal/进阶，排除前 4 关与机制引入关）与 DAILY_HARD（困难，周三/周日 DAILY_HARD_DAYS=[3,0]）——**池是关卡 id 列表**（加关不挪日程）。
- 不重复窗：DAILY_GAP=60 天；每天从「最久未出」的前 5 个中按日期哈希取 1。
- `dailyLevel(day)` 确定性：同一天全玩家同关（A 级：变体实测抽取命中池内关）。

## 3. 输入 / 输出 / 状态变化

- 输入：日期、池表、FOODS（id→索引映射）。输出：当日关卡索引 + daily 上下文 `{day,key,n,li,counted}`。
- 每日关规则：不动 save.stars、不给道具/奖励；胜利写 save.daily（w/s/t/b/r/h）。
- 分享：结果卡（第 42 期/关名/星数）。

## 4. 边界情况

- 日期早于 DAILY_FROM：复用首轮序列。
- 池不满足 GAP：取最久未出者兜底（tools/check-daily.mjs 两年校验无此情况）。
- **变体契约（关键）**：DAILY_EASY/HARD 必须替换为变体关卡 slug，否则 renderMenu→dailyCard 查池失败 → 空引用 → boot 中断（GTA-3 实测炸机）。

## 5. 验收条件

- 每日抽取命中变体关卡（A 级：抽取=L5 tangfish）。
- 每日胜利只写 daily 记录、不改 stars。

## 6. 源码证据

DAILY_EPOCH/FROM/GAP/HARD_DAYS 10284、池表 10290-10291、dailyLevel 10294-10309、levelMechs 10325、introNext 10360。


---

## 文档族（本模块）

- MODULE_SPEC.md（本文档，功能需求）
- SDD.md（源码事实与系统设计）
- ACCEPTANCE.md（验收标准）
- UI_DESIGN.md / RULES.md（适用时）

## 关联

- 全局流程：01-core-flows/GAME_CORE_FLOW.md
- 全局 SDD：03-system-design/SDD_OVERVIEW.md
- 追踪：10-traceability/REQUIREMENT_TRACEABILITY.md（REQ-BASE 分布矩阵）


## §4A 原子需求清单（GTA-6 Batch 2 原子性审计产出）

> 来源：REQ-BASE 母需求拆分；每条 = 一个可独立验收的行为。完整审计见 10-traceability/REQUIREMENT_ATOMICITY_AUDIT.md。

- **REQ-BASE-010.1** 纯函数确定性抽取（dailyLevel(day)：池+60 天 GAP+日期哈希）（追溯：REQ-BASE-010）
- **REQ-BASE-010.2** 双池（DAILY_EASY/DAILY_HARD，周三/周日困难池 DAILY_HARD_DAYS=[3,0]）（追溯：REQ-BASE-010）
- **REQ-BASE-010.3** 期数（DAILY_EPOCH 起算）与试玩标记（早于 DAILY_FROM）（追溯：REQ-BASE-010）
- **REQ-BASE-010.4** 每日关不动 stars、不给道具（独立记录 daily）（追溯：REQ-BASE-010）
- **REQ-BASE-010.5** 变体契约：池必须为变体 slug（否则炸 boot，GTA-3 实测）（追溯：REQ-BASE-010）
- **REQ-BASE-043.1** EPOCH/FROM/GAP/HARD_DAYS/池表/dailySeq（追溯：REQ-BASE-043）

