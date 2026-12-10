---
name: game-template-analysis
version: 1.0.0
display_name: 游戏模板逆向分析
display_name_en: Game Template Analysis
description: >
  Reverse-engineer an existing H5 game from its offline copy: read the real
  source (never trust page metadata), map its architecture, gameplay mechanics
  and modules, identify variation points (theme / art / levels / numbers /
  rules), and produce a template-extraction plan. Read-only by design: it
  never modifies the original game source. First-round output is a set of
  structured knowledge documents under dev-docs/research/game-template/<game>/.
description_zh: >-
  对已离线的 H5 游戏做源码逆向分析：读懂真实源码（不信任页面元数据），梳理架构、玩法机制与模块，
  识别可变模块（主题 / 美术 / 关卡 / 数值 / 规则五条变化轴），产出模板提取方案。设计上只读：
  绝不修改原始游戏源码。第一轮产出是 dev-docs/research/game-template/<游戏>/ 下的一组结构化知识文档。
description_en: >-
  Read an offline H5 game's real source, map architecture, mechanics, modules
  and variation points (theme / art / levels / numbers / rules), and output a
  template-extraction plan. Strictly read-only on the original game.
---

# 游戏模板逆向分析（game-template-analysis）

Game Template Factory 的第一环：**只读逆向分析 + 模板提取方案**。验证三个能力——理解（从源码还原玩法与运行机制）、抽象（判断哪些可配置化）、复用（能否不重写就生产变体）。

**第一轮只分析和产出方案，不改游戏源码。** 模板化改造需等分析结果人工确认后另行执行。

## 与其他 Skill 的关系

| 现有 Skill | 在本流程中的角色 |
|-----------|----------------|
| `check-engine` | 前置步骤：确认引擎，决定用哪个 Engine Profile |
| `game-clone` | 供源：提供本地可运行副本（`workspace/game-clone/`）与 `_capture.json` 基线 |
| `ego-browser` | 动态验证：运行时数据读取、交互抽样、probe 副本调试 |

不重复实现它们已有的能力。

## 何时使用

- 拿到一个离线游戏副本，要求分析源码结构 / 玩法机制 / 模板可行性
- Game Template Factory 流程第一轮（分析轮）
- 评估一款 H5 游戏「换主题 / 换美术 / 换关卡出变体」的成本与风险

## 执行流程

```mermaid
flowchart TD
    A[读 capture 与清单] --> B[check-engine 确认引擎]
    B --> C[选 Engine Profile]
    C --> D[Phase1 源码资产盘点]
    D --> E[Phase2 运行机制逆向]
    E --> F[Phase3 模块拆解]
    F --> G[Phase4 可变模块识别]
    G --> H[Phase5 模板提取方案]
    E --> I[动态验证抽样]
    F --> I
    I --> J[结论回填与证据定级]
    J --> H
    H --> K[产出五份文档]
```

详细方法见 [references/analysis-method.md](references/analysis-method.md)，可变模块分类见 [references/variation-model.md](references/variation-model.md)。

### Phase 0 前置

```bash
node .claude/skills/check-engine/scripts/check-engine.mjs --dir <游戏目录>
```

结论决定 Engine Profile：原生 Canvas 单文件 → [references/engines/canvas-inline.md](references/engines/canvas-inline.md)；其他引擎（Cocos / Phaser / PixiJS / Unity）暂无 profile，明确告知用户后再按需新建。

### Phase 1 源码资产盘点

- 读 `_capture.json` / `_manifest.json`：引擎结论、文件数、资源体量、已知验证基线
- 文件树与体量分布：HTML / JS / CSS / 图片 / 字体 / 音频各占多少
- 提取内联 JS 并建符号索引（见下「大文件纪律」）

### Phase 2 运行机制逆向

必须定位并给出源码证据：启动入口、主循环、状态管理、输入事件、渲染路径、核心玩法逻辑、关卡生成、存档。输出调用关系。

### Phase 3 模块拆解

把游戏划分为逻辑模块（核心规则 / 游戏对象 / 关卡系统 / 数值系统 / UI / 美术 / 音效 / 存档）。注意：**逻辑划分不等于代码文件拆分**。特别要区分「真实运行逻辑」与「模拟 / 自动求解 / 验证代码」——求解器不是游戏执行器。

### Phase 4 可变模块识别

对每个模块按五级分类标注：直接复用 / 配置化 / 资源替换 / 增加扩展接口 / 需要局部重构，并给出源码证据、修改范围、风险、预估成本。分类标准见 variation-model.md。

### Phase 5 模板提取方案

产出：基础源码保留方案、Variant 配置模型、资源替换规范、关卡扩展规范、数值与规则扩展规范、回归测试方案（复用 `_capture.json` 里已有的运行验证基线）。

### 动态验证（贯穿 Phase 2-4）

静态结论必须抽样上机验证（ego-browser + probe 副本技术，方法见 analysis-method.md）。**页面文案 / SEO 元数据与代码数据冲突时，以运行时真值为准**（实测案例：页面写 720 关，代码与 UI 数据另有说法）。

### SOLVED 自动化回归（第二轮起可用）

若游戏自带解序列资产（如 antpixelpuzzle 的 window.SOLVED），用回归脚本做四层验证：

```bash
node scripts/replay-solved.mjs --dir <游戏目录> --mode all   # static + fastSim全量 + 真实引擎全量 + 真实点击抽样
```

经验（详见该游戏 05 文档）：真实引擎层（镜像 playOutG）才是发布门槛，fastSim 只能预筛（实测 19 关模拟失败真实通过）；确定性基于 TICK，speed 提速不改结局（已实测逐位一致）。

## 大文件纪律（红线）

单文件内联 JS 常见 1-3MB，**禁止整体读入上下文**。必须走：

1. `wc -l` 先看行数与脚本边界（`grep -n "<script"` / `"</script>"`）
2. 用本 skill 的脚本提取内联 JS + 生成符号索引（函数表 + 分节 banner）
3. 分节 banner 注释（`/* ===== SECTION ===== */`）是天然的模块地图，优先扫它
4. `sed -n 'A,Bp'` / `grep -n` 定向分段阅读，单次读入不超过几百行
5. 无 banner 的代码用函数声明密度聚类划分区域

## 证据纪律

每个关键结论必须记录：源码位置（行号）、代码摘录、判断依据、可信度、是否运行时验证。

| 可信度 | 定义 |
|-------|------|
| A | 运行时验证过（ego-browser 实测数据 / 行为） |
| B | 源码直接证据（读到代码本身） |
| C | 推断（命名 / 结构推测，未验证） |

禁止仅凭函数名推断功能。

## 输出约定

```
dev-docs/research/game-template/<游戏slug>/
├── 00-source-profile.md          # 引擎、源码、运行环境和资源情况
├── 01-source-architecture.md     # 源码模块、调用关系和依赖关系
├── 02-gameplay-mechanics.md      # 玩法机制、规则、状态转换
├── 03-variation-points.md        # 哪些地方能变、如何变（五级分类）
└── 04-template-extraction-plan.md # 如何最小改造原始源码（仅方案）
```

中间产物（提取的 JS、索引、probe 副本）放 `dev-examples/game-template-analysis/<游戏slug>/out/`（运行产物，gitignore，不入库）。

## 安全边界（第一轮红线）

- 禁止修改原始游戏目录的任何文件（含 `index.html`）
- 禁止批量重构游戏代码、迁移引擎、删除或覆盖游戏资源
- 禁止自动执行模板化改造（等人工确认后另行执行）
- probe 副本只能建立在 scratch 目录（dev-examples 下 out/），原始目录零改动

## Engine Profile 机制

`references/engines/<引擎>.md` 定义该引擎的分析要点与实测经验。主流程不变，换引擎只加 profile。现有：

- `canvas-inline.md`：原生 Canvas 单文件内联 JS（首个实测：antpixelpuzzle）

新增经验先写进对应 profile，再同步回 SKILL.md 的流程修订。

## 验收自检

- [ ] 引擎识别复用了 check-engine，未重复实现
- [ ] 2MB 级源码未被整体读入（有符号索引与分段读取记录）
- [ ] 每份文档的关键结论带行号证据与可信度标注
- [ ] 静态结论至少抽样做了运行时验证（记录验证方式与结果）
- [ ] 页面元数据与代码 / 运行时数据的差异被明确指出并以运行时为准
- [ ] 真实运行逻辑与模拟 / 求解代码被明确区分
- [ ] 原始游戏目录文件清单前后一致（`git status` 干净）


## 阶段一工作流：需求基座文档（v0.4）

在完成源码逆向分析（00-06 文档）后，将分析成果**转化为需求语言**，产出
`GAME_TEMPLATE_REQUIREMENTS.md`（12 章固定结构，模板见
[references/template-requirements-template.md](references/template-requirements-template.md)）。

要点：
- **需求语言而非代码语言**：模块条目写功能/输入/输出/依赖/可变性/源码位置，不罗列函数名
- **事实与推断分离**：REQ-BASE-* 编号 + 行号证据 + A/B/C 分级；推断项标「未确认问题」
- **可变边界是核心资产**：第 10 章矩阵（保留/配置化/替换/扩展/重构）供变体需求推导消费
- **脱离对话可用**：文档被 `game-variant-requirements` skill 独立消费，不依赖本对话上下文
- **不含变体信息**：只描述「这款游戏有什么能力、边界在哪」

已验证样本：`dev-docs/research/game-template/antpixelpuzzle/GAME_TEMPLATE_REQUIREMENTS.md`（85 条 REQ-BASE）