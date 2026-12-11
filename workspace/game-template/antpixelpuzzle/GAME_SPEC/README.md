# Game Spec — 蚂蚁搬画（Ant Pixel Puzzle）基座游戏策划案

> Game Template Factory · 基座策划案文档包（v0.5 文档体系驱动）
> 源游戏：https://antpixelpuzzle.com/ · 原生 Canvas 单文件（index.html，主脚本 604-13887 行）
> 事实来源：GTA-1~5 逆向分析与运行时验证（A/B/C 分级制，见 11-traceability/SOURCE_EVIDENCE.md）

## 目录导航

| 目录 | 内容 | 说明 |
|------|------|------|
| 00-overview | 游戏概述 | 定位/玩法类型/核心特色/内容范围 |
| 01-core-flows | 核心流程 | 启动/主界面/玩法/胜负/结算/异常全流程 + 状态机 |
| 02-modules | 功能模块（MOD-001~010，一模块一目录） | **一模块一文档**：功能目标/规则/输入输出/边界/交互/验收 |
| 03-system-design | 系统设计文档 | 源码现有架构忠实记录（不含设计推断） |
| 04-ui-design | UI 规格 | 页面清单与三屏（菜单/关卡/结算）规格 |
| 05-game-rules | 游戏规则 | 玩法规则/判定/计分/特殊机制/边界 |
| 06-level-design | 关卡与数值 | 关卡结构/配置字段/生成算法/难度/60 关变体数据 |
| 07-art-assets | 美术与资源 | 程序化像素画/精灵/字体/主题色规范 |
| 08-audio-animation | 音效与动画 | BGM 合成/音效触发/动画状态 |
| 09-acceptance | 验收与测试 | 功能/流程/规则/边界/兼容性验收 |
| 10-traceability | 追踪 | REQ-BASE 分布矩阵 / 源码证据索引 / 未确认问题 |

## 阅读路径

- 实现 Agent：01 → 02 → 06 → 03（对应模块）→ 04 → 07
- 美术/音频：01 → 08 → 09
- 测试 Agent：02 → 06 → 10 → 11

## 文档间关系

- **03-functional-modules**（游戏应该有什么功能）与 **04-sdd**（源码如何组织实现）**互相引用不可替代**。
- REQ-BASE-* 原子需求分布在各 FM 文档与全局文档中；11-traceability/REQUIREMENT_TRACEABILITY.md 维护「REQ-BASE 编号 → 归属文档 → 源码位置」全量映射。
- 变体文档包（如 ocean-puzzle/GAME_SPEC/）与本包**同构**，每个文档头部标注「Base 继承 / MODIFY / 替换」处置标记与 REQ-V 追踪。

## 与历史产物（v0.4 前）的关系

- `GAME_TEMPLATE_REQUIREMENTS.md`（85 条 REQ-BASE 单文件）→ 重定位为**本包的总索引与概述来源**（内容已分布至各文档）。
- GTA-1~5 分析文档（00-06 系列）→ 本包的事实来源（证据索引见 11-traceability/SOURCE_EVIDENCE.md）。
