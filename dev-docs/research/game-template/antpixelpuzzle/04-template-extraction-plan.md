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

## 2. Variant 配置模型（变体清单规范）

`variant.json`（构建输入，与源码分离）：

```json
{
  "id": "ocean-puzzle",
  "title": "变体名",
  "saveKey": "ocean-puzzle-v1",
  "theme": { "root": { "soil": "#0e1a26", "amber": "#7fd4ff" } },
  "bgm": { "mode": "calm", "scaleShift": -2 },
  "fonts": { "zh": "替换中文字体名" },
  "chapters": [ { "key": "chapter.1", "name": "第一章名" } ],
  "levels": "levels.variant.json",
  "dailyPools": { "easy": ["slug..."], "hard": ["slug..."] },
  "i18nOverrides": { "game.title": "..." },
  "mechSwitches": { "bogoOff": true, "refundOff": false }
}
```

- `levels.variant.json`：**完整替换 FOODS 数组的变体版**——每条含 id/name/pal/chunk/diff/机制标志/build（见下）
- `mechSwitches` 直接复用作者留的 `FOODS.xxxOff` 逃生口做减法变体
- 存档键强制更换（防与原作互染）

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

## 6. 回归测试方案（复用三件套）

| 层 | 用例 | 来源 |
|----|------|------|
| 离线确定性 | `levelPrint(buildLevel(i))` 全量快照比对（840 指纹基线） | 本次已验证可重复（A） |
| 求解回归 | fastSim 重放 SOLVED 每关必胜 | 原作验证纪律 |
| 行为冒烟 | `_capture.json` 基线：进关/教学/拿盒/入槽/蚁出/胜负/存档/菜单星数 | 已验证基线 |
| 动态抽样 | ego-browser 脚本化：开任意关→按 SOLVED 序列点击→断言 win | 可脚本化（本 skill 第二轮交付物） |
| 渲染 | 404 监控（serve 日志）+ 关键屏截图对比 | 现有方法 |

## 7. 分阶段实施（对应用户的四轮计划）

| 轮 | 交付 | 本方案对应件 |
|----|------|-------------|
| 第二轮 验证分析准确性 | ego-browser 自动回归脚本（SOLVED 重放） | §6 动态抽样 |
| 第三轮 提取第一个模板 | variant.json + levels 变体生成 + 主题色板外置 + 构建合成脚本 | §2 §3 |
| 第四轮 生产第二款游戏 | 一个完整变体（建议 60-120 关：3-6 章新主题像素画 + 全机制保留） | §4 工作流 + §6 回归 |

## 8. 风险与已知上限

- **build() 是代码不是数据**：主题换画的单位成本 = 每关一段函数。AI 辅助可压到接近数据成本，但仍是全流程最大工项（ponytail 备注：如果目标只是 20-40 关的小变体，此成本可接受；上千关需再做「图片导入型关卡」接口，属 R4 扩展）
- **机制钩子串的隐性耦合**：删机制要拔 4 处插入块，漏一处不报错但行为漂移——用 mechSwitches 逃生口规避
- **每日池重排警告**：改池改的是 DAILY_FROM 之后的所有日程（作者注释明示）；变体建议新设 DAILY_EPOCH/FROM
- **BGM 构建拷贝约束**：变体若改 Music 需同步维护「源文件→内联」拷贝纪律，否则下次构建被作者工具拒绝（本仓库无作者工具，风险实际不存在，改码即可）
- **页面 SEO 文案**：变体落地页需重写（原 720/36 章文案本身已过期，见 00 文档）

## 9. 结论

antpixelpuzzle **满足「不重写游戏生产变体」的全部前置条件**：数据驱动的关卡定义、CSS 变量主题、机制开关逃生口、确定性求解器、指纹验证纪律、可复用的验证基线。最小改造路径（R2 为主 + build() 新画集）可达第一款变体；唯一系统性工项是像素画集的生产，且可被 AI 辅助流水线消化。
