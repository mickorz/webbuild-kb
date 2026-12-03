# CrazyGames 热门游戏 · 采集覆盖清单

- 采集时间：2026-12-03
- 来源页：https://www.crazygames.com/hot （页面标题：Hot Games This Month on CrazyGames）
- 获取方式：playwright 渲染 + 4 次滚动加载（首屏懒加载项），按 `a[href*="/game/"]` 提取 slug 与标题
- 对照基准：`workspace/game-clone/crazygames/` 下已落盘的采集目录
- 覆盖情况：**19 个热门游戏，已采集 5 个（26.3%），未采集 14 个**（P0 已执行，P1 部分受阻，见第四节）

## 一、覆盖总览

| # | 游戏 | slug | 状态 | 引擎 | 落盘规模 |
|---|------|------|------|------|----------|
| 1 | Dig A Hole | `dig-a-hole-jav` | ✅ 已采集 | Three.js | 7 文件 / 1.4 MB |
| 2 | Fidget Spinner Idle | `fidget-spinner-idle-mtd` | ✅ 已采集 | Godot | 7 文件 / 24.7 MB |
| 3 | Shred the Evidence | `shred-the-evidence` | ⬜ 未采集 | 未知（探测超时） | — |
| 4 | Eldritch Mob | `eldritch-mob` | ⬜ 未采集 | Canvas/WebGL | — |
| 5 | Waste to Wow! | `waste-to-wow` | ⬜ 未采集 | Canvas/WebGL | — |
| 6 | Stuck in Time | `stuck-in-time` | ✅ 已采集 | **Unity WebGL** | 9 文件 / 49.6 MB |
| 7 | Matching Moments | `matching-moments` | ⬜ 未采集 | 未知（WASM 引擎） | — |
| 8 | World Z Defense - Zombie Defense | `world-z-defense---zombie-defense` | ⬜ 未采集 | 未知 | — |
| 9 | City Tycoon 2.0 | `city-tycoon-2-0` | ⬜ 未采集 | Three.js | — |
| 10 | Scrub Shift | `scrub-shift` | ⬜ 未采集 | Three.js | — |
| 11 | Zero Gravity Battleground | `zero-gravity-battleground` | ✅ 已采集 | **Unity WebGL** | 10 文件 / 85.1 MB |
| 12 | Sweety Ludo | `sweety-ludo` | ⬜ 未采集 | Canvas/WebGL | — |
| 13 | Field Master | `field-master` | ⬜ 未采集 | Three.js | — |
| 14 | Red Pen Panic | `red-pen-panic-ibn` | ⬜ 未采集 | Canvas/WebGL | — |
| 15 | Jet Rush | `jet-rush` | ⬜ **采集受阻** | Unity WebGL（双层 iframe） | — |
| 16 | Heroes Unite | `heroes-unite` | ⬜ **采集受阻** | 待识别 | — |
| 17 | Police vs Thief: 1&2 Players | `police-vs-thief-1-2-players` | ⬜ 未采集 | 未知 | — |
| 18 | Fashion Shop Tycoon | `fashion-shop-tycoon` | ✅ 已采集 | **Unity WebGL** | 12 文件 / 71.7 MB |
| 19 | 911: Prey | `911-prey` | ⬜ 未采集 | 未知 | — |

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

## 六、P0 / P1 执行结果（2026-12-03）

引擎识别（`dev-examples/crazygames-hot/audit-engines.mjs`，4 页并行）覆盖了全部 17 个未采集游戏：

| 引擎 | 数量 | 游戏 |
|------|------|------|
| Unity WebGL | 3 | stuck-in-time、zero-gravity-battleground、fashion-shop-tycoon |
| Three.js | 3 | city-tycoon-2-0、scrub-shift、field-master |
| Canvas/WebGL | 4 | eldritch-mob、waste-to-wow、sweety-ludo、red-pen-panic-ibn |
| WAsm 未知 | 1 | matching-moments |
| 未知 | 6 | shred-the-evidence、world-z-defense、jet-rush、heroes-unite、police-vs-thief、911-prey |

### P0（Unity 类）：3 个全部采集完成

| slug | 文件 | 大小 | 离线验证 |
|------|------|------|----------|
| `stuck-in-time` | 9 | 49.6 MB | ✅ 浏览器实测可玩（HUD/战斗/受击全部正常），0 404 |
| `zero-gravity-battleground` | 10 | 85.1 MB | ⚠️ 已落盘，静态服务 200；未做完整游玩验证 |
| `fashion-shop-tycoon` | 12 | 71.7 MB | ⚠️ 已落盘，静态服务 200；未做完整游玩验证 |

Unity 离线可玩需要三件事同时成立，这次都是实测确认的：
1. **多域抓取**：html 在 `*.game-files.crazygames.com`，构建产物在 `files.crazygames.com`；
2. **配置注入**：游戏 iframe 只是空壳，真实地址由门户 postMessage 注入 `window.config`，所以启动壳必须回放 `unity2020config` + `loadGame` 消息；
3. **不发 Content-Encoding**：归档里的字节是浏览器已解压的内容（`*.wasm.br` 里其实是裸 wasm），再按扩展名发 `Content-Encoding: br` 会 `ERR_CONTENT_DECODING_FAILED`；MIME 也要按内层扩展名给 `application/wasm`。

### P1（3D 类）：受阻，原因已定位

| slug | 情况 | 根因 |
|------|------|------|
| `jet-rush` | 只采到平台 SDK | 游戏是**两层 iframe**：`games.crazygames.com/en_US/<slug>/` 包装页里再套 `*.game-files.crazygames.com/unity/unity2020/<slug>.html`；且内层 frame 出现晚于当前探测窗口，选择时先命中了广告 iframe（`gameframe/up-aps/aps-script-*.html`） |
| `heroes-unite` | 未采集 | 同类问题（frame 出现晚/嵌套），采集超时 |

已做的改进：frame 选择改为**打分制**（含 slug +10、引擎路径 +5、叶子 +2；广告特征 −20），并且「只有高分 frame 才算找到」；同时把 `games.crazygames.com` 加入 CDN 域列表。但仍未在探测窗口内命中 jet-rush 的 Unity 壳帧——下一步需要**延长探测窗口或改为"等到出现非广告 frame 再开始"**，不是加更多正则能解决的。

### 附带修掉的登记缺陷

`register.mjs --games` 原来只统计顶层文件，Unity 的字节全在 `Build/` 子目录 → 全部误报 0.1 MB；且会把只有 `_local.html`、没有 `index.html` 的空采集也登记成卡片（`jet-rush` 就出现过）。现在体积递归统计，且要求 `index.html` 存在。

## 七、最终测试矩阵（2026-12-03，修复后）

判据：0 个 404 + 有画面（canvas 或 DOM 文本）+ 无「越界外网」（白名单见经验文档）。

| 结果 | 数量 | 游戏 |
|------|------|------|
| ✅ 通过 | 11 | city-tycoon-2-0、dig-a-hole-jav、eldritch-mob、fashion-shop-tycoon、field-master、fidget-spinner-idle-mtd、red-pen-panic-ibn、scrub-shift、shred-the-evidence、stuck-in-time、waste-to-wow |
| ⚠️ 有明确残留 | 3 | matching-moments（缺 1 个低画质图集 json）、sweety-ludo（Cocos 按需 bundle 74 个 404）、911-prey（149MB 采集后 renderer OOM） |
| ⛔ renderer OOM（环境限制） | 4 | police-vs-thief（71MB）、jet-rush（29MB）、world-z-defense（62MB）、zero-gravity-battleground（86MB） |
| ❌ 不可采集 | 1 | heroes-unite（门户不下发任何游戏资源） |

采集完整性：**18/19 有 `index.html` 并已登记进预览页**（heroes-unite 除外）。

复跑命令：

```bash
node dev-examples/crazygames-hot/verify-all.mjs --concurrency 2 --wait 15000
node dev-examples/crazygames-hot/verify-all.mjs --failed-only      # 只重验失败项
node dev-examples/crazygames-hot/diagnose.mjs --slug <slug> --headful --wait 25000   # 单游戏深查
```
