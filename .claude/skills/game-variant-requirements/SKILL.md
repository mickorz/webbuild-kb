---
name: game-variant-requirements
version: 0.4.0
display_name: 变体需求推导
display_name_en: Game Variant Requirements
description: >
  Derive a complete variant-game requirements specification from a game template
  requirements base document (GAME_TEMPLATE_REQUIREMENTS.md) plus a raw product
  brief (variant-brief.md). Performs requirement mapping to base modules,
  inheritance/replacement/extension/removal/conflict/completeness analysis, and
  emits a numbered full product spec (REQ-INHERIT/MODIFY/ADD/REMOVE) with a
  requirement traceability matrix — a standalone spec an implementation Agent
  can execute without guessing what to inherit.
description_zh: >-
  从游戏模板需求基座文档 + 原始产品需求（variant-brief.md）推导完整的变体游戏
  需求规格：需求映射到基座模块、继承/替换/扩展/删除/冲突/完整性分析，输出
  带编号的完整目标产品定义（REQ-INHERIT/MODIFY/ADD/REMOVE）与需求追踪矩阵——
  可独立交给实现 Agent 执行，无需猜测继承范围。
---

# 变体需求推导（game-variant-requirements）

Game Template Factory v0.4 阶段二：**基座需求 + 产品原始需求 → 完整变体需求规格**。
本 skill 不看源码（源码分析归 `game-template-analysis`），只做需求层的推导与组合。

## 输入

| 输入 | 说明 |
|------|------|
| `GAME_TEMPLATE_REQUIREMENTS.md` | 基座文档（阶段一产物，12 章，REQ-BASE-* 编号，含可变边界矩阵） |
| `variant-brief.md` | 产品方原始需求（需求语言，非技术方案） |

## 输出

`<VARIANT_ID>_REQUIREMENTS.md`——**完整目标产品规格**（不是差异清单）：

```
一、产品概述
二、继承原游戏的需求（REQ-INHERIT-*：逐条映射基座模块 + 验收标准）
三、修改原游戏的需求（REQ-MODIFY-*：基座映射 + 实现方式 + 验收标准）
四、新增需求（REQ-ADD-*）
五、删除需求（REQ-REMOVE-*：映射基座 + 删除后影响分析）
六、模块实现要求（玩法/美术/UI/主题/存档/关卡数据）
七、资源需求
八、兼容性约束
九、验收标准（编号门槛表）
十、待确认问题
十一、需求追踪矩阵（REQ → 实现位置 → 证据，实现阶段回填）
```

## 推导过程（八步，逐项回答）

| 步骤 | 回答的问题 |
|------|-----------|
| 需求映射 | 每条原始需求对应基座哪个模块（REQ-BASE-*）？ |
| 继承分析 | 哪些基座功能**直接保留**（含隐性继承：玩家默认预期的功能）？ |
| 替换分析 | 哪些模块需要替换内容/数据？ |
| 扩展分析 | 是否需要基座没有的新能力？ |
| 删除分析 | 哪些原有功能要移除？删除后的影响（空引用/死代码/布局空洞）？ |
| 冲突检查 | 新需求是否与基座不可变约束（第 11 章）冲突？ |
| 完整性检查 | 遍历基座第 2 章「游戏功能」清单，逐项标注继承/修改/删除——**防遗漏** |
| 验收定义 | 每条需求如何证明完成（可执行判据） |

## 推导规则

1. **完整规格原则**：变体需求必须覆盖基座第 2 章「游戏功能」的**每一项**（继承也要显式列出），实现 Agent 不应自行猜测继承范围。
2. **隐性需求挖掘**：原始 brief 的每条需求都可能牵连基座中未提及的模块（例：换主题牵连 canvas 硬编码色、SEO meta、分享文案）——用基座第 7/9 章的资源与外联清单逐项核对。
3. **冲突优先**：与基座第 11 章不可变约束冲突的需求必须显式拒绝或降级，并写入「待确认问题」。
4. **验收前置**：每条需求在推导阶段就定义验收判据（可执行），实现阶段不再发明标准。
5. **证据回填**：追踪矩阵在实现阶段回填「实现位置 + 证据」，推导阶段留空。

## 与其它 Skill 的关系

- 上游：`game-template-analysis`（产出基座文档）
- 下游：`game-variant-implementation`（设计待定：需求文档 + 原始源码 → 变体程序，Engine Profile 适配实现层）

## 已验证样本

- 基座：`dev-docs/research/game-template/antpixelpuzzle/GAME_TEMPLATE_REQUIREMENTS.md`（REQ-BASE-001~085）
- 变体需求：`dev-docs/research/game-template/ocean-puzzle/OCEAN_PUZZLE_REQUIREMENTS.md`（27 条 REQ + 追踪矩阵，运行时证据核实通过）
