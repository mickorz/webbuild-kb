# CrazyGames 热门游戏 · 采集覆盖清单

- 采集时间：2026-12-03
- 来源页：https://www.crazygames.com/hot （页面标题：Hot Games This Month on CrazyGames）
- 获取方式：playwright 渲染 + 4 次滚动加载（首屏懒加载项），按 `a[href*="/game/"]` 提取 slug 与标题
- 对照基准：`workspace/game-clone/crazygames/` 下已落盘的采集目录
- 覆盖情况：**19 个热门游戏，已采集 2 个（10.5%），未采集 17 个**

## 一、覆盖总览

| # | 游戏 | slug | 状态 | 引擎 | 落盘规模 |
|---|------|------|------|------|----------|
| 1 | Dig A Hole | `dig-a-hole-jav` | ✅ 已采集 | Three.js | 7 文件 / 1.4 MB |
| 2 | Fidget Spinner Idle | `fidget-spinner-idle-mtd` | ✅ 已采集 | Godot | 7 文件 / 24.7 MB |
| 3 | Shred the Evidence | `shred-the-evidence` | ⬜ 未采集 | 待识别 | — |
| 4 | Eldritch Mob | `eldritch-mob` | ⬜ 未采集 | 待识别 | — |
| 5 | Waste to Wow! | `waste-to-wow` | ⬜ 未采集 | 待识别 | — |
| 6 | Stuck in Time | `stuck-in-time` | ⬜ 未采集 | 待识别 | — |
| 7 | Matching Moments | `matching-moments` | ⬜ 未采集 | 待识别 | — |
| 8 | World Z Defense - Zombie Defense | `world-z-defense---zombie-defense` | ⬜ 未采集 | 待识别 | — |
| 9 | City Tycoon 2.0 | `city-tycoon-2-0` | ⬜ 未采集 | 待识别 | — |
| 10 | Scrub Shift | `scrub-shift` | ⬜ 未采集 | 待识别 | — |
| 11 | Zero Gravity Battleground | `zero-gravity-battleground` | ⬜ 未采集 | 待识别 | — |
| 12 | Sweety Ludo | `sweety-ludo` | ⬜ 未采集 | 待识别 | — |
| 13 | Field Master | `field-master` | ⬜ 未采集 | 待识别 | — |
| 14 | Red Pen Panic | `red-pen-panic-ibn` | ⬜ 未采集 | 待识别 | — |
| 15 | Jet Rush | `jet-rush` | ⬜ 未采集 | 待识别 | — |
| 16 | Heroes Unite | `heroes-unite` | ⬜ 未采集 | 待识别 | — |
| 17 | Police vs Thief: 1&2 Players | `police-vs-thief-1-2-players` | ⬜ 未采集 | 待识别 | — |
| 18 | Fashion Shop Tycoon | `fashion-shop-tycoon` | ⬜ 未采集 | 待识别 | — |
| 19 | 911: Prey | `911-prey` | ⬜ 未采集 | 待识别 | — |

> 说明：slug 取自页面链接，个别 slug 与展示名不一致（如 `dig-a-hole-jav` 显示为 "Dig A Hole"、`red-pen-panic-ibn`），采集时必须用 slug。

## 二、已采集的两个（可复核）

| slug | 引擎 | 判定证据 | 离线验证 |
|------|------|----------|----------|
| `dig-a-hole-jav` | Three.js | `THREE.*` / `WebGLRenderer`（压缩包内不相邻） | 0 404 / 0 外网请求 / 3D 场景正常 |
| `fidget-spinner-idle-mtd` | Godot | `index.pck` + `GODOT_CONFIG` | 0 404 / 0 外网请求 / Level 1 画面正常 |

两个都已进预览页「小游戏」分类，可按需启动：`https://game-<slug>.localhost/`。

## 三、未采集的 17 个：建议的推进方式

不要直接批量盲抓——先识别引擎，再决定要不要走专用策略：

```bash
# 1) 逐个在线识别引擎（约 15s/个，门户站懒加载需要窗口）
node .claude/skills/check-engine/scripts/check-engine.mjs \
  --url "https://www.crazygames.com/game/<slug>" --cdn game-files.crazygames.com --no-write

# 2) 需要采集的按统一路径落盘
cd workspace/game-clone
node ../../.claude/skills/game-clone/scripts/crazygames/capture-game.mjs \
  --url "https://www.crazygames.com/game/<slug>" --out ./crazygames/<slug>

# 3) 登记进预览页（自动归入「小游戏」，引擎标签自动带上）
cd ../.. && node preview/register.mjs --games
```

优先级建议：

| 优先级 | 游戏 | 理由 |
|--------|------|------|
| P0 | Godot/Unity 类的（待识别后确定） | 有导出清单，采集确定性最高，可验证引擎专用策略在更多样本上的稳定性 |
| P1 | 3D 类（Zero Gravity Battleground、Jet Rush、Heroes Unite） | 资源体积大、按需加载多，能压测通用录制器的侧车补齐能力 |
| P2 | 2D 休闲/棋盘类（Sweety Ludo、Matching Moments、Field Master） | 结构简单，适合做回归基线 |

## 四、复核命令（下次可直接重跑）

```bash
# 重新抓热门列表（19 个会随月份变化）
#   playwright 打开 https://www.crazygames.com/hot → 滚动 4 次 → 提取 a[href*="/game/"]

# 列出本地已采集的 crazygames 游戏及其引擎
node .claude/skills/check-engine/scripts/check-engine.mjs --scan workspace/game-clone --no-write
```

## 五、局限

- 只统计了首屏 + 4 次滚动后可见的条目（19 个）；页面若还有「加载更多」或分页，实际热门池更大。
- "热门"是页面当月的动态榜单，下月会变；本表只反映 2026-12-03 的快照。
- 未采集条目没有引擎信息（未做在线探测），表里标「待识别」而不是猜。
