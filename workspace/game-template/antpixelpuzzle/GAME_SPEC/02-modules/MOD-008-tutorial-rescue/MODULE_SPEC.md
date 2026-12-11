# MOD-008 教学引导与救援

> 状态：Base（基座全量继承）· 来源：REQ-BASE-009、REQ-BASE-011、REQ-BASE-081 · 源码：maybeIntro 13116、coachStart/coachBlocks 10212-10244、RESCUE 12233-12496

## 1. 教学卡系统（#introBox）

- 触发：`maybeIntro()` → introNext()：每日关取 levelMechs(LV) 首个未见机制；普通关取 F.intro（机制引入关专属卡）。introNext 为空 → maybeBoostCard()（NEW BOOSTER 道具卡，同一 #introBox）。
- 卡片：`paused=true` 阻断操作；「知道了」→ introOk 回调（seen 标记 + persist）→ 递归 maybeIntro（每日关可连出多张，实测 4 连）。
- seen 持久化到 save.seen（A 级：初始 seen 含 m1/link/key/ice/arc/belt）。

## 2. 新手教练（coach）

- 触发：coachStart——仅 `li===0 && !seen.coach && stars[0]===0`。
- 步骤：COACH1 步骤表（point/tap/note 类型）；`coachBlocks(ci,k)`：coach 激活且为 tap 步骤时**只放行目标列**。
- 完成回调：`seen.coach=1` + 目标 toast。

## 3. 提示（hint）

- HINTS_PER_LEVEL=2；tapHint → 高亮指向 ideal 下一步（不改规则）。

## 4. 时间回溯（RESCUE）

- 入口：失败界面 loseRw → startRewind。
- 机制：把玩家已走的每步快照（simState/snaps）；rewindG 在 REWIND_MS=6s 预算内**从后往前**逐点搜索：每点先 fastSim 粗筛（ideal 不可通则跳过），再 playOutG **真实引擎回放校验**；找到「后续必胜」的最晚着陆点 → 静默重放该序列（replaying=true，不计统计）。
- 预算参数可被测试置 0（REWIND_MS/GRACE/FIND/FIRST）。
- **A 级**：本机制的「fastSim 粗筛 + 真实回放确认」两层结构是变体验证管线的设计来源（GTA-5 解生成采用同型两段式）。

## 5. 边界情况

- quiet 模式（loadLevel(true)）跳过教学/coachStart/track——求解器与回放不受教学阻断。
- seen 是跨关持久的教学去重。

## 6. 验收条件

- 教学卡按序出现且可关（A 级：实测 4 连教学）。
- 道具卡引入的 coach 为 point 型，不阻断任意列点击。

## 7. 源码证据

maybeIntro 13116、introOk 绑定 13211、coachStart 10212、coachBlocks 10244、rewindG 12359、playOutG 12307。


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

- **REQ-BASE-009.1** 新机制教学卡（introNext：每日首个未见/普通关 F.intro；paused 冻结）（追溯：REQ-BASE-009）
- **REQ-BASE-009.2** 道具卡（NEW BOOSTER，同一 introBox，introOk 走 coachRun）（追溯：REQ-BASE-009）
- **REQ-BASE-009.3** 新手 coach（li===0 且未见 coach：COACH1 步骤表，coachBlocks 只放行目标列）（追溯：REQ-BASE-009）
- **REQ-BASE-009.4** 卡住提示 stuckNote（li≤3 或未见教程时提示 ideal 方向）（追溯：REQ-BASE-009）
- **REQ-BASE-011.1** 关卡攻略页（WALKTHROUGH：每关附 SOLVED 验证解序列可视化）（追溯：REQ-BASE-011）
- **REQ-BASE-011.2** 局内提示（tapHint：HINTS_PER_LEVEL=2，高亮 ideal 下一步，不改规则）（追溯：REQ-BASE-011）
- **REQ-BASE-011.3** 时间回溯（RESCUE：快照链+fastSim 粗筛+playOutG 真实校验的着陆点搜索）（追溯：REQ-BASE-011）

