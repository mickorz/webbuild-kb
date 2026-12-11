# DOCUMENT_TEMPLATES — 文档模板集 v1.0

> GAME_SPEC 各文档的固定章节模板。两个 Skill（game-template-analysis / game-variant-requirements）共同引用。

## TPL-01 MODULE_SPEC.md（功能模块文档）

```markdown
# MOD-00X：<模块名>

处置标记（变体文档）：INHERIT | MODIFY | ADD | REMOVE

## 1. 模块概述
功能定位、目标、职责。

## 2. 功能范围
包含什么 / 不包含什么。

## 3. 功能入口
触发条件、前置条件。

## 4. 功能需求（原子需求）
REQ-XXX：一条一行为（可单独验收）。
- 每条：触发 → 系统 → 结果。

## 5. 业务规则
具体规则与数值。

## 6. 处理流程
输入 → 处理 → 输出（引用 FLOW-XXX）。

## 7. 状态定义
状态与转换。

## 8. 边界情况
异常与特殊场景。

## 9. 模块依赖
上游 / 下游（MOD-XXX）。

## 10. 数据定义
输入输出数据与字段（引用 DATA-XXX）。

## 11. 验收标准
可验证测试条件（引用 TC-XXX）。

## 12. 源码证据
EVD-XXX（文件/符号/行号范围）；运行时验证记录。
```

## TPL-02 模块 SDD.md

```markdown
# MOD-00X SDD

## A. Source Reality（源码事实）
相关文件/函数/调用关系/数据结构/运行时实际行为。

## B. System Design（系统设计）
模块职责/组件关系/接口/数据流/状态管理。

## C. Inference（设计推断）
推断内容 + 依据 + 可信度（C 级）。
```

## TPL-03 模块 UI_DESIGN.md

```markdown
# MOD-00X UI 设计
## 1. 页面定位
## 2. 页面布局
## 3. UI 组件清单（UI-XXX）
## 4. 组件层级
## 5. 交互行为
## 6. 页面状态
## 7. 显隐条件
## 8. 弹窗与反馈
## 9. 功能需求映射（REQ-XXX）
## 10. 美术资源引用（ART-XXX）
```

## TPL-04 模块 RULES.md / ACCEPTANCE.md

```markdown
# MOD-00X 规则
规则编号 RULE-X：条件 → 结果；边界与异常。

# MOD-00X 验收
TC-XXX：前置 → 操作 → 期望（可自动化标记）。
```

## TPL-05 全局文档（CORE_FLOW / STATE_FLOW / EXCEPTION_FLOW）

```markdown
# 流程文档
## 1. 流程图（mermaid）
## 2. 步骤说明表（节点 | 模块 MOD-XXX | 触发 | 结果）
## 3. 分支流程
## 4. 异常流程
## 5. 流程与模块映射
```

## TPL-06 DOCUMENT_AUDIT.md

```markdown
# 文档审计（独立审计）
## 1. 覆盖矩阵（源码→文档 / 需求→证据 / 流程→模块 / UI→功能 / 模块→流程）
## 2. 缺失清单
## 3. 一致性检查结果
## 4. Self-contained 检查（变体）
## 5. 结论
```

## 模板使用规则

- 章节可按游戏裁剪（无关卡系统的游戏去掉关卡模板），但**章节编号与命名风格不变**。
- 每个模板的章节是**最小集**，可增不可删核心章节（MODULE_SPEC 的 4/5/11/12 不可删）。
- 空章节写「不适用：理由」。
