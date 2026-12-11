# 源码证据索引（Source Evidence Index）

> 证据分级与采集方式的完整索引。详细摘录见 GTA-1~5 执行报告与 00-06 分析文档。

## A 级（运行时验证）

| 证据 | 验证方式 | 出处 |
|------|---------|------|
| FOODS=840 / CHAPTERS=42 / SOLVED=840 / DAILY_MECHS=40 | ego-browser evaluate 直读 | GTA-1 |
| levelPrint 确定性（三次全等） | 同会话三次 buildLevel+指纹 | GTA-1/5 |
| takeBox 行为链（消耗/入槽/蚂蚁） | DOM 点击+插桩计数 | GTA-1 |
| speed 3 vs 30 逐位一致 | 7 关双速回放对比 | GTA-5 |
| 原作 840/840 turbo 回放 | 每关独立 context | GTA-2 |
| fastSim 分歧 19 关 realOnly | fast+turbo 对照 | GTA-2 |
| 变体 20/20、60/60 turbo | 每关独立 context+fp 稳定化 | GTA-5 |
| visible 双三星 | 真实点击+结算断言 | GTA-4/5 |
| 存档键族隔离 | 运行时 localStorage 键枚举 | GTA-5 |
| 每日抽取命中变体池 | dailyLevel 运行时 | GTA-5 |
| 蚂蚁词零残留 | grep 计数 | GTA-4 |
| ground 11 色替换 | 全文替换计数 | GTA-4 |
| i18n 66 处替换 | 全文替换计数 | GTA-4 |

## B 级（源码直读，关键摘录位置）

见 GAME_SPEC 各文档内「源码证据」节与 00/01/02/06 分析文档。核心：
- boot 13871 / frame 13261 / openLevel 12919 / loadLevel 10435 / takeBox 11291
- tryBuild 10106 / levelPrint 10031 / fastSim 9767 / playOutG 12307
- DAILY 10281 / STATE 10348 / SOUND 10393 / CONTROLS 13648

## C 级（推断，未确认）

- window.claude.hot 完整协议
- tuned target 与玩家难度的对应
- 小程序构建差异清单
