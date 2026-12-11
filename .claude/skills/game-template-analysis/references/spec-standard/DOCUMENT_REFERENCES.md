# 引用规范补充（Document References）

- 文档间引用一律使用 ID_STANDARD 定义的 ID + 简称，不使用文件路径或行号。
- 行号仅存于 EVD 条目（SOURCE_EVIDENCE.md），格式：`EVD-XXX: <file>:<symbol>:<lines>`。
- 源码证据须绑定仓库与 commit（构建产物随 commit 固化）。
- 章节调整或文件重命名不影响追踪（ID 不变）。
- 引用示例：

```markdown
## 关联
- 模块：MOD-002（主菜单与关卡选择）
- 流程：FLOW-003（进关流程）
- 需求：REQ-BASE-005, REQ-BASE-006
- 页面：PAGE-002（菜单页）
- 证据：EVD-012（renderMenu:12851-12933）
```
