# MOD-010 外联与平台（统计 / 广告 / 微信 / 迁移）

> 状态：Base（**变体默认全部隔离/删除**——域名门禁 + 构建器删除 + CSS 隐藏三层已实测）· 来源：REQ-BASE-070/071/072/073 · 源码：LEVEL FLOW 10388-10430、CONTROLS 13648-13824、WECHAT 13581-13645

## 1. 统计（可选层）

- 门禁：`STAT=/^(antpixelpuzzle\.com|ants\.pomodiary\.com)$/.test(hostname)`——**非原作域全静默**。
- 上报：sendBeacon /api/ev（事件）与 /api/run（步骤日志，t/x/g/u/s/r/h 编码可回放）；GA4 level_start/level_complete（gtag 存在才发）。
- 漏斗：trackFunnel（菜单到达/首关点击，一次性 seen 标记）。
- 变体行为：换域后零网络请求（GTA-2/5 验证）。

## 2. 广告（可选层）

- 双路：PORTAL SDK（门户构建）与 window.WEBADS（H5 Games Ads，web/ads.js 延迟加载）。
- 场景：胜利插播 winBreakThen、道具补给 rewarded（withBoost→adBox→finish(ok)）、120s 守卫。
- 无广告环境：canAd()=false → 道具空了只 toast、win 无插播——**不影响可玩性**（A 级）。

## 3. 微信入口（可选层）

- JS 动态插入 wxside/wx-chip/wxnudge 三组件（brand.insertAdjacentHTML）+ WX_NAME/WX_IMG 常量。
- 变体处理：CSS `.wxside,.wx-chip,.wxnudge{display:none!important}`（GTA-5 验证视觉隐藏）。

## 4. 迁移（一次性）

- `#import=<base64url>`：旧域存档合并（stars/inv 取大、seen/daily 并集、lang/music/pid 补缺），cc-imported 标记防重入。

## 5. 变体契约

- 以上四层全部可选：隔离后游戏功能完整（GTA-2/5 无广告全通验证）。
- 若需保留统计：替换上报端点与 pid 键即可（结构不变）。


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


## §4A 原子需求清单（GTA-6 Batch 2 原子性审计产出）

> 来源：REQ-BASE 母需求拆分；每条 = 一个可独立验收的行为。完整审计见 10-traceability/REQUIREMENT_ATOMICITY_AUDIT.md。

- **REQ-BASE-070.1** STAT 域名门禁（非原作域全静默）（追溯：REQ-BASE-070）
- **REQ-BASE-070.2** sendBeacon /api/ev 事件上报（追溯：REQ-BASE-070）
- **REQ-BASE-070.3** /api/run 步骤日志（t/x/g/u/s/r/h 编码可回放）（追溯：REQ-BASE-070）
- **REQ-BASE-070.4** GA4 level_start/level_complete（追溯：REQ-BASE-070）
- **REQ-BASE-070.5** 漏斗 trackFunnel（一次性 seen 标记）（追溯：REQ-BASE-070）
- **REQ-BASE-071.1** 双路适配（PORTAL SDK/WEBADS）（追溯：REQ-BASE-071）
- **REQ-BASE-071.2** 胜利插播 winBreakThen（追溯：REQ-BASE-071）
- **REQ-BASE-071.3** 道具补给 rewarded（adBox 确认+120s 守卫）（追溯：REQ-BASE-071）
- **REQ-BASE-071.4** GAME_AD_HOOKS 暂停钩子（追溯：REQ-BASE-071）
- **REQ-BASE-071.5** 无广告环境完整降级（追溯：REQ-BASE-071）
- **REQ-BASE-072.1** 三组件动态插入（wxside/wx-chip/wxnudge）（追溯：REQ-BASE-072）
- **REQ-BASE-072.2** WX_NAME/WX_IMG 常量（追溯：REQ-BASE-072）

