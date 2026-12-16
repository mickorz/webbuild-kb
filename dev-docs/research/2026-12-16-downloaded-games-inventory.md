# workspace 已下载游戏清单与来源（2026-12-16）

扫描 `workspace/` 全部目录后的盘点：哪些是**可直接离线跑的游戏**（独立落盘），哪些只是网站归档里夹带的游戏资源。

## 一、独立离线游戏（`workspace/game-clone/`，25 个）

统一入口：`https://game-<slug>.localhost/`（`preview/register.mjs --games` 登记，`serve-game.mjs` 托管）。

### 1) crazygames（18 个，模式 A 门户 iframe 录制）

原始地址均为 `https://www.crazygames.com/game/<slug>`：

| 游戏 | 引擎 | 策略 | 大小 |
|---|---|---|---|
| 911-prey | Unity | unity | 149.4MB |
| city-tycoon-2-0 | Three.js | generic | 1.5MB |
| dig-a-hole-jav | Three.js | generic | 1.3MB |
| eldritch-mob | Canvas | generic | 4.3MB |
| fashion-shop-tycoon | Unity | unity | 71.7MB |
| fidget-spinner-idle-mtd | Godot | godot | 24.7MB |
| field-master | Three.js | generic | 12.1MB |
| jet-rush | Unity | unity | 28.3MB |
| matching-moments | Three.js | generic | 23.3MB |
| police-vs-thief-1-2-players | Unity | unity | 70.2MB |
| red-pen-panic-ibn | Canvas | generic | 0.3MB |
| scrub-shift | Three.js | generic | 1.9MB |
| shred-the-evidence | 未识别 | generic | 1.7MB |
| stuck-in-time | Unity | unity | 49.6MB |
| sweety-ludo | Cocos | generic | 5.9MB |
| waste-to-wow | Three.js | generic | 5.2MB |
| world-z-defense---zombie-defense | Unity | unity | 61.3MB |
| zero-gravity-battleground | Unity | unity | 85.1MB |

### 2) bilibili Toy（1 个，模式 B 静态源码下载）

| 游戏 | 原始地址 | 引擎 | 策略 | 大小 |
|---|---|---|---|---|
| crispy-squishy-3d（脆皮捏捏工坊 3D） | `https://www.bilibili.com/toy/crispy-squishy-3d/index.html` | Three.js | static-download（bilibili-toy 适配器） | 0.9MB |

备注：游戏本体取自备用域 `www.bebox.net`；已本地化 `toy-sdk.js`、剥顶层跳转、本地补丁移除关注/三连解锁。

### 3) 独立站直链单页（2 个，模式 B 静态源码下载）

| 游戏 | 原始地址 | 引擎 | 策略 | 大小 |
|---|---|---|---|---|
| antpixelpuzzle（蚂蚁搬画） | `https://antpixelpuzzle.com/` | Canvas | static-download | 9.8MB |
| xiangnningm（枪火军团 GATEFRONT） | `https://xiangnningm.pages.dev/` | Three.js | static-download | 3.3MB |

### 4) pogglo（3 个，从站点归档抽取，strategy: archive-extract）

| 游戏 | 原始地址 | 引擎 | 大小 |
|---|---|---|---|
| whats-in-the-ice（冰里有什么） | `https://pogglo.net/play/whats-in-the-ice/` | Godot | 21.6MB |
| critters-evolution | `https://pogglo.net/play/critters-evolution/` | Unity WebGL | 15.4MB |
| skybound-arena（云跃竞技场） | `https://pogglo.net/play/skybound-arena/` | PlayCanvas | 17.3MB |

备注：从 `workspace-game/pogglo/archive-pogglo` 抽出；whats-in-the-ice 缺的 Godot audio worklet 已从线上补采；三个均已 ego 验证可渲染。

### 5) 来源未记录（1 个）

| 游戏 | 来源 | 说明 | 大小 |
|---|---|---|---|
| bubble-wrap（捏气泡膜 · Bubble Wrap） | zseven（目录名） | 缺 `_capture.json`，原始 URL 未记录，单文件 Three.js 页 | 0.5MB |

## 二、workspace 其它目录里的游戏资源（非 `game-clone` 独立产物）

| 位置 | 性质 | 说明 |
|---|---|---|
| `workspace/dig-a-hole/game-local/` | 早期离线版游戏（1.4MB，8 文件） | 与 `game-clone/crazygames/dig-a-hole-jav` 同款（旧手工录制，可删或保留） |
| `workspace-game/pogglo/archive-pogglo/files/pogglo.net/play/` | 网站归档夹带的游戏文件（208 个 play/<slug>/ 目录） | 已从中抽出 3 个到 `game-clone/pogglo/`；剩余未抽出，需要时用 `scripts/pogglo/extract-from-archive.mjs` |
| `workspace/game-template/builds/ocean-puzzle/` | 本地模板构建产物 | 不是从外部站下载的游戏，是 game-template 的构建样例 |
| `workspace/tile-tide/archive-tile-tide/` | 网站归档（`tile-tide.potebo.com`） | 单页 Canvas 站点归档，不是独立游戏包 |
| `workspace-game/playmyai/`、`workspace-game/sgames/`、`workspace-game/gamestats/` 等 | 门户/站点归档 | 只有站点页面与接口数据，未把游戏本体按 game-clone 规范独立落盘（详见第三节） |

## 结论

- **可直接离线玩的独立游戏共 25 个**（全部在 `workspace/game-clone/`，按来源分 `crazygames` 18 / `pogglo` 3 / `standalone` 3 / `zseven` 1；其中 bilibili Toy 1 个、独立直链 2 个、来源未记录 1 个）。
- 其它目录里只有：1 个重复的旧版 `dig-a-hole/game-local`、1 份模板构建 `ocean-puzzle`、以及 `pogglo` 网站归档夹带的 208 个游戏资源目录（未整理成独立离线版）。
- 后续若要从 `pogglo` 归档里挑游戏，需要单独抽取 + 本地化并登记到 `workspace/game-clone/`。

## 三、未抓取的游戏地址（需要时可再抓）

### 1) playmyai.com（19 个，站点已归档但游戏本体未抓）

说明：游戏本体 iframe 懒加载（点「开始玩」才注入），托管在 `https://youxi-assets.fanbigou.workers.dev/g/<hash>/index.html`；归档里只有详情页和封面图。

| 序号 | 游戏页地址 |
|---|---|
| 1 | https://playmyai.com/g/pwtpysxm |
| 2 | https://playmyai.com/g/p6aaxjp2 |
| 3 | https://playmyai.com/g/k68w3a6q |
| 4 | https://playmyai.com/g/uvybc4p9 |
| 5 | https://playmyai.com/g/qbayapbi |
| 6 | https://playmyai.com/g/u2j2fi6k |
| 7 | https://playmyai.com/g/iehhsea2 |
| 8 | https://playmyai.com/g/yuisquxs |
| 9 | https://playmyai.com/g/59dndf3w |
| 10 | https://playmyai.com/g/dvabfyw2 |
| 11 | https://playmyai.com/g/u949ztw5 |
| 12 | https://playmyai.com/g/97fi6xfi |
| 13 | https://playmyai.com/g/ai5ejb2r |
| 14 | https://playmyai.com/g/5xua26is |
| 15 | https://playmyai.com/g/6humtnk6 |
| 16 | https://playmyai.com/g/y85tkq4c |
| 17 | https://playmyai.com/g/8gbbjy48 |
| 18 | https://playmyai.com/g/qpk72969 |
| 19 | https://playmyai.com/g/xms97eg4 |

### 2) pogglo.net（剩余 205 个，归档在 workspace-game/pogglo/archive-pogglo，尚未抽出）

抓取方法：运行 `node .claude/skills/game-clone/scripts/pogglo/extract-from-archive.mjs --archive workspace-game/pogglo/archive-pogglo --slug <slug> --out workspace/game-clone/pogglo/<slug>`（抽完用 `serve-game.mjs` 验证 + `preview/register.mjs --games` 登记）

| 序号 | 游戏地址 |
|---|---|
| 1 | https://pogglo.net/play/13-steps-to-escape-qw6i/ |
| 2 | https://pogglo.net/play/2048/ |
| 3 | https://pogglo.net/play/2048-3d/ |
| 4 | https://pogglo.net/play/2d-fenghuo/ |
| 5 | https://pogglo.net/play/aero-frontier/ |
| 6 | https://pogglo.net/play/afterglow-cyber-zen-garden/ |
| 7 | https://pogglo.net/play/airplane-manager/ |
| 8 | https://pogglo.net/play/akin/ |
| 9 | https://pogglo.net/play/arrow-weave/ |
| 10 | https://pogglo.net/play/black-hole-arena/ |
| 11 | https://pogglo.net/play/black-hole-square-ocuo/ |
| 12 | https://pogglo.net/play/block-drop/ |
| 13 | https://pogglo.net/play/blocky-blast-journey/ |
| 14 | https://pogglo.net/play/breakout/ |
| 15 | https://pogglo.net/play/breakout-blitz/ |
| 16 | https://pogglo.net/play/breakout-roguelike/ |
| 17 | https://pogglo.net/play/bridgeworks-workshop/ |
| 18 | https://pogglo.net/play/brushwild/ |
| 19 | https://pogglo.net/play/canfang/ |
| 20 | https://pogglo.net/play/capitalstorm/ |
| 21 | https://pogglo.net/play/captain-callisto-pkrp/ |
| 22 | https://pogglo.net/play/car-machines/ |
| 23 | https://pogglo.net/play/castle-smash/ |
| 24 | https://pogglo.net/play/casual-crusade/ |
| 25 | https://pogglo.net/play/cat-pizza/ |
| 26 | https://pogglo.net/play/cat-storage-shop/ |
| 27 | https://pogglo.net/play/chiikawa-little-adventure/ |
| 28 | https://pogglo.net/play/chinese-chess/ |
| 29 | https://pogglo.net/play/chromaflow/ |
| 30 | https://pogglo.net/play/cinderwatch/ |
| 31 | https://pogglo.net/play/coastline-kart/ |
| 32 | https://pogglo.net/play/codex/ |
| 33 | https://pogglo.net/play/color-columns/ |
| 34 | https://pogglo.net/play/color-orbit/ |
| 35 | https://pogglo.net/play/color-pencil-run/ |
| 36 | https://pogglo.net/play/cookie-clicker/ |
| 37 | https://pogglo.net/play/core-breakers/ |
| 38 | https://pogglo.net/play/count-control-legends/ |
| 39 | https://pogglo.net/play/creature-island/ |
| 40 | https://pogglo.net/play/crowd-rush/ |
| 41 | https://pogglo.net/play/crown-crash/ |
| 42 | https://pogglo.net/play/csgo-mini/ |
| 43 | https://pogglo.net/play/cue-arena/ |
| 44 | https://pogglo.net/play/curve-pong/ |
| 45 | https://pogglo.net/play/cyber-waste-spider-rush/ |
| 46 | https://pogglo.net/play/cylinder-jumper/ |
| 47 | https://pogglo.net/play/dante/ |
| 48 | https://pogglo.net/play/dead-again/ |
| 49 | https://pogglo.net/play/deep-sea-salvage/ |
| 50 | https://pogglo.net/play/dig-and-build/ |
| 51 | https://pogglo.net/play/dino-island/ |
| 52 | https://pogglo.net/play/doushouqi/ |
| 53 | https://pogglo.net/play/drift-loop/ |
| 54 | https://pogglo.net/play/eat-what/ |
| 55 | https://pogglo.net/play/elevator-anomaly/ |
| 56 | https://pogglo.net/play/emoji-minesweeper/ |
| 57 | https://pogglo.net/play/escape-2021/ |
| 58 | https://pogglo.net/play/evolution-run/ |
| 59 | https://pogglo.net/play/find-the-cows/ |
| 60 | https://pogglo.net/play/food-master-kitchen/ |
| 61 | https://pogglo.net/play/forest-trail/ |
| 62 | https://pogglo.net/play/frontline-commander/ |
| 63 | https://pogglo.net/play/gas-station/ |
| 64 | https://pogglo.net/play/global-swipe-puzzle/ |
| 65 | https://pogglo.net/play/gomoku-master/ |
| 66 | https://pogglo.net/play/gta-shenzhen/ |
| 67 | https://pogglo.net/play/handle/ |
| 68 | https://pogglo.net/play/harbor-guard/ |
| 69 | https://pogglo.net/play/hexgl/ |
| 70 | https://pogglo.net/play/hextris/ |
| 71 | https://pogglo.net/play/huejumper2k/ |
| 72 | https://pogglo.net/play/i-want-to-fight-eight/ |
| 73 | https://pogglo.net/play/infernal-throne/ |
| 74 | https://pogglo.net/play/invaders/ |
| 75 | https://pogglo.net/play/jade-layers/ |
| 76 | https://pogglo.net/play/jelly-snake/ |
| 77 | https://pogglo.net/play/js-solitaire/ |
| 78 | https://pogglo.net/play/junluqi/ |
| 79 | https://pogglo.net/play/kips-cosmic-dash-package/ |
| 80 | https://pogglo.net/play/klotski-00pp/ |
| 81 | https://pogglo.net/play/lantern-deep/ |
| 82 | https://pogglo.net/play/lanternfall/ |
| 83 | https://pogglo.net/play/last-outpost/ |
| 84 | https://pogglo.net/play/legacy-games/ |
| 85 | https://pogglo.net/play/level-devil/ |
| 86 | https://pogglo.net/play/life-restart/ |
| 87 | https://pogglo.net/play/little-city/ |
| 88 | https://pogglo.net/play/long-cat/ |
| 89 | https://pogglo.net/play/magma-tower/ |
| 90 | https://pogglo.net/play/maple-run/ |
| 91 | https://pogglo.net/play/marble-run/ |
| 92 | https://pogglo.net/play/memory-collection-house/ |
| 93 | https://pogglo.net/play/merge-bastion/ |
| 94 | https://pogglo.net/play/mfa/ |
| 95 | https://pogglo.net/play/minesweeper/ |
| 96 | https://pogglo.net/play/minesweeper-dungeon/ |
| 97 | https://pogglo.net/play/mining-empire/ |
| 98 | https://pogglo.net/play/mist-locked-mountain-gate/ |
| 99 | https://pogglo.net/play/mysterious-revival-demon-realm-rotation/ |
| 100 | https://pogglo.net/play/neon-blaster-2099/ |
| 101 | https://pogglo.net/play/neon-block-tower/ |
| 102 | https://pogglo.net/play/neon-citadel-last-protocol/ |
| 103 | https://pogglo.net/play/neon-climb-2099/ |
| 104 | https://pogglo.net/play/neon-leap-2099/ |
| 105 | https://pogglo.net/play/neon-merge-2099/ |
| 106 | https://pogglo.net/play/neon-metro-2099/ |
| 107 | https://pogglo.net/play/neon-run-2099/ |
| 108 | https://pogglo.net/play/neon-runner-2099/ |
| 109 | https://pogglo.net/play/neon-shift-2099/ |
| 110 | https://pogglo.net/play/neon-slide-2099/ |
| 111 | https://pogglo.net/play/neon-tunnel/ |
| 112 | https://pogglo.net/play/nookland/ |
| 113 | https://pogglo.net/play/norman-the-necromancer/ |
| 114 | https://pogglo.net/play/oil-paint/ |
| 115 | https://pogglo.net/play/omw-castle-valley/ |
| 116 | https://pogglo.net/play/one-stroke-rescue/ |
| 117 | https://pogglo.net/play/orbit-core/ |
| 118 | https://pogglo.net/play/orbit-forge-pogglo/ |
| 119 | https://pogglo.net/play/os13k/ |
| 120 | https://pogglo.net/play/path-flow/ |
| 121 | https://pogglo.net/play/perfect-landing-plane-pilot/ |
| 122 | https://pogglo.net/play/phantomicus/ |
| 123 | https://pogglo.net/play/piggy-delivery/ |
| 124 | https://pogglo.net/play/piggy-island/ |
| 125 | https://pogglo.net/play/pitter-petal/ |
| 126 | https://pogglo.net/play/pivot-mower/ |
| 127 | https://pogglo.net/play/pixel-clock-bleed-2099/ |
| 128 | https://pogglo.net/play/pixel-defense/ |
| 129 | https://pogglo.net/play/pixel-flip-jump-2099/ |
| 130 | https://pogglo.net/play/pixel-life-clock-2099/ |
| 131 | https://pogglo.net/play/pixel-reverse-forge-2099/ |
| 132 | https://pogglo.net/play/pixel-seed-gun-2099/ |
| 133 | https://pogglo.net/play/pixel-snap-merge-2099/ |
| 134 | https://pogglo.net/play/pixel-strike/ |
| 135 | https://pogglo.net/play/pocket-hotel/ |
| 136 | https://pogglo.net/play/pogglo-jungle-den-guard/ |
| 137 | https://pogglo.net/play/poly-command/ |
| 138 | https://pogglo.net/play/poolrooms/ |
| 139 | https://pogglo.net/play/poolrooms-upside-down/ |
| 140 | https://pogglo.net/play/portals-endless-worlds/ |
| 141 | https://pogglo.net/play/price/ |
| 142 | https://pogglo.net/play/pulse-runner-2099/ |
| 143 | https://pogglo.net/play/punchy-guy/ |
| 144 | https://pogglo.net/play/q1k3/ |
| 145 | https://pogglo.net/play/radius-raid/ |
| 146 | https://pogglo.net/play/rail-in-air/ |
| 147 | https://pogglo.net/play/rail-in-the-air/ |
| 148 | https://pogglo.net/play/red-clay-chase/ |
| 149 | https://pogglo.net/play/rocket-dash/ |
| 150 | https://pogglo.net/play/rocket-flight/ |
| 151 | https://pogglo.net/play/rocket-landing/ |
| 152 | https://pogglo.net/play/roll-together/ |
| 153 | https://pogglo.net/play/rule-shift/ |
| 154 | https://pogglo.net/play/saltline/ |
| 155 | https://pogglo.net/play/samsara-hero/ |
| 156 | https://pogglo.net/play/sandboard/ |
| 157 | https://pogglo.net/play/screw-puzzle/ |
| 158 | https://pogglo.net/play/screw-rescue-squad/ |
| 159 | https://pogglo.net/play/sea-catcher/ |
| 160 | https://pogglo.net/play/sky-hopper/ |
| 161 | https://pogglo.net/play/slice-flip/ |
| 162 | https://pogglo.net/play/slice-master/ |
| 163 | https://pogglo.net/play/sliding-escape/ |
| 164 | https://pogglo.net/play/small-magic/ |
| 165 | https://pogglo.net/play/snack-merge-2099/ |
| 166 | https://pogglo.net/play/snake-planet/ |
| 167 | https://pogglo.net/play/snowfight-online/ |
| 168 | https://pogglo.net/play/space-garden/ |
| 169 | https://pogglo.net/play/space-huggers/ |
| 170 | https://pogglo.net/play/spider-man-trilogy/ |
| 171 | https://pogglo.net/play/spirit-mountain/ |
| 172 | https://pogglo.net/play/star-abyss-codex-castle-of-echoes/ |
| 173 | https://pogglo.net/play/star-bullet-mayhem/ |
| 174 | https://pogglo.net/play/star-defense-beta/ |
| 175 | https://pogglo.net/play/starflight/ |
| 176 | https://pogglo.net/play/steel-frontline/ |
| 177 | https://pogglo.net/play/super-castle-game/ |
| 178 | https://pogglo.net/play/tennis/ |
| 179 | https://pogglo.net/play/tetris-tower/ |
| 180 | https://pogglo.net/play/the-wandering-wraith/ |
| 181 | https://pogglo.net/play/tiantian-drill/ |
| 182 | https://pogglo.net/play/tile-garden/ |
| 183 | https://pogglo.net/play/tiny-yurts-7mzp/ |
| 184 | https://pogglo.net/play/toilet-rush/ |
| 185 | https://pogglo.net/play/tower-balance/ |
| 186 | https://pogglo.net/play/tower-of-time/ |
| 187 | https://pogglo.net/play/trail-drive/ |
| 188 | https://pogglo.net/play/treasure-merge/ |
| 189 | https://pogglo.net/play/uno-com-escada/ |
| 190 | https://pogglo.net/play/v1-0/ |
| 191 | https://pogglo.net/play/vice-86/ |
| 192 | https://pogglo.net/play/vlackjack/ |
| 193 | https://pogglo.net/play/void-collapse/ |
| 194 | https://pogglo.net/play/void-survivor/ |
| 195 | https://pogglo.net/play/voidlight-depths/ |
| 196 | https://pogglo.net/play/vue-minesweeper/ |
| 197 | https://pogglo.net/play/watermelon-drop/ |
| 198 | https://pogglo.net/play/witchcat/ |
| 199 | https://pogglo.net/play/wuziqi/ |
| 200 | https://pogglo.net/play/xingluo/ |
| 201 | https://pogglo.net/play/yugiri-onsen/ |
| 202 | https://pogglo.net/play/yuran-rising/ |
| 203 | https://pogglo.net/play/zero-g-merge/ |
| 204 | https://pogglo.net/play/zhongshi-diecheng/ |
| 205 | https://pogglo.net/play/zhuzhiliao/ |

### 3) sgames.org（站点已归档，游戏本体和游戏详情页均未抓）

- 归档位置：`workspace-game/sgames/archive-sgames/`（11491 条条目，origin `https://sgames.org`）
- 已抓内容：878 个 HTML 页（首页 + 分类页 + 504 个 tag 页 + 193 个筛选面板）、大量游戏缩略图/封面（`/media/thumbnail/game_*`）、构建 JS/CSS；**没有任何游戏详情页，也没有任何游戏本体资源**
- 游戏页 URL 形式：`https://sgames.org/<slug>/` 或 `https://sgames.org/<数字id>/`（例：`/dig-out-of-prison/`、`/147134/`、`/level-devil-2/`、`/among-us-online/`），需要从归档 HTML 的 `href` 里枚举；已归档的 tag/分类页里共出现约 **14694** 个不同游戏链接，均未抓
- **完整待抓清单已存为纯文本**：`workspace-game/sgames/uncaptured-games.txt`（14694 条 `https://sgames.org/<slug>/` 地址，从归档 HTML 的站内链接提取）
- 枚举示例（解析归档 HTML 里的站内链接）：
  ```bash
  # 从 workspace-game/sgames/archive-sgames/files/sgames.org 下所有 HTML 提取站内游戏 slug
  ```
- 待抓游戏地址示例（完整列表从归档 HTML 提取）：
  - https://sgames.org/dig-out-of-prison/
  - https://sgames.org/level-devil-2/
  - https://sgames.org/among-us-online/
  - https://sgames.org/backrooms/
  - https://sgames.org/147134/
  - https://sgames.org/141306/
  - https://sgames.org/195471/
  - https://sgames.org/im-a-monkey/
  - https://sgames.org/minefun-io/
  - https://sgames.org/eaglercraft/
