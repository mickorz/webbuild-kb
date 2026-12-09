# 02 玩法机制（antpixelpuzzle）

> 证据分级同 00 文档。行号引用 inline-4.js。

## 1. 核心玩法（一句话 + 规则表）

**颜色排序解谜**：像素画由 N 格彩色方块拼成；玩家从 4 列盒子队列中拿盒子入槽（每盒 = 一队同色蚂蚁），蚂蚁按 BFS 最短路走到画作边缘可及的同色格，一口一口啃掉扛回蚁穴；槽位有限（5），盒子队列有前后排约束，全部格子清空即胜。

| 规则 | 实现 | 位置 |
|------|------|------|
| 拿盒约束：只能拿最前排 | `takeBox(ci,k)`：k>0 需 handMode（随手拿道具） | 10689 |
| 连体盒必须两盒同时最前且占两槽 | link 分支：找配对列、freeN<2 拒绝 | 10700-10713 |
| 锁盒需金钥匙解锁 | keysState + checkKeys 释放 + flyKey | 11110-11120 |
| 蚂蚁走最短路，可翻越（代价 14） | PathMap.climb Dijkstra | 10840 |
| 蚂蚁按时钟整格推进（确定性） | TICK=1/120，u 按格数累加 | 10911 / 10940 |
| 每格 hp：普通 1、冰 2、大块 n | bite 三分支 | 11081 |
| 盒子数字 = 蚂蚁数，放完盒走 | `b.n--`，`b.n<=0` 出槽 exitFx | 10937-10945 |
| 胜：left===0 且蚁/钥匙/特效全静 | step 末尾条件 | 10974 |
| 负：无可拿盒且无可救 | canBite/canTake/pairsOnly/handHelps 判定 → showLose | 10978-10988 |
| 全盒出队后 RUSH 8 倍速收尾（结局不变） | rushing/curSpeed | 10913-10915 |

**确定性设计（B，SIMULATION 头注释）**："ants leave as soon as there is something to eat, but their timing is counted in whole board cells on a fixed clock, never in pixels, frame times or random speeds. The same taps therefore play out the same on every screen"——这是每关可离线验证的理论基础。

## 2. 机制目录（40 个，DAILY_MECHS，10321）

A 级：运行时 `DAILY_MECHS.length = 40`。每关启用的机制由 `levelMechs(LV)`（10325）按结构特征判定。逐个含义（B：代码注释直读；章号来自注释，构建期编号与运行时章号有偏移，见 00 文档）：

| 机制 | 玩法含义 | 关键代码 |
|------|---------|---------|
| link 连体盒 | 两盒锁链绑定，同时入槽同时清 | takeBox link 分支 10700 |
| key 锁和金钥匙 | 2×2 金钥匙埋画中，四周啃开自动飞向最前锁 | checkKeys/flyKey 11110 |
| ice 冰块 | 冻住的格需两口（第一口扛回冰） | bite hp 分支 + ice 字段 |
| big 大数字块 | 多格大块，一口块 hp=n | bigs/tryBuild 9532 |
| web 蜜蛛网 | 矩形区域兵蚁（soldier c<0）才能啃 | findTarget color<0 分支 10896 |
| arc 难度曲线 | 关卡节奏曲线 HUD（ARCS 表） | drawArcCurve 10448 |
| belt 传送带 | 每 N 次拿盒列右移 | LV.conveyor + beltTick |
| wrap 包装纸 | under/under2 覆盖层，蚂蚁可踩撕 | covG 10860 |
| noodle 面条 | 只能从松端吸食的链格 | sp/sn + looseG 10861 |
| night 黑夜 | 南瓜灯照亮黑暗 | F.night + drawNight |
| pop 爆米花机 | 挖出后炸飞周围格 | popBang 11147 |
| snow 雪 | 雪堆掩埋，落雪周期 | E.snow + drawSnow |
| crack 鞭炮串 | 引信烧断连锁爆 | crackers/crackBang 11133 |
| tide 潮汐 | 涨潮淹没低位格 | E.tide + tideIsUp |
| hat 魔术帽对 | 两洞互通（蚂蚁虫洞） | hats + warp Map 10866 |
| order 点单 | 票夹槽位必须按点单色 | tickets + ticketSlot 10720 |
| queue 排号 | 盒子需排到号才能拿 | b.qn + queueWaits |
| table 共享桌 | 拿走后同伴提前上桌 | tableSync 10744 |
| seat 让座 | 与右列前排换位 | seatSync |
| pot 回锅 | 拿走后后面的沉底回锅 | potSync 10748 |
| duo 双色盒 | 一盒两色分两半释放 | c2/n2 + duoSync 10739 |
| magnet 磁铁 | 磁吸直达（跳寻路） | magnets + magnetMap |
| hop 跳格 | 盒子跳到别列 | hopSync |
| slump 塌方 | 悬空块坠落 | E.slump + drawSlumpFx |
| ticket 点单票 | （=order 的数据面） | E.tickets |
| mirror 镜像 | 镜像复制区域同步啃 | mirrorPairs/mirrorWarp |
| togo 打包 | 入槽盒等待配对打包色 | togoSync 10752 |
| gate 水闸 | 拉杆开关闸门挡蚁 | E.gates + gateSettle |
| scale 天平秤 | 拿盒需两侧平衡 | scaleBuzz/scaleOn |
| mold 霉菌 | 沿线程蔓延封格 | molds + moldWatch 11120 |
| cut 插队 | 拿走后左列前排插到本列 | cutSync |
| bell 校铃 | 挖出后全局效果 | bells + bellRing |
| refund 退货券 | 拿走后别列同色前排沉底 | refundSync 10765 |
| zip 拉链列 | 拉动后右列并入本列 | zipSync |
| merge 合并列 | 盒子合并 | mg + mergeSync |
| frost 冰柜冻槽 | 槽位冻结，解冻计时 | FROST 三处插入块 |
| bogo 买一送一 | 拿一盒送后面一盒 | bogoSync 10760 |
| blast 定向爆破 | 拿雷管盒炸区域 | blastSync 10756 |
| bridge 搭桥格 | 啃开后形成新通路 | E.bridges |
| uturn 掉头 | 盒子列内掉头 | ut |

（运行时实测第 1 关 `levelMechs(LV) === []`——入门关零机制，教学逐关叠加。）

## 3. 教学与引导系统（B）

- 机制教学卡：`introNext()`（10360）——每日关取第一个没见过的机制，普通关取本关 `F.intro`；seen 标记入存档（A：初始 save.seen 实测含 m1/link/key/ice/arc/belt）
- 新手 coach：`coachStart/coachTick/coachBlocks`（10234 附近），第 1-4 关手把手引导（li<4 时 stuckNote 提示）
- 攻略页：每关附 SOLVED 解序列的可视化（WALKTHROUGH ON SCREEN）
- 难度曲线：tier 分档 intro/normal/adv/hard/expert + ARCS 节奏曲线（每章波浪式）

## 4. 每日一关（B）

纯函数调度（10281-10315）：`DAILY_EPOCH=2026-09-30`（期数起点）、`DAILY_FROM=2026-07-01`、`DAILY_GAP=60` 天不重复、周三/周日抽困难池（DAILY_HARD_DAYS=[3,0]）；池是**关卡 id 列表**（非索引，新关不挪日程）；`dailyLevel(day)` 贪心抽取由日期哈希扰动。每日关不动 stars、不给奖励。A 级旁证：实测打开的每日关显示「第 41 期 · 越南河粉（pho）」，pho 在 DAILY_HARD 池中。

## 5. 道具与广告（B）

- 四道具 `BOOSTS=['slot','hand','gun','ufo']`：+1 槽位 / 随手拿（非前排）/ 机枪（速啃）/ 飞碟（抓走）；`INV0=1` 初始各 1，用光只能看激励视频补（无广告环境 toast 提示）
- 每关保证零道具可通（注释：Every level is verified clearable with none of them）

## 6. 存档语义（B + A）

- 星数：每关 0-3 星（stars map，解锁按星数推进：`hereLevel()` 找第一个无星关）
- 道具库存、机制已见标记、每日记录（w 胜/s 步数/a 尝试）、旧域迁移合并语义（取大/并集）

## 7. 状态转换图（A：menu/game 实测；子态 B）

```mermaid
flowchart TD
    A[menu 屏] -->|openLevel| B[game 屏]
    B -->|loadLevel 同关或下一关| B
    B -->|全部格子清空| C[win 结算]
    B -->|无可行动| D[lose 结算 含道具救援]
    C -->|下一关| B
    C -->|返回| A
    D -->|重试 回溯| B
    D -->|返回| A
```

## 8. 与 `_capture.json` 基线的行为对应

| 基线行为（已验证） | 本次定位的代码 |
|------------------|----------------|
| 进每日关弹 4 连教学 | introNext 机制卡顺序 link/key/ice/big（FOODS[442] 层面） |
| 拿盒后方块消失、计数递减 | takeBox + LV.cols.shift + 「再拿 N 次前排右移」= belt 机制 toast |
| 槽位入盒、蚁迹渲染 | slots/enter 动画 + findTarget 路径 |
| 404 仅 /api/ads-config | STAT 域名门禁 + canAd 无广告环境 |
