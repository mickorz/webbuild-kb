# GTA-2 执行报告：SOLVED 自动化回归（840 关四层验证）

> 阶段：Game Template Factory 第二轮（自动验证基础设施）
> 时间：2026-12-09 · 工具：`.claude/skills/game-template-analysis/scripts/replay-solved.mjs`
> 详细数据：`dev-docs/research/game-template/antpixelpuzzle/05-solved-regression.md`

## 交付清单

| 交付物 | 位置 |
|--------|------|
| 回归工具（四层模式 + 失败定位） | `.claude/skills/game-template-analysis/scripts/replay-solved.mjs` |
| 逐关全量结果 / 失败清单 / 报告 | `dev-examples/.../antpixelpuzzle/out/{replay-results.json, failures.json, replay-report.md, screenshots/}` |
| 分析文档 | `dev-docs/research/game-template/antpixelpuzzle/05-solved-regression.md` |
| Skill 经验回填 | SKILL.md（SOLVED 回归流程）+ canvas-inline.md（回放四坑） |

## 结果

| 层 | 覆盖 | 结果 |
|----|------|------|
| L1 静态 | 840 | ✅ 连续无缺号，序列全合法，三口径 840 对齐 |
| L2 fastSim 全量 | 840 | ⚠️ 821/840（19 关模拟失败） |
| L3 turbo 真实引擎全量 | 840 | ✅ **840/840**（565s，0 拒绝 0 停滞 0 超时） |
| L4 visible 真实点击抽样 | 8 关（机制首现） | ✅ 8/8 三星（全链路：教学卡→点击→行军→结算） |

对照分类：双通过 821 / **仅模拟失败真实通过 19** / 模拟偏乐观 0 / 双失败 0。

## 关键结论

1. **840 关在真实引擎下全部可通**——原作的真机验证纪律（tools/verify.mjs → SOLVED）得到独立复现，SOLVED 是可信的自动化验证资产
2. **fastSim 只能预筛**：19 关 realOnly 分歧（web/link/belt/pop/crack/bell/bogo 组合边界），与作者注释自述一致；变体关卡验证门槛必须用真实引擎层
3. **speed 提速不改结局**（7 关 speed3 vs speed30 逐位一致）→ 全量真实回归压缩到 10 分钟
4. **回放原语镜像成功**：playOutG（loadLevel quiet + idleNow 门 + takeBox + advance）可作为变体验证的模板

## 过程坑（已回填 skill）

- page.evaluate 必须传真函数对象（字符串会被当表达式求值）
- 子进程保活事件循环 → 显式 process.exit 收尾
- visible 胜利判定必须用 UI 权威信号（winShown），读内部变量猜名字会误判（已修正并诚实记录）

## 下一步（GTA-3）

Variant Overlay 工程实现：variant.json（主题/配置/资源映射）+ levels.variant.mjs（关卡定义与 build()，采纳 JSON 无法存函数的修正）+ 构建合成 + 全量回归验证。
