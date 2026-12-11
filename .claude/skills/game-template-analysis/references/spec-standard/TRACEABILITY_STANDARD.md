# TRACEABILITY_STANDARD — 追踪与审计规范 v1.0

> 三层变更模型（文档级/模块级/需求级）+ 覆盖矩阵 + 独立审计。

## 1. 三层变更登记

### L1 文档级变更矩阵（变体 GAME_SPEC/DOCUMENT_AUDIT.md 头部）

| Base 文档 | Variant 文档 | 处置 |
|-----------|-------------|------|
| 01-core-flows/GAME_CORE_FLOW | 同名 | MODIFY（进关步骤增加教学卡环节） |
| 02-modules/MOD-003 | MOD-003 | MODIFY（关卡全量替换） |
| 08-art-assets | 同名 | MODIFY（主题色/横幅） |

### L2 模块级变更矩阵

| Base 模块 | Variant 模块 | 处置 | 变更摘要 |
|-----------|-------------|------|---------|
| MOD-001 | MOD-001 | INHERIT | 仅品牌文案差异 |
| MOD-003 | MOD-003 | MODIFY | 60 关全量替换 |

### L3 需求级追踪矩阵（10-traceability/REQUIREMENT_TRACEABILITY.md）

| Base REQ | Variant REQ | 处置 | 模块 | 实现/证据 |
|----------|-------------|------|------|----------|
| REQ-BASE-001 | REQ-VAR-001 | INHERIT | MOD-001 | EVD-xxx |
| REQ-BASE-030 | REQ-VAR-030 | MODIFY | MOD-003 | EVD-xxx |
| （无） | REQ-VAR-060 | ADD | MOD-007 | EVD-xxx |
| REQ-BASE-072 | （无） | REMOVE | MOD-010 | CSS 隐藏 |

- 基座有、变体显式 REMOVE：必须登记（不登记 = 遗漏）。
- 变体新增：标 ADD（基座无对应）。
- 拆分/合并：parent/children 字段保持链路。

## 2. 覆盖矩阵（DOCUMENT_AUDIT.md 核心）

五向覆盖检查（每向输出缺失清单）：

| 检查方向 | 问题 |
|---------|------|
| 源码 → 文档 | 有源码对象（函数/机制/常量表）但无文档覆盖 |
| 需求 → 源码证据 | 有需求但无 EVD 条目 |
| 流程 → 模块 | 流程节点未关联模块 |
| UI → 功能 | 可见 UI 无对应功能需求 |
| 模块 → 流程 | 模块未被任何流程引用 |

## 3. 审计独立性

- DOCUMENT_AUDIT.md 由**未参与生成的流程**产出（独立 Agent 或机械化检查脚本）。
- 至少三项机械化检查：ID 引用完整性（所有 ID 有定义）、文件存在性（引用的文档存在）、处理标记一致性（L1 INHERIT 的文档内 L3 不得出现大量 MODIFY）。
- 生成 Agent 自评仅作参考，不作验收依据。

## 4. 一致性检查清单

| 检查 | 说明 |
|------|------|
| 流程↔模块 | 流程引用的模块 ID 存在 |
| UI↔功能 | 页面/组件引用的功能需求存在 |
| 规则↔机制 | 规则文档的机制与 MOD 数据标志一致 |
| SDD↔源码 | SDD Source Reality 与源码现状无矛盾（抽样） |
| 变体↔基座 | 变体 Self-contained（不依赖基座补齐定义） |
