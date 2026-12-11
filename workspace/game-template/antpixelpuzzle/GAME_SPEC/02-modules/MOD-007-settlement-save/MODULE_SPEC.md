# MOD-007 结算与存档

> 状态：Base（基座全量继承，键名须变体隔离）· 来源：REQ-BASE-007、REQ-BASE-008、REQ-BASE-083 · 源码：showWin 12733、showLose 12748、STATE 10348-10390

## 1. 结算规则

- 星数：`st = usedBoost===0 ? 3 : usedBoost===1 ? 2 : 1`（初始 inv=1 时上限受 INV0 影响，道具后用不扣星）。
- 胜利界面：#winBox（星数/用时/方块数/「没用道具，完美」）；星数写入 `save.stars[li]=max(prev,st)`。
- 失败界面：#loseBox + 救援按钮（loseSlot 加槽 / loseRw 时间回溯 / withBoost 道具）+ loseTip。
- 广告插播位：winBreakThen（WEBADS.brk），无广告环境直接执行。

## 2. 存档结构（save = crumb-colony-v2）

| 字段 | 含义 | 规则 |
|------|------|------|
| stars | `{关卡索引: 星数}` | 解锁推进（hereLevel 找首个无星关）；max 合并 |
| inv | `{slot,hand,gun,ufo}` | 初始各 1（INV0），用后不补（广告 refill）；老玩家一次性削减 invCut |
| seen | 教学卡/漏斗标记 | `introOk → seen[m]=1` |
| daily | `{日期key: {a,w,s,t,b,r,h}}` | 胜局覆盖、attempt 累加 |
| invCut | 削减标记 | 一次性 |

- 附属键：cc-att（尝试数）、cc-pid（统计 id）、cc-music、crumb-colony-lang、cc-imported（迁移标记）。
- 旧域迁移：`#import=<base64url>` 一次性合并（stars/inv 取大、seen/daily 并集、lang/music/pid 仅空缺时）。

## 3. 边界情况

- persist() 全程 try/catch（隐私模式失败静默）。
- 每日关不动 stars（独立记录）。
- **变体必须整体换键族**（主键+5 附属键），防与原作互染（GTA-5 实测键族替换 21 处）。

## 4. 验收条件

- 存档读写 roundtrip；迁移语义保持；变体键族零原作残留（GTA-5 A 级）。

## 5. 源码证据

STATE 10348-10390（KEY/importMoved/persist）、showWin 12733-12746、showLose 12748、updateHud 10500。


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
