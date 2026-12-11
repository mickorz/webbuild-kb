# MOD-003 托盘与取盒输入

> 状态：Base（基座全量继承）· 来源：REQ-BASE-020、REQ-BASE-035 · 源码：takeBox 11291、tapBox/tap 12254、renderTray 10580、CONTROLS 13648

## 1. 功能目标与职责

把玩家的托盘点击转成「取盒入槽」：点击合法性判定 → 盒子从列队列移到槽位 → 触发机制钩子 → 渲染更新。这是玩家唯一的主动操作入口（其余为道具/按钮）。

## 2. 输入与触发

- DOM：托盘 4 列（.tcol），每列渲染前 3 排（.box.front/.back/.back2，更多显示 +N）；仅 k===0（前排）或 handMode 的 k>0 可点。
- 点击链：`btn.onclick → tapBox(ci,k) → takeBox(ci,k)`（job/rewindFx 运行时忽略）。
- 移动端：同一 pointer 事件链（CSS touch-action 由页面统管）。

## 3. 取盒判定链（顺序即规则）

1. `over||paused||coachBlocks` → 忽略。
2. `gateSettle(true)`（水闸闸门先结算）。
3. `locked` → toast「上锁」+ 音效（x{ci}.{k}.L 日志）。
4. `queueWaits`（排号未到）→ 拒绝（.Q）。
5. `scaleBuzz`（天平不平衡）→ 拒绝。
6. **连体盒 link**：必须 k===0 且配对列前排同 ready，且 free≥2；两盒同时 shift 入相邻两槽。
7. `ticketSlot<0`（槽满/点单不符）→ 拒绝（.F）。
8. k>0 需要 handMode（随手拿道具），否则拒绝（.H）。
9. 通过 → `LV.cols[ci].splice(k,1)` → 入槽（enter 动画 t=ENTER_T+0.1）→ 12 个机制 Sync 钩子（potSync/cutSync/refundSync/zipSync/uturnSync/togoSync/duoSync/bogoSync/blastSync/frostSync/ticketSync/mergeSync…）→ findTarget 预检提示 → beltTick（传送带计数）→ renderTray/updateHud。

## 4. 输出与状态变化

- LV.cols[ci] 少一盒、slots[si].box=盒、LV.takes++、inv.hand--（若用道具）、runSeq 日志（t{ci}.{k}.{id}.{ds}）。
- **A 级**：运行时插桩 tc=1、盒子消耗、入槽、蚂蚁出动（GTA-1/5）。

## 5. 边界情况

- 连体盒：两盒一起进槽（占两槽），一盒吃完等另一盒（wait 状态）。
- 送盒即满：槽满时 toast「槽位已满」。
- 全部拒绝路径写步骤日志（x{ci}.{k}.{why}），供 dashboard 回放。

## 6. 验收条件

- 合法点击 100% 入槽；非法点击 100% 拒绝并 toast（A 级：refused 计数与 L 系列拒绝日志）。

## 7. 源码证据

takeBox 11291-11360、renderTray 10580-10688（前排可点绑定）、ticket 系 10720-10724。


---

## 文档族（本模块）

- MODULE_SPEC.md（本文档，功能需求）
- SDD.md（源码事实与系统设计）
- ACCEPTANCE.md（验收标准）
- UI_DESIGN.md / RULES.md（适用时）

## 关联

- 全局流程：01-core-flows/GAME_CORE_FLOW.md
- 全局 SDD：03-system-design/SDD_OVERVIEW.md
- 追踪：10-traceability/REQUIREMENT_TRACEABILITY.md（REQ-BASE 分布矩阵）
