# 06 Variant Overlay 工程（GTA-3）

> Batch 0 修订基线（a0e155f）→ Batch 1 构建工程 → Batch 2 演示变体 → Batch 3 自动化验收
> 工具：`build-variant.mjs`（合成+解生成）/ `validate-variant.mjs`（验收门槛）
> 变体样本：`workspace/game-template/variants/ocean-puzzle`（5 关海洋主题）

## 1. 工程架构

```mermaid
flowchart TD
    A[只读基础源码] --> D[build-variant 构建器]
    B[variant json 主题与配置] --> D
    C[levels variant mjs 关卡定义] --> D
    D --> E[解生成 真实引擎贪心]
    E --> F[solution json]
    F --> D
    D --> G[builds ocean puzzle 产物]
    G --> H[validate variant 验收]
    H --> I[replay solved 四层回归]
```

| 组件 | 职责 | 关键实现 |
|------|------|---------|
| `variant.json` | 身份/主题/存档键/每日池/机制开关 | 纯 JSON 配置 |
| `levels.variant.mjs` | 关卡定义 + build()（ESM 导出真函数） | 构建器序列化函数源码注入原游戏作用域 |
| `build-variant.mjs` | 合成产物 | 结构定位 + 序列化 + vm 语法自校验 |
| `validate-variant.mjs` | 验收门槛 | Node 前置检查 + 复用 replay-solved 四层 |

产物目录（用户给定结构）：`workspace/game-template/builds/<id>/`（index.html + _local.html + build-meta.json + validation/）。

## 2. 构建器的替换点与定位策略（实测教训）

| 替换点 | 定位方式 | 教训 |
|--------|---------|------|
| `const FOODS=[...]` | 声明头 + 尾锚（`LEVEL GENERATION` banner）回退最近 `];` | **括号平衡状态机会被 840 关海量嵌套里的正则/除法边界误判**（`/` 后跟 `(` 误入括号、多开不闭合）；改用唯一文本锚后稳定。且 FOODS 在 index.html 中从 673 行到 ~9083 行，行号换算错误曾导致切段不完整 |
| `const CHAPTERS=[...]` | 同法（尾锚 `Level thumbnails` 注释） | 同上 |
| `window.SOLVED={...}` | 窄正则（GTA-2 已验证唯一） | - |
| 存档键族 6 个 | 全量字面量替换（计数入 meta） | 主键 + cc-* 附属键全换，防止与原作互染 |
| CSS `:root` 变量 | 首个 `}` 边界（CSS 变量块无嵌套） | 按行替换 `--name:value` |
| `DAILY_EASY`/`DAILY_HARD` | 单行正则（纯字符串数组） | **不换池会炸 boot**（见 §4） |

**函数序列化坑**：对象方法简写 `build() {...}` 的 `toString()` 返回 `build() {...}`（带名），作属性值需转 `function build() {...}`（命名函数表达式）——否则产物语法非法（vm 自校验拦截）。async 方法同理。

**解序列生成**：复刻原作 smartPlay 外层——`fastSim(E, 初始cols, S, policy 哨兵, rnd, prefix)` 逐步累积 prefix（每步对每个 option 做 R=6 次 sensible 模拟取胜率最高者），done 时 prefix 即完整固定解。**教训**：单步贪心（prefix=[o] + ideal 收尾）会因 fastSim 与真实引擎的 wave 吃格顺序分歧卡死（GTA-2 已证实的分歧在解生成场景的再现）；smartPlay 从初始 cols 全局重跑的语义才是原作解生成器的语义。

## 3. 变体关卡数据形态（重要简化）

变体关卡**不需要** layout 和盒子数字：tryBuild 内建 peel 计划器从画作按 `chunk` 自动成盒（种子确定性）、`deal()` 自动分列并 fastSim 自验可解（留一槽余量）。变体条目只需：

```js
{ id, name, diff:{tier,seed}, pal:{字符->hex}, chunk:[min,max], hidden, build() }
```

解生成在构建期完成（solution.json），随产物固化——产物自包含，不依赖外部注入。

## 4. 演示变体 ocean-puzzle（5 关）实测记录

| 关 | 主题 | tier | 解 | turbo | visible |
|----|------|------|----|-------|---------|
| 1 | 小丑鱼 | intro | 15 步 | ✅ | - |
| 2 | 海星 | normal | 9 步 | ✅ | - |
| 3 | 水母 | normal | 15 步 | ✅ | - |
| 4 | 螃蟹 | normal | 18 步 | ✅ | - |
| 5 | 蓝吊鱼 | normal | 10 步 | ✅ | ✅ 三星 0:39 |

验收结果（validate-variant 全绿）：基础源码 SHA 不变 / meta 自洽 / 存档隔离 / pal 字符集 / 解覆盖 / L1 硬断言 / fast 5-5 / **turbo 5-5** / **visible 三星** / boot 无 pageerror。

## 5. 实测发现的三个深层坑（都已修复并纳入工具）

1. **每日池必换**：原作 DAILY_EASY/HARD 是原作 slug；变体 FOODS 查池全 miss → `dailyLevel` fallback 抽出 undefined → `dailyCard` 读 `F.diff` 抛 TypeError → **boot 中断，rAF 主循环从未启动** → 蚂蚁不出动、画布不重绘（UI 骨架正常，静默失败）。turbo/fastSim 手动驱动不受影响——**turbo 全过 + visible 卡死的分歧就是这个**。修复：variant.json `dailyPools` 强制替换；validate 加「boot 无 pageerror」硬断言。
2. **可见判定必须用 UI 权威信号**：winShown/loseShown（GTA-2 同教训在变体场景复现）。
3. **构建一致性口径**：产物与 build-meta 自洽为准；配置变更后的产物差异是预期（reference 记录刷新为 INFO）。

## 6. 已知边界与 GTA-4 改进项

- i18n 文案残留（"蚁穴"/"蚂蚁搬画"）：variant.json 的 i18nOverrides 机制已预留，GTA-4 实装（TEXT 节 L10N 表替换）
- groundCache 地面色为 canvas 硬编码（不在 CSS 变量）：GTA-4 主题层扩展
- SEO 落地页缩略图（img/levels）未再生成：GTA-4
- 解生成 R=6 足够本 5 关；更大规模变体（60-120 关）可调 R 或引入 fogPlay
