---
name: game-clone
version: 1.1.0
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

本 skill 自带两个脚本，不依赖仓库其他位置：

| 脚本 | 作用 |
|------|------|
| `scripts/capture-game.mjs` | 真实浏览器录制游戏资源 → 本地目录 + 启动壳 + 资源清单 |
| `scripts/serve-game.mjs` | 零依赖静态服务，把录好的游戏跑起来（正确 content-type + 404 打印） |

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
node scripts/capture-game.mjs --url "<游戏页URL>" --out ./game-local
# 可选: --cdn <资源域关键字>（默认 game-files）  --slug <名字>（启动壳标题）  --wait 15000  --headless
```

脚本做的事：

- 监听整页响应（iframe 内的响应也会冒泡到 `page.on('response')`，无需单独监听 frame）
- 只保留落在 `--cdn` 域名下的资源，路径归一化：去掉 `/<游戏目录>/<版本号>/` 前缀，其余相对结构保持不变
- 门户页加载后等待 → 在游戏 iframe 内点「开始」→ 模拟点击/按键触发懒加载
- 产出 `index.html`（游戏本体）、`_local.html`（启动壳，iframe 指向本地 index）、`_manifest.json`（资源清单）

### 3. 本地运行验证

```bash
node scripts/serve-game.mjs --dir ./game-local --port 8911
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
- **content-type 必须对**：`.mjs` → `text/javascript`（否则被当文件下载）、`.wasm` → `application/wasm`（否则 WebAssembly 实例化失败）。`scripts/serve-game.mjs` 已内置映射
- **file:// 打不开**：不要尝试直接用浏览器打开本地 html
- **资源域换名**：换站点时用 `--cdn` 指定新的 CDN 关键字，并检查路径前缀是否需要调整（脚本按「两段 + 含数字的版本段」规则剥离）
- **会话/云存档**：依赖门户账号的云存档离线不可用，进度存本地

## 产物

```
game-local/
├── index.html          # 游戏本体（录制所得）
├── _local.html         # 启动壳（iframe → ./index.html）
├── _manifest.json      # 资源清单，用于核对缺漏
└── ...                 # 游戏原始相对目录结构
```

产物目录属于抓取数据，**不要提交进仓库**（加入 `.gitignore`）。
