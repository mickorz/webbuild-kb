# 04 模板提取方案（antpixelpuzzle）

> 第一轮只出方案不改码。前置：00-03 文档的结论与分级。

## 1. 总策略：Variant Overlay（副本覆盖），零改基础源码

原作单文件、数据驱动、机制与数据分离良好——**模板化的最优路径不是抽引擎，而是「基础副本 + 变体层」**：

```mermaid
flowchart TD
    A[基础源码副本] --> B[应用变体覆盖]
    B --> C[变体一 主题色板与文案]
    B --> D[变体二 像素画集与关卡数据]
    B --> E[变体三 数值节奏]
    C --> F[构建脚本合成 index html]
    D --> F
    E --> F
    F --> G[求解器全量验证 SOLVED]
    G --> H[行为回归测试]
    H --> I[离线运行发布]
```

工作副本目录（第三轮落地时）：`workspace/game-template/variants/<变体名>/`，源码来自 antpixelpuzzle 目录整拷（原始目录永不改动，git 可回溯）。

## 2. Variant 配置模型（变体清单规范，GTA-2 后修订）

`variant.json`（构建输入，与源码分离）——只存可 JSON 化的配置：

```json
{
  "id": "ocean-puzzle",
  "title": "变体名",
  "saveKey": "ocean-puzzle-v1",
  "theme": { "root": { "soil": "#0e1a26", "amber": "#7fd4ff" } },
  "bgm": { "mode": "calm", "scaleShift": -2 },
  "fonts": { "zh": "替换中文字体名" },
  "chapters": [ { "key": "chapter.1", "name": "第一章名", "to": 4 } ],
  "i18nOverrides": { "game.title": "..." },
  "mechSwitches": { "bogoOff": true, "refundOff": false }
}
```

`levels.variant.mjs`（ESM 模块，GTA-2 验收后由 json 修订为 mjs）：JSON 无法存 `build()` 函数体，关卡定义改为模块导出，构建器序列化函数源码注入原游戏 classic script 作用域：

```js
// levels.variant.mjs —— 导出关卡定义数组（build 引用原游戏全局画图原语 mkGrid/paint/outline/inE/inTri/hash 等）
export const LEVELS = [
  { id: 'fish', name: '小丑鱼', diff: { tier: 'normal', seed: 101 }, pal: { b: '#1a4a7a', o: '#ff7f2a', w: '#fff', k: '#0a1a2a' },
    chunk: [10, 24], hidden: 0.1,
    build() { const g = mkGrid(18, 14, 'b'); paint(g, (x, y) => inE(x, y, 8, 7, 6, 4.5) ? 'o' : 0); outline(g, ['b'], 'k'); return g; } },
];
```

条目形态与原作 FOODS 完全一致（tier 在 diff.tier，TIERS 内置 intro/normal/adv/hard/expert；seed 影响盒序与 tray）。

约束（校验器检查）：build 函数体只能引用**原游戏全局画图原语**（mkGrid/paint/outline/inE/inTri/hash/rings 等）与自身局部变量，不得闭包模块私有符号；pal 字符集必须与 build 输出字符一致；对象字段用原作 FOODS 条目形态（详见 03 文档证据）。

**关卡数据不需要 layout 和盒子数字（GTA-3 重要简化）**：实测 tryBuild（源码 9662-9687）内建 peel 计划器——从画作按 `chunk` 范围自动成盒（`boxes.push({c,n})`，种子确定性），tray 由 `deal()` 自动生成并用 `fastSim(E, cols, baseSlots-1, POLICY.ideal)` 自验可解（留一槽余量，80 次尝试）；`fromLayout` 仅在提供离线调优布局时使用且校验盒数匹配。变体关卡只需 id/name/pal/build/chunk/tier（+机制标志）。

解序列生成：变体不含预置 SOLVED，由构建流水线在真实引擎环境逐步贪心生成（每步选「先拿它之后 fastSim ideal 仍可赢」的列，takeBox 记录），再经 turbo 层全量回放验证。

## 3. 资源替换规范

| 资源 | 规范 |
|------|------|
| 调色板 | pal 键名字符集**必须与 build() 输出字符一致**（沿用 b/w/y/o/k... 惯例）；每色 hex；k 建议保留深色（描边用） |
| 像素画 | build() 返回 `mkGrid(W,H,背景)` + paint/outline 调用；网格尺寸建议 14-28（原作范围）；画错字符=色错，构建期校验「build 输出字符 ⊆ pal 键」 |
| 精灵 | KEY_PX/LOCK_PX 像素表格式 [x,y,w,h,color]；drawAnt 需代码级皮肤（第二轮暂不动） |
| SEO 缩略图 | 由构建脚本从 drawArt 截图批量再生成 42 张，替换 img/levels |
| 字体 | fonts.css + fonts/ 目录整体替换，font-family 名沿用 --px/--zh/--body 三个槽位 |

## 4. 关卡扩展规范（新增一关的最小步骤）

1. 写 FOODS 条目：id（slug）、name、pal（复用或新键）、build()（程序化画）、chunk（盒容范围，参考同 tier 关）、diff.tier、layout（4 列分配盒子 id；可先用求解器搜索可行布局）
2. 跑 `tryBuild` 30 次尝试全过（种子确定性）
3. 跑 fastSim + smartPlay 求解：找到解 → 存入 SOLVED 变体表
4. levelPrint 指纹入册（构建拒绝无验证解的关卡——沿用原作纪律）
5. 章节 CHAPTERS/i18n、每日池按需登记
6. （懒加载缩略图自动生成，无需手工）

**变体关卡生成工作流（AI 辅助批产）**：给定主题词 → AI 生成 build() 画（每关 10-30 行，模型已在 40 关样本上可模仿：椭圆/三角/条纹/描边/椒盐噪点的组合 DSL）→ 求解器验证循环 → 不过则调 chunk/layout 重试。原作 840 关即此流程的产物（tools/verify.mjs 纪律），变体复刻同条流水线。

## 5. 数值与规则扩展规范

- **第一轮规则零改动**。数值改动点（tier/chunk/hidden/keys/baseSlots）一律过求解器全量回归 + 行为冒烟
- 数值扩展接口（如需新难度档）：tierOf 表 + ARCS 曲线表都是数据，加档低风险
- 规则扩展（新机制）：必须接受「动 takeBox/step 钩子串 + 4 处插入块 + levelPrint 标记」的完整成本，第二阶段再议

## 6. 回归测试方案（复用三件套；GTA-2 后修订验证门槛）

| 层 | 用例 | 定位 |
|----|------|------|
| 离线确定性 | `levelPrint(buildLevel(i))` 全量快照比对 | 快筛 |
| 求解回归 | fastSim 重放 SOLVED 每关必胜 | **仅预筛**（GTA-2 实测：19 关 fastSim 失败但真实引擎全过，模拟器与真实运行有分歧；且分歧为单向 realOnly，无 simOnly） |
| **真实引擎全量（turbo）** | 镜像 playOutG 回放 SOLVED | **发布门槛**（840/840 实测通过，565s） |
| 行为冒烟 | `_capture.json` 基线 | 采集即有 |
| 真实点击抽样（visible） | winShown + 三星 ★★★ + 点击全接受 + 截图 | 链路验证（≥1 关/变体） |

验证数据口径约定（防混滑）：L3 turbo 是真实游戏引擎函数执行，不是真实鼠标点击；L4 才验证输入链路。

## 7. 构建器能力矩阵（GTA-4 Batch 0 后）

| 能力 | 状态 | 说明 |
|------|------|------|
| variant.json / levels.variant.mjs 配置化 | ✅ 已实现 | 六要素关卡 + 主题 + 存档键族 |
| build() 序列化注入 | ✅ 已实现 | 方法简写转命名函数表达式，vm 自校验 |
| 解生成（smartPlay 外层复刻） | ✅ 已实现 | solution.json 含序列 + 逐关 levelPrint 指纹 |
| 每日池契约 | ✅ 已实现 | 必填 + 池 id ⊆ 变体关卡 id（缺失即报错） |
| 机制开关（mechSwitches） | ✅ 已实现 | FOODS.<x>Off 注入，白名单 10 个开关校验 |
| 资源闭包 | ✅ 已实现 | fonts.css/fonts/ QR 图复制 + 字体引用完整性检查 |
| 原作隔离 | ✅ 已实现 | ld+json/gtag/ads/canonical/og/twitter 删除，description 替换 |
| boot 异常断言 | ✅ 已实现 | validate 检查 pageerror 空栈 |
| 三星自动断言 | ✅ 已实现 | 胜利界面+失败隐藏+剩余零+恰好三颗 |
| i18n 文案替换 | 🔶 预留（GTA-4 Batch 1 实装） | i18nOverrides 字段已预留，机制已定位（zh-CN 单行大对象） |
| groundCache 地面主题色 | 🔶 预留（Batch 1） | buildGround 硬编码色清单已摸清 |
| SEO 缩略图生成 | 🔶 预留（Batch 1） | img/levels/ 由 drawArt 截图 |
| 图片导入型关卡 DSL | ❌ 未实现（路线图外） | 像素画仍走 build() 代码形态 |
| 多引擎支持 | ❌ 未实现 | Engine Profile 按需新增 |

## 8. 风险与已知上限

- **build() 是代码不是数据**：主题换画的单位成本 = 每关一段函数。AI 辅助可压到接近数据成本，但仍是全流程最大工项（ponytail 备注：如果目标只是 20-40 关的小变体，此成本可接受；上千关需再做「图片导入型关卡」接口，属 R4 扩展）
- **机制钩子串的隐性耦合**：删机制要拔 4 处插入块，漏一处不报错但行为漂移——用 mechSwitches 逃生口规避
- **每日池重排警告**：改池改的是 DAILY_FROM 之后的所有日程（作者注释明示）；变体建议新设 DAILY_EPOCH/FROM
- **BGM 构建拷贝约束**：变体若改 Music 需同步维护「源文件→内联」拷贝纪律，否则下次构建被作者工具拒绝（本仓库无作者工具，风险实际不存在，改码即可）
- **页面 SEO 文案**：变体落地页需重写（原 720/36 章文案本身已过期，见 00 文档）

## 9. 结论（GTA-2 后更新）

antpixelpuzzle **满足「不重写游戏生产变体」的全部前置条件**：数据驱动的关卡定义、CSS 变量主题、机制开关逃生口、确定性求解器、指纹验证纪律、可复用的验证基线。最小改造路径（R2 为主 + build() 新画集）可达第一款变体；唯一系统性工项是像素画集的生产，且可被 AI 辅助流水线消化。

GTA-2 后新增两个降成本事实：① tryBuild 内建 tray 自动生成与可解性自验，变体关卡无需 layout/盒子数字；② 840 关 SOLVED 全量真实引擎验证通过，重放原语（playOutG 镜像）可直接复用到变体验证。
