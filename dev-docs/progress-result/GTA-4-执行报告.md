# GTA-4 执行报告：第二款游戏规模化生产（ocean-puzzle 20 关全绿交付）

> 阶段：Game Template Factory 第四轮（规模化生产验证）
> 时间：2026-12-09/10 · 四个 Batch 全部完成
> 产品：`workspace/game-template/variants/ocean-puzzle`（20 关海洋主题完整变体，独立部署副本验证通过）

## 交付总览

| Batch | 内容 | 结果 |
|-------|------|------|
| 0 生产前工程加固 | 三星自动断言 / 解生成口径与逐关指纹 / 资源闭包 / dailyPools 契约 / mechSwitches 实装 / 原作身份隔离 | ✅ 全部实装（1836bab） |
| 1 主题完整化 | i18nOverrides 短语替换（蚂蚁 66 处全清→小鱼/珊瑚巢/游回了深海）+ groundCache 11 色主题化 + SEO 章节缩略图生成 + 章节名海洋化 | ✅（b176755） |
| 2 规模化生产 | 20 关（第一章浅滩）+ 解生成管线重构（每关独立 context + smartPlay + 真实回放校验 + seed 重试） | ✅ 20/20（694707a） |
| 3 完整交付验收 | 全关 turbo + visible 双关三星 + 独立部署副本 + 移动端 375×667 + 存档隔离运行时验证 | ✅ 验收通过 |

## 用户三问的答案

**问题一：AI 美术能否稳定批量生产？** ✅ 是。20 张像素画按统一原语 DSL（mkGrid/paint/outline/inE/inTri/hash）、每关 pal 键序规范、画布 14-20 格产出，构建期字符集校验全命中、运行时零画洞。成本：每关 10-25 行代码。

**问题二：关卡生成能否规模化？** ✅ 是（带两个必要前提）。20 关全过：解生成 solve 合计 0.362s、真实回放校验 verify 3.985s、总 5.354s（GTA-5 Batch 0 口径更正：以最终 solution.json.statsPerLevel 为准，原 0.2/2.5/3.7 为 L17 seed 修复前的中间构建数字）。**两个前提**：① 候选解必须过真实引擎回放（fastSim 偏乐观，L17 第一 seed 真实回放 jam 后自动换 seed 通过——重试机制实战生效）；② **同 context 首次 buildLevel 的 tray 与后续不一致**（跨调用全局泄漏，根因未定位）——落地「每关独立 browser context + warm-up 双 loadLevel」规避，20/20 恢复确定。原作不受影响的原因也查清：840 关全部由 tools/tune 固化 `diff.layout`（fromLayout 跳过 deal 随机）。

**问题三：生产出的游戏是否具有独立产品价值？** ✅ 基本具备。独立部署副本：品牌 OCEAN PUZZLE/海洋拼画、深蓝主题、章节自适应（1 章 20 关、总星 0/60）、每日池专属（抽取变体关卡）、存档键 oceanpuzzle-* 全隔离、i18n 全海洋化（蚂蚁 66 处零残留）。遗留：蚂蚁行军横幅（parade 精灵像素级）、道具图标、微信 QR——记 GTA-5 像素资源级换装。

## 验证数据

- L1 静态：20/20 覆盖、序列全合法
- L2 fastSim：17/20（3 关分歧——预筛口径再次验证）
- **L3 turbo 真实引擎：20/20**（每关独立 context，23s）
- L4 visible：L17（adv 连体盒）+ L5（normal）双三星
- 独立部署：拷贝副本 serve 200、title/品牌/FOODS=20/存档键全隔离运行时确认
- 移动端 375×667：竖屏布局正常、教学引导有效、可玩判定通过

## 工具与产物

- `build-variant.mjs`（每关独立 context 解生成 + seed 写回 + 资源闭包 + i18n/ground/缩略图）
- `validate-variant.mjs`（三星断言 + boot pageerror 硬断言 + visible 透传）
- `replay-solved.mjs`（turbo/visible 每关 fresh context）
- 变体源：`variants/ocean-puzzle/{variant.json, levels.variant.mjs, solution.json}`；产物：`builds/ocean-puzzle/`

## 已知边界（GTA-5 候选）

1. **同 context 首次 buildLevel tray 不稳定**（根因未定位——全局词法变量快照 diff 干净，泄漏可能在 window 属性或引擎内部）；规避已验证，根因研究留档
2. parade 蚂蚁横幅/道具图标像素级换装
3. 微信入口卡（QR 指向原作小程序——变体应隐藏）
4. 60-120 关扩展（管线已验证 20 关，成本线性）
5. i18n 键级精确替换（当前短语级）

## 统计口径更正（GTA-5 Batch 0 复核）

solve/verify 统计来自两次独立管线运行（verify 在最终 seed 版解上重跑），报告引用了中间构建数字。**权威口径 = solution.json.statsPerLevel**；build-meta.json 的 solveStats 仅在本次构建执行 solve 时有值，读取分支为 null。