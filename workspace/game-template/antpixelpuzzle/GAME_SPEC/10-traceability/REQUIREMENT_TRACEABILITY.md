# 11 需求追踪矩阵（Requirement Traceability）

> REQ-BASE 全量编号 → 归属文档 → 关键源码位置。详细证据见各文档内标注（A/B/C）。

## REQ-BASE-001~004（游戏概述）

| REQ | 归属 | 源码 |
|-----|------|------|
| 001 玩法定位 | 01-overview / 06-game-rules | 全局 |
| 002 引擎形态 | 04-sdd/SDD-OVERVIEW | 604-13887 |
| 003 运行环境 | 01-overview / FM-011 | 外联段 |
| 004 品牌名 | README / FM-007 | WX_NAME 12985、KEY 10348 附近 |

## REQ-BASE-005~013（游戏功能）

| REQ | 归属 FM | 源码 |
|-----|--------|------|
| 005 菜单 | FM-001 | renderMenu 12851 |
| 006 关卡进入 | FM-001/FM-002/FM-003 | openLevel 12919 |
| 007 HUD 与结算 | FM-007 | showWin 12733 |
| 008 存档 | FM-007 | STATE 10348 |
| 009 教学 | FM-008 | maybeIntro 13116 |
| 010 每日一关 | FM-002 | DAILY 10281 |
| 011 攻略提示 | FM-008 | SOLVED 消费 10422 |
| 012/013 | （战术层/关卡攻略页） | WALKTHROUGH 13223 |

## REQ-BASE-020~024（核心玩法）

| REQ | 归属 FM | 源码 |
|-----|--------|------|
| 020 取盒规则 | FM-003/06-game-rules | takeBox 11291 |
| 021 行军啃食 | FM-005 | advance/step/bite |
| 022 胜负 | FM-005/06 | 10974/10978 |
| 023 确定性 | 04-sdd/SDD-CORE-ALGORITHMS | TICK 10911 |
| 024 机制目录 | 06-game-rules / FM-006 | DAILY_MECHS 10321 |

## REQ-BASE-030~043（数据结构）

| REQ | 归属 | 源码 |
|-----|------|------|
| 030 FOODS 条目 | FM-006/07-levels | 673-8481 |
| 031 生成算法 | FM-006/04-sdd | tryBuild 10106 |
| 032 指纹纪律 | FM-006 | levelPrint 10031 |
| 033 求解器 | FM-008/04-sdd | fastSim 9767 |
| 040-043 数据结构 | 04-sdd/SDD-DATA-MODEL | FOODS/LV/save/SOLVED |

## REQ-BASE-050~053（美术资源）→ 08-art-assets

## REQ-BASE-060~062（UI 体系）→ 05-ui

| REQ | 归属 | 源码 |
|-----|------|------|
| 060 双屏 | 05-ui/UI-PAGE-INVENTORY | #menu/#game |
| 061 主题变量 | 08-art-assets / FM-004 | :root 53-70 |
| 062 布局适配 | FM-004 | layout 10475 |

## REQ-BASE-070~073（外部依赖）→ FM-010

| REQ | 归属 | 源码 |
|-----|------|------|
| 070 统计 | FM-010 | LEVEL FLOW 10388 |
| 071 广告 | FM-010 | CONTROLS 广告段 |
| 072 微信 | FM-010 | WECHAT 13581 |
| 073 迁移 | FM-007 | importMoved 10358 |

## REQ-BASE-080~085（不可变约束）→ 06-game-rules / FM-005 / FM-007

## SOURCE_EVIDENCE（源码证据索引）

| 证据 | 类型 | 位置 |
|------|------|------|
| 运行时 FOODS/CHAPTERS/SOLVED 计数 | A | GTA-1/5 运行时验证记录 |
| speed 3 vs 30 逐位一致 | A | GTA-2/5 diag 实验 |
| takeBox 插桩行为链 | A | GTA-1/5 插桩 |
| fp 稳定化收敛 | A | GTA-5 Batch 1/2 |
| 840/840 turbo 回放 | A | GTA-2 |
| fastSim 分歧 19 realOnly | A | GTA-2 |
| 全部源码摘录 | B | 行号（本文档与 00-06） |
| hot 钩子协议 / tuned target 玩家侧对应 / 小程序构建差异 | C | UNRESOLVED_ISSUES.md |
