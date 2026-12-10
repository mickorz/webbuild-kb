# OCEAN_PUZZLE_REQUIREMENTS — 海洋拼画（变体需求规格 · 完整目标产品定义）

> Game Template Factory v0.4 阶段二交付物 · 推导依据：
> ① `GAME_TEMPLATE_REQUIREMENTS.md`（蚂蚁搬画需求基座，REQ-BASE-*）② `variant-brief.md`（产品原始需求，BR-*）
> 本文档是**完整的目标产品规格**：实现 Agent 按此独立实现，无需猜测哪些原功能要继承。
> 每条需求带：REQ 编号 / 映射基座模块 / 验收标准。追踪矩阵见文末。

## 一、产品概述

**海洋拼画（Ocean Puzzle）**：一款海洋生物主题的像素颜色排序解谜游戏。玩家从托盘取盒放出同色鱼群，鱼群沿画框啃食海洋主题像素画，清空即胜。60 关（3 章：浅滩码头/珊瑚花园/深海），保留原作全部 40 个玩法机制与核心玩法，海洋视觉全量替换，独立存档，无任何原作品牌与外联残留。

- 引擎/形态：与基座一致（原生 Canvas 单文件静态站点，GTA-3 证实保留源码是最优路径）。
- 部署：独立目录（index.html + _local.html + fonts + img），零原作引用。

## 二、继承原游戏的需求（直接保留，REQ-INHERIT-*）

| REQ | 内容 | 映射基座 | 验收标准 |
|-----|------|---------|---------|
| REQ-INHERIT-001 | 核心玩法：取盒→入槽→鱼群寻路啃食→清空胜利 | MOD-10/11/12（REQ-BASE-020/021/022） | turbo 全量回放 60/60 通过 |
| REQ-INHERIT-002 | 40 个玩法机制全集（link/key/ice/big/web/belt/…） | MOD-14（REQ-BASE-024） | 机制目录键序不变；抽样关机制卡正常 |
| REQ-INHERIT-003 | 确定性引擎（TICK 整格时钟） | MOD-13（REQ-BASE-023） | speed 3 vs 30 抽样一致 |
| REQ-INHERIT-004 | 关卡生成器与可解性自验纪律（peel/deal/fastSim 自验） | MOD-21/22（REQ-BASE-031/032） | 每关 levelPrint 稳定收敛；无验证解不上线 |
| REQ-INHERIT-005 | 求解器与回放原语（fastSim/smartPlay/playOutG）作为附属验证能力 | MOD-23（REQ-BASE-033） | 逐关可生成解并真实回放通过 |
| REQ-INHERIT-006 | 教学与引导（机制卡/新手 coach/道具卡） | MOD-05（REQ-BASE-009） | 首关教学卡出现且可关闭 |
| REQ-INHERIT-007 | 胜负判定与 RUSH 收尾 | MOD-12（REQ-BASE-022） | 结算弹窗+星数行为正常 |
| REQ-INHERIT-008 | 输入链路（DOM 按钮/托盘点击） | MOD-25（REQ-BASE-035） | 真实点击抽样通过 |
| REQ-INHERIT-009 | 音频系统（BGM 合成+音效） | MOD-26（REQ-BASE-036） | 开关正常、无音频文件 404 |
| REQ-INHERIT-010 | UI 布局与移动端适配 | REQ-BASE-062 | 375×667 竖屏可玩 |

## 三、修改原游戏的需求（REQ-MODIFY-*）

| REQ | 内容 | 映射基座 | 实现方式（Engine Profile：canvas-inline） | 验收标准 |
|-----|------|---------|----------------------------------------|---------|
| REQ-MODIFY-001 | 主题深蓝海洋化 | REQ-BASE-061 | CSS `:root` 9 变量替换 | 菜单/关卡/结算全屏无原作棕色 |
| REQ-MODIFY-002 | 地面色海洋化 | REQ-BASE-053 | buildGround 11 色 hex 全文替换 | 棋盘背景呈海底蓝 |
| REQ-MODIFY-003 | 游戏名全量替换（蚂蚁搬画/OCEAN PUZZLE→海洋拼画） | §1/品牌/WX_NAME | i18n 短语替换 + title/meta | 产物「蚂蚁」字样零残留 |
| REQ-MODIFY-004 | 玩法文案海洋化（蚁穴→珊瑚巢/蚁群→鱼群/吃光了→游回了深海） | zh-CN 表 + 静态 DOM | i18n 短语替换（长串优先防误伤） | 关键词零残留（grep 计数=0） |
| REQ-MODIFY-005 | 章节名海洋化 | MOD-01（chapter.N） | zh-CN 表替换 | 菜单显示「浅滩码头」等 |
| REQ-MODIFY-006 | 关卡全量替换：60 关海洋像素画（六要素 id/name/diff/pal/chunk/build） | MOD-20/21（REQ-BASE-040） | FOODS 数组结构定位替换（序列化注入） | 字符集校验 60 关无缺失；turbo 60/60 |
| REQ-MODIFY-007 | 章节表替换（1-3 章 ×20） | MOD-01 | CHAPTERS 锚替换 | 菜单 3 章 60 卡 |
| REQ-MODIFY-008 | 每日池替换（easy 40/hard 20 变体 slug） | MOD-06（REQ-BASE-010） | DAILY_EASY/HARD 单行替换 | 每日抽取命中变体关 |
| REQ-MODIFY-009 | 总星数自适应 | MOD-01 | FOODS.length×3 自动（60×3=180） | 菜单 0/180 ★ |

## 四、新增需求（REQ-ADD-*）

| REQ | 内容 | 验收标准 |
|-----|------|---------|
| REQ-ADD-001 | 启动壳 _local.html（独立部署入口） | 拷走目录即可 serve 游玩 |
| REQ-ADD-002 | 资源包 manifest（全文件 SHA256） | validate 逐文件一致 |
| REQ-ADD-003 | 变体自定义 CSS 注入通道（injectCss） | 产物含 variant inject 标记 |

## 五、删除需求（REQ-REMOVE-*）

| REQ | 内容 | 映射基座 | 验收标准 |
|-----|------|---------|---------|
| REQ-REMOVE-001 | 原作统计（gtag/consent/sendBeacon） | §9（REQ-BASE-070） | 产物 googletagmanager/dataLayer 零残留 |
| REQ-REMOVE-002 | 原作广告（ADS_MODE/ads.js） | §9（REQ-BASE-071） | 产物 ads 引用零残留 |
| REQ-REMOVE-003 | 结构化数据与 SEO 身份（ld+json/canonical/og/twitter） | §9 | 产物零残留 |
| REQ-REMOVE-004 | 微信入口（wxside/wx-chip/wxnudge + WX_IMG 卡） | REQ-BASE-072 | CSS display:none + 运行时无入口 |
| REQ-REMOVE-005 | 原作品牌字样（蚂蚁/蚁穴/蚁群等 66 处） | 全局 | grep 计数=0 |

## 六、模块实现要求

- **玩法模块**：源码保留（INHERIT-001/002/003/005）；FOODS 之外的脚本段不动。
- **美术模块**：FOODS 60 关 build() 重写（海洋生物/场景，pal 单字符约束 + build 输出字符 ⊆ pal）；ground 11 色；SEO 缩略图每章首关 drawArt 截图。
- **UI 模块**：菜单/结算/教学文案 i18n 替换；布局保留。
- **主题模块**：:root 9 变量 + buildGround 11 色 + injectCss。
- **存档模块**：键族 6 键全换 oceanpuzzle-*（主键/att/pid/music/lang/imported）。
- **关卡数据**：60 关六要素 + seed 重试写回（产物 tray 与解同源）。

## 七、资源需求

| 资源 | 规格 |
|------|------|
| 像素画 | 60 关程序化（6 体型模板参数化：椭圆鱼/圆鱼/纵鱼/长条鱼/触手生物/场景），14-20 格，pal 4-6 色 |
| SEO 缩略图 | 3 张（每章首关 drawArt px=8 截图） |
| 字体 | 原作三字体全量本地化（fonts.css + 193 woff2） |
| 图标 | 原作保留（换装属 GTA-6 像素资源级） |
| QR 图 | 原 img/minigame-qr.png（UI 已隐藏，文件随包） |

## 八、兼容性约束

- 原作源码只读：所有修改经构建器结构定位注入，SHA256 前后一致。
- 产物自包含：无原作目录引用；离线可玩（外联全隔离或静默）。
- 跨次构建一致：同配置产物 SHA 相同。
- 移动端：375×667 竖屏可玩（基座已有适配）。

## 九、验收标准

| # | 验收项 | 门槛 |
|---|--------|------|
| 1 | 原作源码 SHA 不变 | 前后一致 |
| 2 | 60 关字符集校验 | build 输出 ⊆ pal，零 undefined 格 |
| 3 | 解生成 | 60/60 smartPlay+真实回放通过（seed 重试上限 6） |
| 4 | turbo 真实引擎全量 | 60/60 通过 |
| 5 | 逐关指纹 | 稳定化收敛比对（漂移列 INFO，行为验证为准） |
| 6 | visible 真实点击 | ≥2 关（含 1 个 adv）三星 |
| 7 | 品牌零残留 | 蚂蚁/蚁穴/蚁群/微信 grep=0 |
| 8 | 存档隔离 | oceanpuzzle-* 键族，原作键零残留 |
| 9 | manifest | 产物逐文件一致 |
| 10 | boot pageerror | 0 |

## 十、待确认问题

1. parade 蚂蚁横幅的海洋化（像素精灵换装）——产品方确认保留吉祥物妥协 or 换装（GTA-6 像素资源级）。
2. 微信 QR 卡：已 CSS 隐藏；是否需要物理删除 WX_IMG 文件。
3. 关卡规模是否扩至 120（管线已就绪）。

## 需求追踪矩阵（→ 现有实现证据）

> 对照参考：现有 ocean-puzzle 构建（GTA-3~5 实现）作为「需求→实现」映射的验证样本。

| REQ | 实现位置（builds/ocean-puzzle/index.html 或变体源） | 证据 |
|-----|---------------------------------------------------|------|
| INHERIT-001/002/003/005/007/008/010 | 源码保留段（HUD/LOOP/PATHING/SIMULATION 等节） | turbo 60/60（validation/replay-results.json） |
| INHERIT-004/006 | tryBuild/coachStart/maybeIntro 保留段 | L1 教学卡可见（validation 截图） |
| INHERIT-009 | SOUND 节保留 | 音频开关 UI 正常 |
| MODIFY-001 | `:root` 9 变量（build-meta compose.theme=9） | grep --soil → #0c1c2a |
| MODIFY-002 | buildGround 11 色（compose.ground=11） | grep #8a6440 = 0 |
| MODIFY-003/004 | i18n 蚂蚁×66/蚁穴×8/吃光了×1（compose.i18n） | grep 蚂蚁 = 0 |
| MODIFY-005 | 章节（浅滩码头） | 菜单文本含「浅滩码头」 |
| MODIFY-006 | FOODS 60 关（compose.foodsReplaced） | 运行时 FOODS.length=60 |
| MODIFY-007 | CHAPTERS 3 章 | 运行时 CHAPTERS.length=3 |
| MODIFY-008 | DAILY_EASY/HARD 池 | 每日抽取=tangfish（L5） |
| MODIFY-009 | totalStars 0/180 | 运行时 #totalStars |
| ADD-001 | _local.html 启动壳 | 文件存在 |
| ADD-002 | resources-manifest.json 205 文件 | validate PASS |
| ADD-003 | variant inject style 标记 | grep "variant inject"=1 |
| REMOVE-001/002/003/004 | 隔离统计 3132 字节删除 + CSS 隐藏 | grep googletagmanager/ADS_MODE/og: = 0 |
| REMOVE-005 | i18n 全清 | grep 蚂蚁 = 0 |

**追踪结论**：20 条需求全部有实现证据，未发现遗漏或非预期修改（构建器结构定位注入，源码保留段 SHA 校验）。
