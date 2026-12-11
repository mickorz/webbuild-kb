# MOD-001 启动与菜单系统

> 状态：Base（基座全量继承）· 来源：REQ-BASE-005、REQ-BASE-062 · 源码：boot 13871、renderMenu 12851、menuPlace 12920 附近、CHAPTERS 12852

## 1. 功能目标与职责

提供游戏入口：品牌展示、章节分组关卡选择、每日一关卡、总进度（星数）、背景音乐开关、微信入口（外联，变体默认隐藏）。boot 时渲染一次，此后事件驱动更新。

## 2. 触发条件与操作规则

- 页面加载完成 → boot() → initParade/renderMenu/menuPlace。
- 关卡卡片：`n>=1&&n<=FOODS.length` 才可进入（deep link 校验）；未解锁卡片 disabled（unlocked = 前置关有星）。
- 解锁规则：`hereLevel()` 从第 1 关找第一个无星关；星级（1-3）≥1 即视为通过。
- 每日卡片：独立入口（不占 stars，不含解锁）。

## 3. 输入 / 输出 / 状态变化

- 输入：FOODS、CHAPTERS、save.stars、save.seen、location.hash/search。
- 输出：#menu DOM（品牌区/每日卡/章节标题/关卡卡网格/#totalStars）。
- 状态变化：点击卡片 → openLevel(i)（screen menu→game）。

## 4. 业务规则与边界情况

- 缩略图懒加载：IntersectionObserver rootMargin 900px（数百关时启动耗时优化）。
- 关卡卡缩略图程序化绘制（drawArt），锁定态叠暗罩。
- 章节表驱动：CHAPTERS `{key,from,to}`；i18n 缺失时显示键名。
- 深链：`#level-N` 直接 openLevel(N-1)（无视解锁）。

## 5. 与其他模块的交互

- FM-002（每日卡内容）、FM-007（totalStars 读 save.stars）、FM-003（进关后输入切换）。

## 6. 验收条件

- 菜单渲染完整（品牌/章节/卡片/星数）；点击已解锁关进入 game 屏（A 级实测）。
- 总星数 = `FOODS.length*3` 格式（60 关变体 = 0/180，A 级）。

## 7. 源码证据

renderMenu 12851、CHAPTERS 12852、lazyArt/paintArt 12864-12879、hereLevel 12893、boot 13871-13884。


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

- **REQ-BASE-005.1** 品牌区展示（英文像素字+中文标题+描述）（追溯：REQ-BASE-005）
- **REQ-BASE-005.2** 章节分组标题渲染（CHAPTERS 表驱动）（追溯：REQ-BASE-005）
- **REQ-BASE-005.3** 关卡卡片网格（缩略图/NO.XX/星数或 LOCKED/关名/难度 tag）（追溯：REQ-BASE-005）
- **REQ-BASE-005.4** 缩略图懒加载（IntersectionObserver 900px）（追溯：REQ-BASE-005）
- **REQ-BASE-005.5** 解锁判定（前置关 stars≥1；深链无视解锁）（追溯：REQ-BASE-005）
- **REQ-BASE-005.6** 总星数显示（FOODS.length×3）（追溯：REQ-BASE-005）
- **REQ-BASE-005.7** 每日一关卡（期数/关名/状态/开始按钮）（追溯：REQ-BASE-005）
- **REQ-BASE-005.8** 音乐开关（持久化 cc-music）（追溯：REQ-BASE-005）
- **REQ-BASE-005.9** 深链 #level-N 直达（追溯：REQ-BASE-005）
- **REQ-BASE-006.1** openLevel 校验索引范围并切 screen=game（追溯：REQ-BASE-006）
- **REQ-BASE-006.2** loadLevel 构建运行时 LV（棋盘 TypedArray/槽位/机制状态）（追溯：REQ-BASE-006）
- **REQ-BASE-006.3** layout 几何计算与 groundCache/picCache 重建（追溯：REQ-BASE-006）
- **REQ-BASE-006.4** 教学卡触发（maybeIntro→introBox，paused 冻结）（追溯：REQ-BASE-006）
- **REQ-BASE-006.5** HUD 初始化（剩余/关名/道具栏/难度弧）（追溯：REQ-BASE-006）
- **REQ-BASE-006.6** URL 深链 #level-N 与 ?daily 分流（boot）（追溯：REQ-BASE-006）

