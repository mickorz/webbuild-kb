# GAME_SPEC_STANDARD — 游戏策划案文档体系标准 v1.0

> Game Template Factory v0.5 Batch 1 · 两个 Skill（game-template-analysis / game-variant-requirements）共同遵守的文档生产规范。
> 目标：任何 Agent 拿到一套 GAME_SPEC，就能完整理解一款游戏的产品功能、核心流程、系统结构、UI 和规则，**无需重新阅读原始源码**。

## 1. 三原则

1. **按功能模块组织文档**：每个功能模块独立目录与文档，不堆一个大文件。
2. **全局文档负责串联**：核心流程、系统设计、全局 UI、规则、验收负责跨模块关系。
3. **同一套策划案自洽可独立消费**：基座与变体各有完整 GAME_SPEC；变体文档可引用基座作为**来源**，但不得依赖基座**补齐自身的产品定义**（Self-contained 原则）。

## 2. 目录结构（标准骨架）

```
GAME_SPEC/
├── README.md                      # 导航 + 阅读路径 + 与历史产物关系
├── 00-overview/
│   ├── GAME_OVERVIEW.md
│   └── SPEC_INDEX.md
├── 01-core-flows/
│   ├── GAME_CORE_FLOW.md
│   ├── GAME_STATE_FLOW.md
│   └── GAME_EXCEPTION_FLOW.md
├── 02-modules/
│   ├── MOD-001-<模块名>/
│   │   ├── MODULE_SPEC.md
│   │   ├── SDD.md
│   │   ├── UI_DESIGN.md        （有可见 UI 时）
│   │   ├── RULES.md            （有独立规则时）
│   │   └── ACCEPTANCE.md
│   └── MOD-00N-.../
├── 03-system-design/
│   ├── SDD_OVERVIEW.md
│   ├── SDD_ARCHITECTURE.md
│   ├── SDD_DATA_MODEL.md
│   └── SDD_EXTERNAL_INTERFACES.md
├── 04-ui-design/
│   ├── UI_PAGE_INVENTORY.md
│   ├── UI_NAVIGATION_FLOW.md
│   └── UI_GLOBAL_STANDARDS.md
├── 05-game-rules/
│   └── GAME_RULES.md
├── 06-level-design/
│   ├── LEVEL_SPEC.md
│   └── LEVEL_CONFIGURATION.md
├── 07-art-assets/
│   ├── ART_STYLE_GUIDE.md
│   ├── ASSET_INVENTORY.md
│   └── ASSET_SPEC.md
├── 08-audio-animation/
│   ├── AUDIO_SPEC.md
│   └── ANIMATION_SPEC.md
├── 09-acceptance/
│   ├── ACCEPTANCE_TEST_PLAN.md
│   └── REGRESSION_MATRIX.md
├── 10-traceability/
│   ├── REQUIREMENT_TRACEABILITY.md
│   ├── SOURCE_EVIDENCE.md
│   └── UNRESOLVED_ISSUES.md
└── DOCUMENT_AUDIT.md              # 覆盖矩阵与审计（独立审计，非生成方自评）
```

**按需裁剪**：游戏没有复杂关卡系统就不建 06-level-design 独立文档；无独立音频就并入 07/ANIMATION。核心四类（02-modules / 03-system-design / 01-core-flows / 04-ui-design）不可缺。

## 3. 四类文档的分工（互相引用，不可替代）

| 文档 | 回答的问题 |
|------|-----------|
| 功能模块 MODULE_SPEC | 游戏应该具备什么功能（需求语言） |
| SDD | 这些功能在源码中如何组织和实现 |
| 核心流程 | 各功能如何协同完成游戏流程 |
| UI | 玩家实际看到什么、如何操作 |

## 4. 文档质量八指标（验收维度）

| 指标 | 衡量 |
|------|------|
| Source Coverage | 源码功能是否有对应文档 |
| Module Coverage | 功能模块是否完整 |
| Requirement Coverage | 原子需求覆盖是否完整 |
| Flow Coverage | 核心流程是否覆盖 |
| UI Coverage | 可见功能是否有 UI 设计 |
| SDD Coverage | 重要模块是否有系统设计 |
| Traceability | 文档间是否可追踪（ID 引用完整） |
| Consistency | 文档间是否矛盾 |
| Self-contained | 变体是否可脱离基座独立阅读 |

- **代码复用率不是越高越好**：正确复用优先于数字。
- **文档审计独立**：由未参与生成的 Agent/流程执行（DOCUMENT_AUDIT.md），不由生成方自评。

## 5. SDD 三分法（每个 SDD 文档内部强制分区）

| 分区 | 内容 |
|------|------|
| **A. Source Reality** 源码事实 | 文件/函数/调用关系/数据结构/运行时实际行为/配置与资源引用 |
| **B. System Design** 系统设计 | 基于事实整理的模块职责/组件关系/接口/数据流/状态管理 |
| **C. Inference** 设计推断 | 无法从源码确认的意图——单独标注依据与可信度（C 级），禁止与 A/B 混排 |

禁止把推断架构当作源码实际架构；SDD 不是源码逐行解释，只提炼系统设计层信息。

## 6. 原子需求粒度

- 需求拆到「可单独追踪与验收」的粒度（一条 = 一个可验证行为）。
- 例：「游戏开始功能」不是一条需求，而是：点击开始 → 前置检查 → 初始化数据 → 加载关卡配置 → 初始化棋盘 → 进入进行态 → UI 切换——七条原子需求。
- 原子需求分布在**所属模块的 MODULE_SPEC.md 第 4 章**，不集中成清单文件。

## 7. 变体三层变更模型

| 层级 | 对象 | 标记 |
|------|------|------|
| L1 文档级 | 整个文档 | INHERIT / MODIFY / ADD / REMOVE |
| L2 模块级 | 功能模块 | 同上四选一 |
| L3 需求级 | 原子需求 | INHERIT / MODIFY / ADD / REMOVE（无→REMOVE 显式标注，不留空） |

- 三层必须关联：文档标 INHERIT 但内部大量需求 MODIFY = **审计失败项**。
- 跨文档影响分析：修改任一模块必须核对（MODULE_SPEC / SDD / UI / RULES / 核心流程 / 验收）六处引用。

## 8. 基座与变体的生产流程

- **阶段一（基座）九步**：源码与资产盘点（SOURCE_INVENTORY）→ 运行时行为分析（RUNTIME_BEHAVIOR）→ 功能模块识别（产品功能视角，非源码目录）（MODULE_CATALOG）→ 依赖分析 → 模块策划案生产 → 全局文档生产 → 交叉核对 → 需求完整性审计 → 基座冻结（索引+版本+证据+审计）。
- **阶段二（变体）九步**：Brief 解析 → 基座文档映射 → 文档级差异 → 模块级差异 → 原子需求逐项处置 → 流程与架构重推导 → UI/规则/关卡/资源重推导 → 完整 Variant GAME_SPEC 组装 → 一致性与完整性审计。
- 变体 Self-contained：允许引用基座为「来源」，禁止要求读者同时读基座才能理解目标游戏。

## 9. 引用规范

- 文档间引用一律用稳定 ID（见 ID_STANDARD.md），不依赖行号/文件路径。
- 源码证据独立记录：仓库、commit、文件路径、符号名、行号范围（放 SOURCE_EVIDENCE.md，不散落正文）。
