---
name: game-clone
version: 1.6.0
display_name: 离线小游戏下载
display_name_en: Offline H5 Game Clone
description: >
  Download an H5 game from a portal site (crazygames and similar) into a
  self-contained folder that plays offline behind a local http server: find the
  real CDN host serving the portal iframe, record every game asset through a
  real browser, normalize paths, and emit a launcher shell plus a zero-dependency
  static server. Use when the user gives a game page URL and wants a local copy,
  or when an existing offline copy shows a blank iframe, 404s, or will not start
  from file://.
description_zh: >-
  从游戏门户站（crazygames 等）把 H5 游戏完整下载到本地离线运行：定位门户 iframe 背后的真实 CDN 域，
  用真实浏览器录制全部游戏资源并归一化路径，产出启动壳与本地静态服务。适用场景：用户给出游戏页面
  URL 要求离线可玩；或已有离线副本出现 iframe 白屏、资源 404、file:// 打不开需要排查。
description_en: >-
  Download an H5 game from a portal into a self-contained offline folder with a
  launcher shell and a local static server. Use when given a game page URL to
  clone, or when an offline copy renders blank, returns 404s, or fails to start.
---

# 离线小游戏下载（H5 本地版）

从游戏门户站（crazygames 等）把 H5 游戏下载到本地离线运行。

与网站复刻（`uiforge-site-clone`）的本质区别：门户站把**真实游戏托管在独立 CDN 域**（如 `*.game-files.crazygames.com`），门户页面只是一个壳。抓门户页没用——**要把 iframe 里的游戏资源完整落盘**。

本 skill 自带全部脚本，不依赖仓库其他位置。脚本按**平台分层**组织：

```
scripts/
├── README.md                     # 游戏来源分类表 + 选型规则（先看这个）
├── common/                      # 与来源无关的公共层
│   ├── capture-core.mjs         # 模式 A（录制门户 iframe）：探测 → 判定引擎 → 分派 → 本地化 SDK → 写清单
│   ├── standalone.mjs           # 模式 B（静态源码下载）：入口 HTML → 解析引用 → 递归落盘 → 本地化外部引用 → 改写 → 剥顶层跳转
│   ├── detect.mjs               # 引擎识别（运行时探测 + 抓完复核两套判据）
│   ├── serve-game.mjs           # 零依赖静态服务（正确 content-type + 404 打印）
│   └── engines/                 # 录制模式的引擎专用采集策略
│       ├── godot.mjs            # Godot：读 GODOT_CONFIG 精确取件，不等懒加载
│       ├── unity.mjs            # Unity：读运行时 config + 生成注入式启动壳
│       └── generic.mjs          # 兜底：监听响应 + 点开始 + 模拟操作 + 侧车补齐
├── crazygames/                  # 来源：门户 iframe 游戏（模式 A）
│   ├── README.md                #   处理方法与坑
│   └── capture-game.mjs         #   只填平台参数，调用 common/capture-core.mjs
├── bilibili-toy/                # 来源：bilibili Toy（模式 B + 登录墙）
│   ├── README.md                #   必做处理链与坑（b 站类型游戏照这个做）
│   ├── capture-game.mjs         #   入口编排：登录检查 → 候选域 → captureStatic()
│   ├── login-check.mjs          #   ego 登录态检测 / 开登录空间 handOff / 清理旧空间
│   └── origin-resolve.mjs       #   游戏本体候选域探测（bebox → bilibilitoy）
└── standalone/                  # 来源：直链单页游戏（模式 B）
    ├── README.md
    └── capture-game.mjs         #   直接传 --url，调用 common/standalone.mjs
```

> **不同游戏来源 = 独立子目录（脚本 + 处理方法 README + 该来源特有 helper）**：分类表见 `scripts/README.md`，每个子目录自己的 `README.md` 写明识别特征、必做处理链、坑。

其它来源目录：`pogglo/`（从 pogglo 站点归档抽取 `play/<slug>/` 成独立离线游戏，见该目录 `README.md`）。
  `naphop/`（从 naphop 站点归档抽取 `play/<slug>` 成独立离线游戏，整包拷 game-assets + 录制 API，见该目录 `README.md`）。
  `gamepix/`（从 `play.gamepix.com/<slug>/embed` 采集，API 解析 gid/version → 静态下载 Unity 构建 + Addressables 补采，见该目录 `README.md`）。
  `x282665/`（`x282665.com/games/<slug>/` 自托管静态单页，静态下载 + 剥入口 HTML 的 `#frame-guard` 防嵌脚本，见该目录 `README.md`）。
  `itch/`（itch.io 直链 H5：`html-classic.itch.zone/html/<id>/index.html`，顶层页录制 + 剥 `static.itch.io/htmlgame.js` 反热链脚本，见该目录 `README.md`）。

| 层 | 放什么 | 判断标准 |
|----|--------|----------|
| `common/` | 录制引擎/静态下载器、静态服务、参数解析、路径归一化算法 | 换平台无需改动 |
| `<平台>/` | CDN 域关键字、候选域/登录检查/路径前缀/开始文案/平台 SDK 地址 | 换平台必须改 |

依赖：`playwright`（含 chromium）。脚本会自动在当前目录及上级目录中查找它，找不到时会提示安装命令：
`npm i -D playwright && npx playwright install chromium`。

## 触发条件

- 用户给一个游戏页面 URL（通常是 `crazygames.com/game/<slug>`），要求下载到本地可运行
- 目标是「游戏本体」，不是门户页面
- 已有离线副本出现 iframe 白屏、资源 404、`file://` 打不开

## 执行流程

### 0. 先判定策略：模式 A 录制 vs 模式 B 静态源码下载

| 情况 | 策略 | 入口 |
|---|---|---|
| 门户页 + 游戏在独立 CDN 域 iframe，资源按需懒加载（crazygames 的 Godot/Unity/Three 游戏） | **A 网络录制** | `scripts/crazygames/capture-game.mjs`（`capture-core.mjs` + engines） |
| 直链单页游戏页（静态构建 SPA，如 `xxx.pages.dev`） | **B 静态源码下载** | `scripts/standalone/capture-game.mjs`（`common/standalone.mjs`） |
| itch.io 直链 H5（`html-classic.itch.zone/html/<id>/index.html`） | **A 直链顶层页录制** | `scripts/itch/capture-game.mjs` |
| bilibili Toy（`www.bilibili.com/toy/<slug>/index.html`） | **B 静态源码下载**（门户页是登录壳/iframe 壳，**只下游戏本体源码，不抓门户网页**） | `scripts/bilibili-toy/capture-game.mjs` |
| pogglo 门户（`pogglo.net/play/<slug>/`，游戏自托管） | **从站点归档抽取**（`archive-pogglo/files/pogglo.net/play/<slug>/`） | `scripts/pogglo/extract-from-archive.mjs`（见 `scripts/pogglo/README.md`） |
| naphop 门户（`naphop.online/play/<slug>`，Next.js SPA 自带 JS bundle 渲染 canvas/WebGL，资源在 `assets.naphop.online/game-assets/`） | **从站点归档抽取**（先补全 game-assets，再抽 `play/<slug>`） | `scripts/naphop/extract-from-archive.mjs`（见 `scripts/naphop/README.md`） |
| GamePix 门户（`play.gamepix.com/<slug>/embed`） | **B 静态源码下载**（本体地址靠 API 解析，Unity Addressables 需补采 bundle） | `scripts/gamepix/capture-game.mjs`（见 `scripts/gamepix/README.md`） |

模式 B 做的事：拉入口 HTML → 解析标签/ CSS `url()` / JS 里的资源路径 → 递归下载同域静态资源 → 把外链 SDK 下载到 `vendor/<host>/…` 并改写引用（解决「抓完还引用原站」）→ 写 `_local.html / _manifest.json / _capture.json`（`strategy: "static-download"`）。纯 Node fetch，不需要浏览器。

**bilibili Toy 类型必做处理（缺一不可，详见 `scripts/bilibili-toy/README.md`）**：

1. **先判登录**：用 ego 浏览器检查 b 站登录态；未登录 → 开 ego 空间 handOff，**提示用户去 ego 浏览器完成登录**，退出码 3（登录完重跑同命令）
2. **候选域探测**：`www.bebox.net/toy/<slug>/index.html` 优先，`www.bilibilitoy.com` 备用（主域连接可能被重置）
3. **只下本体源码**（不下门户页），外部 SDK（`s1.hdslb.com/.../toy-sdk.js`）本地化到 `vendor/<host>/...` 并改写引用
4. **剥顶层防嵌跳转**：入口 HTML 带 `window.self===window.top → location.replace("https://www.bilibili.com/...")`，必须剥掉，否则直接开 `index.html` 会跳回 b 站（`_capture.json.strippedRedirects`）
5. 验证直接开 `/index.html` 不跳转、走 http、无 404、画面可交互

```bash
# bilibili Toy（首次未登录会提示去 ego 浏览器登录，登完重跑本命令）
node scripts/bilibili-toy/capture-game.mjs \
  --url https://www.bilibili.com/toy/<slug>/index.html \
  --out ../../workspace/game-clone/standalone/<slug>

# 通用直链单页游戏（pages.dev 类，无需登录）
node scripts/standalone/capture-game.mjs --url https://game.example/ \
  --out ../../workspace/game-clone/standalone/<slug>
```

### 1. 找到游戏真实托管地址

```bash
curl -s "<游戏页URL>" -o page.html
grep -oE '"https:[^"]*game-files[^"]*"' page.html | sort -u
# crazygames 的模式：https://<slug>.game-files.crazygames.com/<slug>/<版本>/index.html
```

注意：`game-files` 域对裸 curl 返回 403（Cloudflare），只能得到线索，**实际下载必须走真实浏览器**（脚本已用 playwright 处理）。

### 2. 录制

```bash
# 目录约定（放在仓库里时）：workspace/game-clone/<平台>/<游戏slug>/
node scripts/crazygames/capture-game.mjs --url "<游戏页URL>" \
  --out ../../workspace/game-clone/crazygames/<游戏slug>
# 可选: --slug <名字>（启动壳标题）  --wait 15000  --headless
```

脚本做的事：

- 监听整页响应（iframe 内的响应也会冒泡到 `page.on('response')`，无需单独监听 frame）
- 只保留落在平台 CDN 域下的资源（crazygames: `game-files.crazygames.com`），路径归一化：去掉 `/<游戏目录>/<版本号>/` 前缀（由平台适配器决定是否剥；poki 这类无版本段的站点传 `stripVersion: false`）
- 门户页加载后等待 → 在游戏 iframe 内点「开始」→ 模拟点击/按键触发懒加载
- 产出 `index.html`（游戏本体）、`_local.html`（启动壳，iframe 指向本地 index）、`_manifest.json`（资源清单）

### 3. 本地运行验证

```bash
node scripts/common/serve-game.mjs --dir ./game-local --port 8911
```

必须走 `http://`（ES module + fetch 在 `file://` 下被浏览器禁掉；脚本会拒绝帮你用 file:// 打开）。

验证清单：

1. 打开启动壳 `/`（等价 `_local.html`），iframe 加载游戏页
2. **无 404** —— 服务端会把每个 404 路径打印出来，缺什么一目了然
3. 等待 25s+（SDK 加载超时 8s 是正常分支，游戏会在 SDK 失败后继续初始化）
4. 截图确认画面出现（应有场景 + 操作提示）
5. 交互可用（点击/按键有反应）

### 3.5 引擎判定与分派（决定采集策略）

采集分两步走，**先判定引擎再采集**，比「盲抓 + 兜底」快且完整：

```mermaid
flowchart TD
    A[打开门户页] --> B[等游戏 iframe 出现]
    B --> C[运行时探测引擎]
    C --> D{结论明确?}
    D -->|否 继续等 弱信号 canvas unknown| C
    D -->|是| E{有专用策略?}
    E -->|godot| F[读 GODOT_CONFIG 精确取件]
    E -->|其他或无| G[通用录制 响应监听 点击 侧车]
    F --> H[本地化平台 SDK]
    G --> H
    H --> I[写 manifest 与 capture.json]
```

探测判据：权威文档在 **`.claude/skills/check-engine/references/signatures.md`**（同类实现见 `scripts/common/detect.mjs`）。**新增识别经验请加到 check-engine 那个文件**，再同步这里：

| 引擎 | 判据 |
|------|------|
| Godot | html 含 `GODOT_CONFIG` / 出现 `*.pck` |
| Unity WebGL | html 含 `createUnityInstance` / 出现 `*.unityweb`、`Build/` |
| Construct 3 | `c3runtime.js` / `offline.json` |
| GameMaker | `html5game/` / `*.html5` |
| Cocos / PlayCanvas / Phaser / PixiJS / Three.js | 库文件名或特征 API |
| 兜底 | 有 wasm → `wasm-unknown`；只有 canvas → `canvas` |

**弱结论会继续等**：门户站 iframe 懒加载，引擎标识也是引擎脚本注入后才出现。实测同一站点 6s 判 `未知`、9s 判 `canvas`、12s 才判对 `godot`，所以探测是轮询（最多约 12s）而不是一次性。

采集完再跑一次**基于磁盘文件的复核**，两次结果都写进 `_capture.json`：

```json
{
  "source": "https://www.crazygames.com/game/<slug>",
  "platform": "crazygames",
  "engine":      { "id": "godot", "name": "Godot", "evidence": ["file:*.pck"] },
  "engineProbe": { "id": "godot", "evidence": ["html:GODOT_CONFIG"] },
  "strategy": "godot",
  "files": 7, "bytes": 25949833, "durationMs": 162611
}
```

可强制指定引擎跳过探测：`--engine godot|unity|generic`。

**Godot 专用策略为什么快**：`index.html` 里的 `GODOT_CONFIG.fileSizes` 就是完整文件清单（`index.pck`/`index.wasm` 等），直接照单取；通用录制器只能靠「等 + 点开始」碰运气，且 Godot 的音频 worklet 在音频初始化前根本不会请求。

**大文件下载顺序**：优先 `context.request.get`（带 referer/UA，Cloudflare 才放行），失败再回落到「游戏 iframe 内 fetch」——后者要把字节 base64 回传，23MB 的 wasm 会慢很多。总耗时主要由 CDN 速率决定（同一文件实测 7s~37s 波动）。

### 3.6 Unity WebGL 的特例（实测）

Unity 站点的结构与 Godot 完全不同，光靠「监听响应」采不全：

| 现象 | 实际机制 | 处置 |
|------|----------|------|
| html 里找不到任何 `Build/` 引用 | 游戏 iframe 只是**空壳**，真实地址由门户 postMessage 注入 `window.config.unityConfig` | 从运行时读 `window.config`，再用它生成带配置注入的启动壳 |
| 构建产物 404 | html 在 `*.game-files.crazygames.com`，产物在 **`files.crazygames.com`** | 平台适配器声明多域 `cdnHosts` |
| 离线 `ERR_CONTENT_DECODING_FAILED` | 归档里的字节是浏览器**已解压**的（`*.wasm.br` 里是裸 wasm ` asm`） | 服务端**不要**按 `.br` 发 Content-Encoding；MIME 按去掉 `.br/.gz` 后的扩展名给（`.wasm` → `application/wasm`） |
| 单个位址命中广告 iframe | 门户页里混着 `gameframe/up-aps/*`、prebid、privacy 等 iframe，同样落在这些域上 | frame 选择用打分：含 slug +10、引擎路径 +5、叶子 +2、广告特征 −20；只有高分 frame 才算找到 |

Unity 启动壳（`engines/unity.mjs` 生成）核心逻辑：

```html
<iframe id="f" src="./index.html"></iframe>
<script>
  // 空壳要父页注入配置；配置里的远端 URL 已递归改成本地 ./Build/...
  addEventListener('message', e => {
    if (e.data.type === 'unity2020ready') { f.contentWindow.postMessage(CFG, '*'); setTimeout(() => f.contentWindow.postMessage({ type: 'loadGame' }, '*'), 300) }
  })
</script>
```

### 4. 常见坑

- **`_local.html` 别忘生成**：录制中途崩了（如 frame 定位失败）不会写启动壳，补一次即可
- **SDK 是可选的**：crazygames SDK 拉不到时游戏走超时分支继续跑，不必阻塞
- **content-type 必须对**：`.mjs` → `text/javascript`（否则被当文件下载）、`.wasm` → `application/wasm`（否则 WebAssembly 实例化失败）。`scripts/common/serve-game.mjs` 已内置映射
- **file:// 打不开**：不要尝试直接用浏览器打开本地 html
- **换平台**：先判断模式——门户 iframe 录制 → 新建 `scripts/<平台>/capture-game.mjs` 照抄 crazygames 改平台参数（`cdnHost` / `stripVersion` / `startTexts` / `extraAssets`）；直链静态页 → 照抄 `scripts/standalone/capture-game.mjs` 或 `scripts/bilibili-toy/capture-game.mjs`，调 `common/standalone.mjs` 的 `captureStatic()`
- **登录墙先检测**：带登录要求的平台（bilibili Toy）在适配器里先判断登录态；未登录就开 ego 空间 handOff 给用户并提示「去 ego 浏览器完成登录」，退出码 3，用户登录后重跑（登录态在 ego profile，不要用 Playwright 登录）
- **游戏本体域可能有备用域**：主域不可达（连接被重置）时按平台候选域依次探测（bilibili Toy: `www.bebox.net` → `www.bilibilitoy.com`）
- **静态下载的 SPA 兜底坑**：服务器常把缺失路径也返回 200 + 入口 HTML；下载器会按 content-type+扩展名过滤（`text/html` 不当 js/css/图片存），否则会把入口页当资源存成垃圾文件
- **静态页顶层重定向**：有些游戏（bilibili Toy）在入口 HTML 里放 `if(window.self===window.top){window.location.replace("https://原站/...")}`，直接开 index.html 会跳回原站；`standalone.mjs` 下载时会自动剥掉这类框 bust 重定向（记 `_capture.json.strippedRedirects`），剥掉后 `_local.html` 和直接开 `index.html` 都可用（依然要进 http 服务，`file://` 下 ES module 会被浏览器拦）
- **引擎误判**：bilibili Toy 入口 HTML 内置了「各引擎全局变量探针」（同时提到 unity/godot/pixi/three），静态检测时优先只看非 `vendor/`、非 `index.html` 的游戏脚本正文；`standalone.mjs` 已处理
- **资源路径扫描别贪**：压缩 JS 里的 `a.b.js` 这种标识符会被误当文件路径；只认带 `/` 目录的路径 / `./` 开头 / 根路径，并给扩展名加边界
- **大二进制（wasm）可能读不到**：`response.body()` 对 Godot 的 `index.wasm`（20+ MB）常抛错；引擎会回退到「用游戏 iframe 内的 fetch 再取一次」。注意回退**必须在 iframe 内执行**——在门户页顶层 fetch 是跨域，会被 CORS 拦
- **引擎侧车文件按需加载**：Godot 的 `index.audio.worklet.js` / `index.audio.position.worklet.js` 要等音频初始化才请求，采不到就会在离线运行时 404。引擎会从已落盘的 html/js 里发现这类名字、并按引擎文件基名（`index.wasm` → `index.*`）补采
- **只收 2xx**：4xx/5xx 的响应体存下来就是一张错误页，会让离线副本"有文件但是坏的"
- **别探不存在的文件**：Godot 的 `index.worker.js` 只有配置 `threads:true` 才存在；不判断配置就探它，线上 404 后回退会挂住一分钟
- **页内 fetch 要有超时**：回退路径的 `frame.evaluate` 可能长时间不返回，必须加超时（默认 20s）
- **嵌套 iframe**：部分游戏的 frame 是「包装页套引擎壳」两层，且内层出现晚；必须按打分选叶子 frame，并留足探测窗口
- **别把已解码字节再压缩标记**：Playwright 拿到的 body 是解压后的，Content-Encoding 只能按魔数（gzip/zstd）判断，不能按扩展名
- **会话/云存档**：依赖门户账号的云存档离线不可用，进度存本地

## 新增一个平台

两种模式选一种，`common/` 不动：

**模式 A（门户 iframe 录制）**——`scripts/<平台>/capture-game.mjs` 调 `captureGame()`：

```js
// scripts/<平台>/capture-game.mjs
import { parseArgs, captureGame } from '../common/capture-core.mjs'
const { val, has } = parseArgs(process.argv.slice(2))
await captureGame({
  url: val('--url'),
  out: val('--out') || './game-local',
  headless: has('--headless'),
  // ↓ 平台差异
  cdnHost: 'game-files.crazygames.com',  // 游戏资源所在域的关键字
  stripVersion: true,                    // 路径是否形如 /<游戏目录>/<版本>/...
  startTexts: ['PLAY', 'Play', 'Start'], // 开始按钮文案候选
  extraAssets: []                        // 平台 SDK 等额外必采 URL
})
```

**模式 B（静态源码下载）**——`scripts/<平台>/capture-game.mjs` 调 `captureStatic()`（bilibili-toy 就是这么写的）：

```js
// scripts/<平台>/capture-game.mjs
import { captureStatic } from '../common/standalone.mjs'
await captureStatic({
  entryUrl,            // 实际可访问的游戏入口 index.html
  out,                 // 输出目录
  platform: '<平台>',
  source: portalUrl,   // 门户页地址（写进 _capture.json.source；不下门户网页）
  extraAssets: [],     // 需要一起下载并本地化的外部 SDK（精确 URL 或前缀）
  extraHosts: [],      // 需要一起下载并本地化的外部域
})
```

平台差异的判定方法：抓一次门户页，看游戏本体落在哪个域、是不是 iframe；再看本体是否为静态 HTML（Vite 构建 / 直链单页）——是就选模式 B。

## 5. 接入预览页

录完必须登记，否则预览页看不到这个游戏：

```bash
node preview/register.mjs --games          # 扫 workspace/game-clone/<平台>/<游戏>/ 自动登记
node preview/register.mjs --games --start  # 同时把 portless 路由拉起来
```

登记后：`https://game-<游戏slug>.localhost/` 可直接访问；预览页卡片点开即可（未启动会自动拉起）。
`serve-game.mjs` 认 `PORT` 环境变量，因此能被 portless 直接托管：

```bash
portless game-<游戏slug> node <skill>/scripts/common/serve-game.mjs --dir . --no-open
```

## 产物

目录约定（平台分层，便于批量管理与预览页登记）：

```
workspace/game-clone/
└── <平台>/                       # 例如 crazygames / poki / itch
    └── <游戏slug>/               # 例如 dig-a-hole-jav
        ├── index.html            # 游戏本体（录制所得）
        ├── _local.html           # 启动壳（iframe → ./index.html）
        ├── _manifest.json        # 资源清单，用于核对缺漏
        └── ...                   # 游戏原始相对目录结构
```

产物属于抓取数据，**不要提交进仓库**（`.gitignore` 已含 `workspace/game-clone/*/*/`）。
