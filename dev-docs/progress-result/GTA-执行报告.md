# GTA-执行报告：game-template-analysis Skill v1.0（蚂蚁搬画首轮）

> 阶段：Game Template Factory 第一轮（只读分析与模板提取方案）
> 时间：2026-12-09 · Skill：`.claude/skills/game-template-analysis/` v1.0.0

## 目标与边界

验证三能力：理解（从源码还原玩法与运行机制）、抽象（判断可配置化）、复用（能否不重写出变体）。第一轮**只读分析**，原始游戏目录零改动（`git status` 全程干净）。

## 交付清单

| 交付物 | 位置 |
|--------|------|
| Skill 本体 | `.claude/skills/game-template-analysis/`（SKILL.md + analysis-method / variation-model / canvas-inline 引擎档案 + extract-inline-js.mjs 符号索引脚本） |
| 五份分析文档 | `dev-docs/research/game-template/antpixelpuzzle/00-04` |
| 中间产物（不入库） | `dev-examples/game-template-analysis/antpixelpuzzle/out/`（提取 JS + 索引，已 gitignore） |

## 关键结论（均带源码/运行时证据，详见 00-04 文档）

1. **引擎**：原生 Canvas 单文件（无引擎库），主体 13285 行可读代码、31 个分节 banner、431 函数
2. **数量真相**：FOODS=840 关 / 42 章 / SOLVED 840 解 / 总星 2520（A 级运行时实测）；页面 SEO 文案 720/36 为过期数据
3. **机制目录**：40 个玩法机制（DAILY_MECHS），数据标志 + takeBox/step 钩子串 + 4 处插入块的扩展模式
4. **求解器分离**：fastSim/smartPlay 是离线验证器，不在用户交互路径；时间回溯是唯一运行时使用者
5. **确定性设计**：TICK=1/120 整格时钟，同点击序列在任意帧率下同结局——每关可离线验证的根基
6. **可变性总评**：主题/调色板/关卡数据全部 R2 配置化；像素画 build() 是代码级（R4，AI 辅助可近数据成本）；核心规则 R5 第一轮禁改
7. **模板结论**：满足 Variant Overlay 路径全部前置条件，MVP 变体 = 主题+调色板+新画集（60-120 关）

## 运行时验证记录（ego-browser）

- 数据真值：FOODS/CHAPTERS/SOLVED/DAILY_MECHS/screen/save 结构逐项实测
- 行为：takeBox 插桩计数（点击后 tc=1）、盒子消耗、入槽、蚂蚁出动、粒子；levelPrint(buildLevel) 三次全等（确定性）
- 原始目录文件清单前后一致；验证服务仅 /api/ads-config 404（离线预期）

## 与其他 Skill 的协作（零重复实现）

check-engine（引擎判定）→ game-clone（源与基线）→ ego-browser（动态验证）→ 本 skill（分析与方案）。

## 遗留与下一步

- 第二轮：ego-browser 自动回归脚本（SOLVED 重放驱动）
- 第三轮：variant.json + 变体构建合成脚本
- 第四轮：第一款完整变体（60-120 关新主题）
- 引擎扩张（Cocos/Phaser/PixiJS profile）暂缓，按需再建
