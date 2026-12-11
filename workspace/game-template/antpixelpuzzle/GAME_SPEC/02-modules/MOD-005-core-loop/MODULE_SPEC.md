# MOD-005 核心游戏逻辑（推进 / 寻路 / 啃食 / 胜负）

> 状态：Base（基座全量继承，**不可变约束**）· 来源：REQ-BASE-021、REQ-BASE-022、REQ-BASE-023、REQ-BASE-080 · 源码：advance 10920、step 10925、getBFS 10852、findTarget 10876、bite 11081

## 1. 功能目标与职责

把「盒子入槽」翻译成「蚂蚁行军啃食」的确定性模拟：固定步长推进 → 出蚁 → BFS 寻路 → 到位咬食 → 搬回 → 计数 → 胜负判定。

## 2. 核心算法

- **固定步长**：TICK=1/120；advance 按 speed 累加 accT 逐 TICK 调 step（RUSH=8 倍速时同 tick 数、只改呈现节奏）——**同点击序列跨设备同结局**（A 级：speed3 vs speed30 逐位一致）。
- **寻路**：扩展网格（画框外一圈 lane）；`getBFS(si)` 每槽一路径图（ver 失效缓存）；dist0（沿框/已开通道 BFS）+ climb（翻越代价 14 的 Dijkstra，惰性）；findTarget 带负缓存 tgtNone（ver/tgtVer 失效）。
- **出蚁**：`s.t=exitGap()`（1.35 体长+间隙）倒计时；`reserved[target]++` 占位；`b.n--`。
- **啃食**：bite 三分支（大块/覆盖层 peel/普通 eatCell）；hp 归零触发 checkKeys（钥匙链释放）。
- **蚂蚁状态机**：go（u 累加到 uGo=2+steps+0.42）→ eat（t>0.16/0.3）→ back → 移除 + Sound.pop。

## 3. 胜负判定

- 胜：`left===0 && ants/keys/fx 全静`（10974）。
- 负：idle 时无 canBite、无可取（canTake）、pairsOnly 无解、handHelps 无 → showLose（道具救援按钮：slot/hand/gun/ufo）。

## 4. 确定性保证（不可变约束 REQ-BASE-080）

- 蚂蚁计时按棋盘格数（u），与像素/帧时/随机无关；**A 级**：speed=3 与 speed=30 结果逐位一致（GTA-2/5 验证）。
- Math.random 仅用于视觉相位/粒子，不进逻辑。

## 5. 边界情况

- step 上限 160 tick/帧（防卡死螺旋）；smartPlay/playOutG 循环上限 200-400k 迭代。
- 机制钩子（frost/web/mold/gate/scale/tide/snow）在 step/takeBox 各锚点串行触发。

## 6. 验收条件

- SOLVED 序列回放 100% 胜（原作 840/840，变体 20/20 与 60/60）。
- 逐关指纹稳定收敛（GTA-5 fp 稳定化循环）。

## 7. 源码证据

advance 10920、step 10925-11080、bite 11081-11129、findTarget 10876-10919、PathMap.climb 10840、胜负 10974/10978。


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

- **REQ-BASE-021.1** 固定步长推进（TICK=1/120，RUSH=8 只改节奏）（追溯：REQ-BASE-021）
- **REQ-BASE-021.2** 出蚁节奏（exitGap=1.35 体长/ANT_SPEED）（追溯：REQ-BASE-021）
- **REQ-BASE-021.3** reserved 占位（防多蚂蚁同格）（追溯：REQ-BASE-021）
- **REQ-BASE-021.4** BFS/Dijkstra 寻路（lane+已吃区 dist0；翻越代价 14 climb；帽子 warp；磁铁修正）（追溯：REQ-BASE-021）
- **REQ-BASE-021.5** 到态咬食（bite 三分支：大块/覆盖层 peel/普通 eatCell）（追溯：REQ-BASE-021）
- **REQ-BASE-021.6** 搬回与计数（left--；清零触发胜利检查）（追溯：REQ-BASE-021）
- **REQ-BASE-021.7** 负缓存 tgtNone（ver/tgtVer 失效策略）（追溯：REQ-BASE-021）
- **REQ-BASE-022.1** 胜利：left===0 且 ants/keys/特效全静（500ms 延迟结算）（追溯：REQ-BASE-022）
- **REQ-BASE-022.2** 失败：idle 且无可取且无道具救援（canBite/canTake/pairsOnly/handHelps）（追溯：REQ-BASE-022）
- **REQ-BASE-022.3** RUSH：托盘空后 8 倍速收尾（不改结局）（追溯：REQ-BASE-022）
- **REQ-BASE-023.1** 蚂蚁计时按棋盘格数（u 累加），与像素/帧时/随机无关（追溯：REQ-BASE-023）
- **REQ-BASE-033.1** fastSim rules-only 快进模拟（预筛）（追溯：REQ-BASE-033）
- **REQ-BASE-033.2** smartPlay/fogPlay look-ahead 玩家（追溯：REQ-BASE-033）
- **REQ-BASE-033.3** playOutG 真实引擎回放校验（原作 verify 纪律）（追溯：REQ-BASE-033）
- **REQ-BASE-033.4** RESCUE 局内时间回溯（fastSim 粗筛+真实校验着陆）（追溯：REQ-BASE-033）

