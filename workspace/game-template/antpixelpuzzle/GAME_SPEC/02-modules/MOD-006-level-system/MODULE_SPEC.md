# MOD-006 关卡系统（定义 / 生成 / 指纹 / 解资产）

> 状态：Base（基座全量继承，含可解性自验纪律）· 来源：REQ-BASE-030/031/032/033/040/041/043/082 · 源码：FOODS 673-9083、buildLevel 10022、tryBuild 10106、levelPrint 10031、SOLVED 消费 10422

## 1. 功能目标与职责

把「关卡定义（六要素）」变成「可玩、可验证、可追溯的运行时关卡」。

## 2. 关卡定义六要素（变体输入规范）

`{ id, name, diff:{tier,seed[,layout]}, pal:{字符→hex}, chunk:[min,max], hidden, build() }` + 可选机制标志（keys/ice/web/bigs/hats/magnets/bells/levers/gates/lamps/pops/scale/wrap/noodles/conveyor/tide/snow/molds/zones/bridges/tickets/due/queue/...）。

- tier ∈ TIERS：intro{chaos:0,links:0} / normal{3,0} / adv{7,2,target:.5} / hard{12,3,target:.3} / expert{16,4,target:.15}。
- **变体不需要 layout 与盒子数字**：peel 计划器从画作按 chunk 自动成盒（种子确定性），deal 按行分 4 列 + chaos 洗牌 + 锁/连体铺设。

## 3. 生成算法（tryBuild）

1. `artOf(F)` 执行 build() → 网格字符 → `keys=Object.keys(F.pal)` → `cell[i]=keys.indexOf(...)`（**pal 字符集必须 ⊆ build 输出字符，否则成画洞**）。
2. 机制铺设（web/noodles/crackers/bigs/mirrors/hats/magnets/bells/levers/gates/ice/tide/zones/bridges，各带 guard，字段缺失全跳过）。
3. **peel 计划器**：从外向内按 plan 顺序吃格成盒（`boxes.push({c,n})`），钥匙等埋设位置决定解锁时机。
4. `deal(chaos)`：按 4 行分配洗牌到 4 列 + hidden/locked/link 铺设；**可解性自验**：`fastSim(E,d.cols,baseSlots-1,POLICY.ideal,r)` 留一槽通过才收（80 次尝试）；tuned tier 改用 sensible 胜率匹配 target（200 次 × 16 模拟）。
5. fromLayout：离线调优布局（盒 id 按列），校验 `cols.flat().length===boxes.length`。
6. 失败兜底：buildLevel 30 次 attempt 后降级 `{keys:0,tier:'normal'}`。

## 4. 指纹与解资产（验证纪律）

- `levelPrint(L)`：画作/覆盖/托盘/机制标记的 djb2 全量指纹。
- 构建纪律：**指纹无已验证胜局的关卡拒绝上线**（SOLVED 由 tools/verify.mjs 真机验证后注入）。
- **A 级**：levelPrint(buildLevel(3)) 三次全等；speed=3/30 回放逐位一致（GTA-2/5）。

## 5. 变体生产输入（六要素即全部）

变体关卡定义只需六要素 + 可选机制标志；解序列由求解管线生成（smartPlay → 真实回放校验）后随产物固化（solution.json）。

## 6. 边界情况

- fastSim 偏乐观：候选解必须真实引擎回放通过（GTA-2 19/840、GTA-5 变体 16/60 分歧实测）。
- buildLevel 输出依赖 context 操作历史（loadLevel/fastSim 泄漏，tray 多态）——解生成/校验/重放必须同 context 语义对齐（fp 稳定化循环 + 每关独立 context，GTA-5 Batch 1 落地）。

## 7. 验收条件

- 60 关（变体）全部解生成 + turbo 回放通过（GTA-5 实测）。
- 同 seed 重建指纹一致（GTA-1 A 级）。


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

- **REQ-BASE-024.1** 每机制一条原子需求（MECH-001~040，见 05-game-rules 特殊机制表）（追溯：REQ-BASE-024）
- **REQ-BASE-024.2** 机制启用判定 levelMechs(LV) 按结构特征（追溯：REQ-BASE-024）
- **REQ-BASE-030.1** id/name/diff.tier/diff.seed/pal/chunk/hidden/build 六要素（追溯：REQ-BASE-030）
- **REQ-BASE-030.2** 机制标志可选集（keys/ice/web/bigs/hats/...）（追溯：REQ-BASE-030）
- **REQ-BASE-030.3** pal 字符集必须 ⊆ build 输出字符（REQ-BASE-084 落地点）（追溯：REQ-BASE-030）
- **REQ-BASE-031.1** 种子确定性 rng(9173+(F.sl??li)*7919+attempt*104729+T.seed*7)（追溯：REQ-BASE-031）
- **REQ-BASE-031.2** peel 计划器（外向内成盒，同色合并，chunk 加权随机）（追溯：REQ-BASE-031）
- **REQ-BASE-031.3** deal 布局（4 行分配+chaos 漂移+hidden/locked/link 铺设）（追溯：REQ-BASE-031）
- **REQ-BASE-031.4** 可解性自验（fastSim ideal 留一槽，80 次；tuned tier sensible 胜率 200×16）（追溯：REQ-BASE-031）
- **REQ-BASE-031.5** fromLayout 离线布局支持（盒数校验）（追溯：REQ-BASE-031）
- **REQ-BASE-031.6** attempt 0-30 重试与 normal 兜底（追溯：REQ-BASE-031）
- **REQ-BASE-032.1** levelPrint 全量指纹（djb2，含画作/托盘/机制标记）（追溯：REQ-BASE-032）
- **REQ-BASE-032.2** 无验证解不上线纪律（SOLVED 与指纹绑定）（追溯：REQ-BASE-032）
- **REQ-BASE-050.1** build() 原语组合生成（mkGrid/paint/outline/inE/inTri/hash）（追溯：REQ-BASE-050）
- **REQ-BASE-050.2** pal 字符集约束（追溯：REQ-BASE-050）
- **REQ-BASE-050.3** 菜单缩略图运行时绘制（drawArt）（追溯：REQ-BASE-050）

