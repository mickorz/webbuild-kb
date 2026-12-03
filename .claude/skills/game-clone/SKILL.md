---
name: game-clone
version: 1.4.0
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
├── common/                      # 与平台无关的公共逻辑
│   ├── capture-core.mjs         # 录制引擎（参数化：CDN 域 / 是否剥版本段 / 开始按钮文案 / 附加资源）
│   └── serve-game.mjs           # 零依赖静态服务（正确 content-type + 404 打印）
└── crazygames/                  # 平台差异，一个平台一个目录
    └── capture-game.mjs         # 只填平台参数，调用 common 的引擎
```

| 层 | 放什么 | 判断标准 |
|----|--------|----------|
| `common/` | 录制引擎、静态服务、参数解析、路径归一化算法 | 换平台无需改动 |
| `<平台>/` | CDN 域关键字、路径前缀规则、开始按钮文案、平台 SDK 地址、平台特有前置步骤 | 换平台必须改 |

依赖：`playwright`（含 chromium）。脚本会自动在当前目录及上级目录中查找它，找不到时会提示安装命令：
`npm i -D playwright && npx playwright install chromium`。

## 触发条件

- 用户给一个游戏页面 URL（通常是 `crazygames.com/game/<slug>`），要求下载到本地可运行
- 目标是「游戏本体」，不是门户页面
- 已有离线副本出现 iframe 白屏、资源 404、`file://` 打不开

## 执行流程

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

### 4. 常见坑

- **`_local.html` 别忘生成**：录制中途崩了（如 frame 定位失败）不会写启动壳，补一次即可
- **SDK 是可选的**：crazygames SDK 拉不到时游戏走超时分支继续跑，不必阻塞
- **content-type 必须对**：`.mjs` → `text/javascript`（否则被当文件下载）、`.wasm` → `application/wasm`（否则 WebAssembly 实例化失败）。`scripts/common/serve-game.mjs` 已内置映射
- **file:// 打不开**：不要尝试直接用浏览器打开本地 html
- **换平台**：新建 `scripts/<平台>/capture-game.mjs`，照抄 crazygames 那个文件改平台参数（`cdnHost` / `stripVersion` / `startTexts` / `extraAssets`），不要动 `common/` 里的引擎
- **大二进制（wasm）可能读不到**：`response.body()` 对 Godot 的 `index.wasm`（20+ MB）常抛错；引擎会回退到「用游戏 iframe 内的 fetch 再取一次」。注意回退**必须在 iframe 内执行**——在门户页顶层 fetch 是跨域，会被 CORS 拦
- **引擎侧车文件按需加载**：Godot 的 `index.audio.worklet.js` / `index.audio.position.worklet.js` 要等音频初始化才请求，采不到就会在离线运行时 404。引擎会从已落盘的 html/js 里发现这类名字、并按引擎文件基名（`index.wasm` → `index.*`）补采
- **只收 2xx**：4xx/5xx 的响应体存下来就是一张错误页，会让离线副本"有文件但是坏的"
- **会话/云存档**：依赖门户账号的云存档离线不可用，进度存本地

## 新增一个平台

只需加一个目录、一个文件，`common/capture-core.mjs` 不动：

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

平台差异的判定方法：抓一次门户页，看 iframe 的 `src` 落在哪个域、路径前两段是不是「游戏名 + 版本号」。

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
