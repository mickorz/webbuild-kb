# 00 源码档案（antpixelpuzzle）

> game-template-analysis v1.0 · 第一轮只读分析 · 2026-12-09
> 证据分级：A = 运行时验证（ego-browser 实测）· B = 源码直接证据 · C = 推断

## 1. 基本身份

| 项 | 值 | 证据 |
|----|----|------|
| 游戏 | 蚂蚁搬画 / Ant Pixel Puzzle（内部名 Crumb Colony） | B：`saveKey` `crumb-colony-v2`（STATE 节）；BGM 注释 `Background music of 蚂蚁搬画 / Crumb Colony` |
| 来源 | https://antpixelpuzzle.com/（曾用 ants.pomodiary.com，2026-11 迁移） | B：STATE 节 importMoved 迁移逻辑与 MOVED_MSG |
| 引擎 | 原生 Canvas 2D + 原生 JavaScript，无任何游戏引擎/库 | B：`_capture.json` engine=canvas；`getContext('2d')`；无 Phaser/PIXI 等特征 |
| 形态 | 单 HTML 文件承载全部游戏逻辑（内联 classic script，非 module、非 IIFE） | A：运行时 `typeof boot === 'function'`（顶层函数声明挂 window） |
| 文件 | 244 文件 / 约 10.3MB（git 跟踪 246 项） | B：`_manifest.json` / git 清单 |
| 运行 | 静态 HTTP（`http://`，file:// 被 ES module/限制挡住）；广告与统计离线静默失败 | B：`_capture.json` verified 记录；A：本地服务仅 `/api/ads-config` 404 |

## 2. 文件构成

| 类别 | 体量 | 说明 |
|------|------|------|
| index.html | 2.0MB / 13890 行 | 游戏本体 + SEO 落地页内容 |
| fonts/ + fonts.css | 7.8MB / 193 个 woff2 | Silkscreen（像素英文）+ ZCOOL QingKe HuangYou（像素中文）+ Noto Sans SC（正文），Google Fonts 全量本地化 |
| img/levels/*.png | 42 张 / 444KB | **SEO 落地页章节缩略图**（每 20 关一张，编号 1..821），游戏内菜单缩略图由 FOODS 程序化绘制（见 03 文档） |
| img/minigame-qr.png | 16KB | 微信入口二维码 |
| assets/ads.js | 12KB | 广告模块（延迟加载，与游戏本体通过 window.WEBADS 钩子解耦） |

## 3. 内联脚本结构（提取自 index.html）

| 脚本 | html 起始行 | 体量 | 职责 |
|------|------------|------|------|
| inline-0/1 | 44 / 46 | 小 | gtag 统计 consent 配置；`window.ADS_MODE='game'` |
| inline-2 | 460 | 小 | 首屏加载优化：有存档进度时先藏关卡列表（读 `crumb-colony-v2`） |
| inline-3 | 602 | 70KB | `window.SOLVED`：**840 关的已验证通关解序列**（每关一串列号），由构建流程从 tools/solutions.json 注入 |
| inline-4 | 603 | 1.75MB / 13285 行 | **游戏主体**：431 个函数 / 31 个分节 banner / 281 个顶层变量 |

行号换算：`inline-4.js` 第 L 行 = `index.html` 第 L+602 行（以 `function takeBox` 校准：10689 ↔ 11291）。

## 4. 主体脚本分节地图（inline-4.js 行号）

| 节 | 行号 | 行数 | 职责（B 级：注释+代码直读） |
|----|------|------|------|
| PIXEL ART (procedural) | 2-8483 | 8482 | **FOODS 关卡定义数组（840 条）** + mkGrid/paint/outline 程序化像素画工具 + 各章专属画法 |
| LEVEL GENERATION | 8484-8826 | 343 | buildLevel / tryBuild / levelPrint 指纹 / 各机制铺设（web/noodle/cracker/bigs/keys/hats/gates/ice） |
| FROST（生成侧） | 8827-8845 | 19 | 冰柜冻槽（frost）插入块 |
| TEXT | 9722-9745 | 24 | i18n 文案表入口（L10N） |
| STATE | 9746-9790 | 45 | 存档读入/迁移、全局游戏状态变量、canvas 引用 |
| SOUND | 9791-10120 | 330 | BGM 程序化合成（Web Audio，无音频文件）+ 音效 blip |
| ANT SPRITE | 10132-10193 | 62 | 蚂蚁精灵绘制（drawAnt/drawAnts） |
| DAILY PUZZLE | 10281-10387 | 107 | 每日一关纯函数调度（DAILY_EPOCH/FROM/GAP/池） |
| LEVEL FLOW | 10388-10473 | 86 | loadLevel / 统计上报 / 步骤日志 |
| LAYOUT | 10474-10567 | 94 | 几何布局 layout() / trayPt |
| TRAY | 10568-10791 | 224 | **takeBox（拿盒核心，机制枢纽）** / 各机制 xxxSync |
| FROST（实时侧） | 10792-10825 | 34 | 冻槽实时逻辑 |
| PATHING | 10826-10909 | 84 | getBFS / PathMap（含爬墙代价的 Dijkstra）/ findTarget |
| SIMULATION | 10910-11694 | 785 | 固定步长推进 advance/step、蚂蚁出洞与往返、bite、胜负判定、**fastSim/smartPlay/fogPlay 求解器** |
| FROST（绘制侧） | 11695-12232 | 538 | 冻槽绘制 |
| RESCUE | 12233-12496 | 264 | 时间回溯（静默重放求解）与提示 |
| RENDER | 12497-12603 | 107 | render 总装（groundCache/picCache/keys/slots/ants） |
| BOOSTERS | 12604-12729 | 126 | 机枪 + 飞碟道具 |
| END SCREENS / RESCUE ON SCREEN | 12730-12850 | 121 | 胜负结算界面 / 回溯界面 |
| MENU | 12851-12933 | 83 | renderMenu / CHAPTERS 章节表 / lazyArt 缩略图 |
| DAILY ON SCREEN | 12934-12978 | 45 | 每日关界面 |
| WECHAT MINI-GAME ENTRY | 12979-13045 | 67 | 微信小游戏入口 |
| CONTROLS | 13046-13222 | 177 | 全部 UI 事件绑定 / 道具使用 / 广告钩子 |
| WALKTHROUGH ON SCREEN | 13223-13257 | 35 | 攻略页（每关附验证过的通关顺序） |
| LOOP | 13258-13285 | 28 | **frame 主循环 + boot 入口 + window.claude 热钩子** |

## 5. 元数据与真值对照（关键差异）

| 数据源 | 关卡数 | 章节数 | 结论 |
|--------|--------|--------|------|
| 页面 SEO/FAQ（ld+json） | 720 | 36 | **过期文案** |
| 代码 `CHAPTERS`（41 章 + 末项 to:839） | 840 | 42 | B |
| `FOODS.length` 运行时 | **840** | - | A |
| `SOLVED` 键数 | 840（1..840 无缺号） | - | A/B |
| 菜单总星数 `FOODS.length*3` | 2520（=840×3） | - | B：菜单渲染代码 |

运行时口径一致（840/42/2520）；页面文案未随章节扩张更新。**模板化时以代码/运行时为准，页面 SEO 文案需同步改写。**

另有一处内部编号差异：机制注释里的"chapter 43/46"（bogo/blast/uturn）超出 CHAPTERS 上限 42——源码注释说明"chapters 23-32 曾在 440-459 并行构建后前移"，注释编号是构建期旧编号，与运行时章号不对应（B：tryBuild 内 F.sl 注释）。

## 6. 作者工具链痕迹（不在交付物内，但证明存在构建管线）

源码注释提到：`tools/verify.mjs`（每关真机验证 + 指纹存储）、`tools/solutions.json`（SOLVED 注入源）、`tools/tune.mjs`、`tools/bgm-inline.mjs`（BGM 从 audio/bgm.js 内联，构建在拷贝过期时失败）、`tools/check-daily.mjs`（每日调度两年校验）、`scripts/build-portal.mjs`（门户 SDK 构建）、`web/ads.js`、`worker/index.js`（统计 dashboard）。**该游戏有严格的"关卡先程序通关验证再上线"流程，SOLVED 与 levelPrint 指纹就是这套流程的产物**——模板化变体可以直接复用这套验证思想（见 04 文档）。

## 7. 已有运行验证基线（可直接用作回归）

`_capture.json`：字体/缩略图/二维码渲染正常；进每日关、4 连机制教学、2 次拿盒（方块消耗+计数递减+槽位入盒+蚁迹渲染）全通；唯一 404 为 `/api/ads-config`（离线预期）。
本次分析新增运行时验证：见 01/02 文档「A 级证据」各条。
