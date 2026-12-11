# 10 验收与测试规范（Acceptance & Test Specification）

> 分五层：静态/规则模拟/真实引擎/真实点击/兼容性。全部可自动化（GTA-2~5 工具链）。

## 1. L1 静态完整性

- SOLVED 键连续覆盖 1..N、序列字符 ⊆ 0-3。
- 硬断言：SOLVED 条数 == FOODS 条数（静态 build() 口径 + 运行时口径双检）。

## 2. L2 规则模拟回归（fastSim，预筛）

- 全量回放 SOLVED：fastSim(E,cols,S,policy,rnd,prefix) 逐关 end(left===0)。
- 已知局限：fastSim 偏乐观/偏保守分歧（原作 19/840 realOnly；变体 16/60）——**预筛通过 ≠ 最终通过**。

## 3. L3 真实引擎回放（turbo，发布门槛）

- 每关 fresh context + fp 稳定化（loadLevel 循环至指纹收敛）+ prefix 真实回放（quiet loadLevel → idleNow 门 → takeBox → advance）。
- 通过判据：left===0 且无 refused/stalled/timeout。
- 实测：原作 840/840（101s@speed30）；变体 20/20、60/60。

## 4. L4 真实点击（visible，抽样 ≥2）

- fresh context → openLevel → 关教学卡 → **当前 tray 运行时求解**（smartPlay+真实回放校验）→ 真实点击执行 → 断言（winShown + !loseShown + left===0 + ★★★）。

## 5. 功能验收清单

| # | 项 | 判据 |
|---|----|------|
| F1 | boot 无 pageerror | pageerror 栈空 |
| F2 | 进关（含每日） | dailyBox/daily 关卡加载 |
| F3 | 教学卡序列 | 首见机制逐张出现且可关 |
| F4 | 取盒 | 盒消耗+入槽+蚂蚁出动（插桩计数） |
| F5 | 胜负 | 胜利界面+星数+失败救援入口 |
| F6 | 存档 | 键族隔离（变体键）+ roundtrip |
| F7 | 菜单 | 章节/卡片/总星数（N×3） |
| F8 | 音乐/音效 | 开关+无音频 404 |

## 6. 兼容性

- 视口：1524×700（桌面）与 375×667（移动）双检。
- 浏览器：Chromium 基线（playwright）；外部引擎差异不在范围。
- 离线：断网全功能（统计/广告静默）。

## 7. 非预期修改检测

- 基础源码 SHA256 前后一致（构建器只读保证）。
- 资源 manifest 逐文件比对（构建产物 vs 验收时）。
- 原作品牌词 grep=0（蚂蚁/蚁穴/蚁群/微信入口）。
