# 未确认问题（Unresolved Issues）

> 全部为 C 级推断或未完成核实项。定级依据见 SOURCE_EVIDENCE.md。

## UI-001 window.claude?.hot 热更新钩子

- 现象：主脚本末尾 `window.claude?.hot?.snapshot?.(()=>({screen,li})); window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(...)`
- 推断：作者开发期 harness（claude 助手）的注入通道——boot 参数可注入、状态可快照。
- 未确认：snapshot 的完整消费协议；是否影响发布构建（产物中保留——可选链安全，运行时无 window.claude 则走 boot 兜底，**A 级已验证不影响**）。
- 变体影响：无（可保留或删除）。

## UI-002 tuned tier target 与玩家实测难度对应

- 现象：TIERS.adv/hard/expert 的 target（sensible 16 局胜率 0.5/0.3/0.15）是构建期难度旋钮。
- 推断：target 与真人通关率正相关但系数未知。
- 待办：若变体需要精确难度分级，需真人试玩校准（或保留原作映射直接使用）。

## UI-003 微信小游戏构建差异

- 现象：源码含 WECHAT 节与 scripts/build-portal.mjs 引用；网页版/小程序版/门户版的条件编译差异未完整梳理。
- 影响：变体（网页版）不涉及；若未来要出小程序版需梳理。

## UI-004「首次 buildLevel tray 不稳定」根因

- 现象（GTA-4/5）：同 context 首次 buildLevel 输出的 tray 与后续调用不同（多态翻转，非二态）；跨 context 更显著。
- 已排除：全局词法变量 diff 干净（CDP globalLexicalScopeNames 快照）；hash/rng 纯函数。
- 规避（已验证）：fp 稳定化循环（收敛判据）+ 每关独立 context + 解生成/校验/重放同 context 语义对齐。
- 待办：定位泄漏变量（候选：Fast64Array 复用之外的隐藏状态；可用 heap snapshot 对比深挖）。

## UI-005 fastSim 分歧方向

- 现象：原作 19/840、变体 16/60 全部「模拟失败、真实通过」（偏保守）；无反向样本。
- 待办：方向性是否恒定需更多样本；在新机制组合上重新抽样（GTA-5 批注）。
