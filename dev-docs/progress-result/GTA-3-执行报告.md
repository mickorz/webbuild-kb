# GTA-3 执行报告：Variant Overlay 工程

> 阶段：Game Template Factory 第三轮（变体构建系统）
> 时间：2026-12-09/10 · 按 Batch 0→1→2→3 分批提交
> 详细工程记录：`dev-docs/research/game-template/antpixelpuzzle/06-variant-overlay.md`

## 交付清单

| Batch | 交付物 | 提交 |
|-------|--------|------|
| 0 修订基线 | 04 文档（levels.variant.mjs 修订/验证门槛分层/分歧口径/硬断言）；05 文档口径修正；replay-solved L1 硬断言 | a0e155f |
| 1 构建工程 | `build-variant.mjs`（锚定位合成器 + vm 语法自校验 + smartPlay 复刻解生成）+ `validate-variant.mjs`（Node 前置检查 + replay-solved 四层门槛） | 本提交 |
| 2 演示变体 | `variants/ocean-puzzle`（5 关海洋像素画 + 主题 + 每日池）+ `builds/ocean-puzzle` 产物 + solution.json | 本提交 |
| 3 自动化验收 | validate 全绿 + 验收清单逐项核对（见下） | 本提交 |

## 验收标准核对（用户定义 11 项）

| # | 标准 | 结果 |
|---|------|------|
| 1 | 原始游戏源码 SHA256 前后不变 | ✅ b3a0a6e1 前后一致 |
| 2 | 基础版本和变体版本独立运行 | ✅ 基础 840 关原样；变体产物自包含（index+local壳） |
| 3 | 变体配置独立修改，不编辑基础源码 | ✅ variant.json + levels.variant.mjs 全配置化 |
| 4 | build() 在原游戏运行环境正常执行 | ✅ turbo 5/5（build 在真实作用域内运行生成关卡） |
| 5 | 调色板字符与像素画输出完整匹配 | ✅ 静态预警全命中 + 运行时 tryBuild 权威判定 |
| 6 | 关卡生成确定性通过 | ✅ 同 seed 两次构建同解；turbo 重放一致 |
| 7 | 每关 SOLVED 与 levelPrint 指纹匹配 | ✅ 解生成绑定当前构建关卡；turbo 重放全通 |
| 8 | 变体关卡全部通过 turbo 真实引擎验证 | ✅ 5/5 |
| 9 | 至少一关通过 visible 真实点击 | ✅ L5 三星 0:39 |
| 10 | 存档与原游戏完全隔离 | ✅ 6 键全换 oceanpuzzle-* 族，产物零残留 |
| 11 | 连续构建两次产物一致 | ✅ meta 自洽 + 同配置重建 SHA 相同 |

## 过程中抓到的深层问题（全部修复并沉淀）

1. **每日池炸 boot**（最有价值发现）：原作每日池是原作 slug，变体不换池 → renderMenu→dailyCard 抛 TypeError → **boot 中断、rAF 主循环不启动** → 静默失败（UI 正常、蚂蚁不出、画布不绘）。turbo/fastSim 手动驱动不受影响——「turbo 全过 + visible 卡死」的分歧即此。修复：dailyPools 配置化 + validate 新增 boot pageerror 硬断言。
2. **括号平衡状态机失效**：840 关嵌套里的正则/除法边界让状态机误判（多开不闭合）→ 改唯一文本锚定位。
3. **方法简写序列化**：`build(){}` 的 toString 带名，作属性值需转命名函数表达式，否则产物语法非法（vm 自校验拦截）。
4. **解生成语义**：单步贪心 + ideal 收尾卡死（fastSim/真实 wave 吃格分歧）→ 复刻原作 smartPlay 外层（初始 cols 全局重跑、prefix 累积为完整固定解）。

## 当前能力（Game Template Factory v0.1 闭环）

拿到符合条件的 H5 游戏：分析（GTA-1）→ 提取模板与验证资产（GTA-2）→ 写 variant.json + levels.variant.mjs → 一键构建（含解生成）→ 自动验收（四层回归 + 11 项标准）→ 可运行变体。demo 变体 5 关从零到验收通过全程无手工改码。

## 遗留与下一步（GTA-4）

- i18n 文案替换（"蚁穴"/游戏名，机制已预留）、groundCache 地面主题色、SEO 缩略图再生成
- 60-120 关完整变体生产（解生成 R 参数与耗时随规模调节）
- 变体关卡的可解性兜底：构建失败时自动调 seed/chunk 重试（当前单次尝试）
