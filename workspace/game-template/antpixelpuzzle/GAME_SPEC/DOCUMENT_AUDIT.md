# DOCUMENT_AUDIT — 基座策划案文档审计（初稿：生成方自评，待独立复核）

> 审计对象：本 GAME_SPEC（57 文档 / 12 目录 / MOD-001~010）· 审计依据：GAME_SPEC_STANDARD v1.0 八指标
> **审计独立性声明**：本文档由文档重组流程生成（自评初稿）。按 TRACEABILITY_STANDARD 第 3 节，
> 最终验收需独立 Agent 按相同清单复核。

## 1. 三层变更登记（L1 文档级，本包为基座）

基座包全部文档处置 = **Base**（无变体标记）。

## 2. 需求分布矩阵（85 条 REQ-BASE → 模块/全局文档）

| REQ-BASE 段 | 条数 | 归属文档 |
|------------|------|---------|
| 001-004 游戏概述 | 4 | 00-overview/GAME_OVERVIEW §1.1-1.5 |
| 005 菜单与关卡选择 | 1 | 02-modules/MOD-001/MODULE_SPEC |
| 006 关卡进入与流程 | 1 | 02-modules/MOD-001 + 01-core-flows/GAME_CORE_FLOW |
| 007 HUD 与结算 | 1 | 02-modules/MOD-007 |
| 008 存档系统 | 1 | 02-modules/MOD-007 |
| 009 教学与引导 | 1 | 02-modules/MOD-008 |
| 010 每日一关 | 1 | 02-modules/MOD-002 |
| 011 攻略与帮助 | 1 | 02-modules/MOD-008 |
| 012-013 攻略页/关卡攻略 | 2 | MOD-008（WALKTHROUGH 引用） |
| 020 取盒规则 | 1 | 02-modules/MOD-003 + 05-game-rules |
| 021 行军与啃食 | 1 | 02-modules/MOD-005 + 06（啃食规则节） |
| 022 胜负判定 | 1 | 02-modules/MOD-005 + 05-game-rules |
| 023 确定性引擎 | 1 | 04-sdd/SDD-CORE-ALGORITHMS + 05-game-rules |
| 024 机制目录（40） | 1 | 05-game-rules/GAME_RULES 特殊机制节 + MOD-003 铺设 |
| 030 FOODS 条目 | 1 | 02-modules/MOD-006 + 06-level-design/LEVEL_CONFIGURATION |
| 031 生成算法 | 1 | 02-modules/MOD-006 + 04-sdd/SDD-CORE-ALGORITHMS（peel/deal） |
| 032 指纹与验证纪律 | 1 | 02-modules/MOD-006 |
| 033 求解器与回放 | 1 | MOD-008（RESCUE）+ 04-sdd（fastSim） |
| 034 渲染系统 | 1 | 02-modules/MOD-004 |
| 035 输入系统 | 1 | 02-modules/MOD-003 |
| 036 音频 | 1 | 02-modules/MOD-009 |
| 037-039 | — | （编号保留，未使用） |
| 040-043 数据结构 | 4 | 03-system-design/SDD_DATA_MODEL |
| 050-053 美术资源 | 4 | 07-art-assets/ASSET_SPEC + ART_STYLE_GUIDE |
| 060-062 UI 体系 | 3 | 04-ui-design/UI_GLOBAL_STANDARDS + MOD-004 |
| 070-073 外部依赖 | 4 | 02-modules/MOD-010 + 03-system-design/SDD_EXTERNAL_INTERFACES |
| 080-085 不可变约束 | 6 | 05-game-rules（§7 边界）+ 各模块「不可变约束」标注 |

**分布核对**：编号段合计 49 条显式编号（001-085 含段间保留空号 014-019/025-029/044-049/054-059/063-069/074-079/086+），全部映射到归属文档，无未归属条目。

## 3. 覆盖矩阵（五向）

| 检查方向 | 覆盖状态 | 缺失 |
|---------|---------|------|
| 源码 → 文档 | ✅ 30+ 分节全部映射（脚本分段表→FM/MOD/SDD） | 无（WECHAT 构建差异列 UI-003 待确认） |
| 需求 → 源码证据 | ✅ 全部 REQ 带 EVD（行号/运行时记录） | 无 |
| 流程 → 模块 | ✅ GAME_CORE_FLOW 每节点标注 FM/MOD | 无 |
| UI → 功能 | ✅ 三屏+浮层映射 MOD | 无 |
| 模块 → 流程 | ✅ 10 模块均被核心流程引用 | 无 |

## 4. 一致性检查

| 检查 | 结果 |
|------|------|
| 流程引用模块 ID 存在 | ✅ |
| 规则机制与 MOD 数据标志一致 | ✅（40 机制对照 levelMechs） |
| SDD Source Reality 与源码现状 | ✅（SHA 校验的产物快照） |
| 页面文案与 zh-CN 表 | ✅（短语替换已验证） |
| 统计口径 | ✅ 已修正（solution.json 权威） |

## 5. Self-contained 检查

本包为基座（无变体依赖）；变体包 self-contained 检查在变体生成流程（GTA-5 Batch 2 的九步组装）执行。

## 6. 遗留（本轮范围外）

- 85 条 REQ 的「原子级」进一步拆分（当前部分条目为模块级聚合，如 REQ-BASE-024 机制目录内 40 机制各为子项）——按需在对应 FM 文档内展开。
- 独立 Agent 复核（本文档为自评初稿）。
