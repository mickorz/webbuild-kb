# 离线小游戏下载（H5 本地版）

从游戏门户站（crazygames 等）下载 H5 游戏到本地离线运行。与 `uiforge-site-clone` 的区别：游戏门户把真实游戏托管在独立 CDN 域（如 `*.game-files.crazygames.com`），页面本体只是门户壳——抓门户没用，**要把 iframe 内的游戏资源完整落盘**。

## 触发条件

- 用户给一个游戏页面 URL（通常是 `crazygames.com/game/<slug>`），要求下载到本地可运行
- 目标是「游戏本体」，不是门户页面

## 执行流程

### 1. 找到游戏真实托管地址

```bash
curl -s <游戏页URL> -o page.html
grep -oE '"https:[^"]*game-files[^"]*"' page.html | sort -u
# crazygames 的模式：https://<slug>.game-files.crazygames.com/<slug>/<版本>/index.html
```

注意：`game-files` 域对裸 curl 返回 403（Cloudflare），**必须走真实浏览器**。

### 2. 浏览器录制下载（模板：`workspace/dig-a-hole/capture-game.mjs`）

用 playwright 打开游戏页（game-files 资源只在真实浏览器里可访问），监听 `page.on('response')`，把游戏域的所有响应落盘，保持相对路径：

- 路径归一：`https://<slug>.game-files.crazygames.com/<slug>/<版本>/xxx` → 本地 `./xxx`（去掉域名和版本目录）
- 游戏加载初期 + 点击开始 + 模拟操作（按键/点击），触发懒加载资源全部落下
- 生成 `_local.html` 启动壳（iframe 指向本地 `index.html`）
- 顺手下载 `https://sdk.crazygames.com/crazygames-sdk-v3.js` 到本地（游戏引用了它）

### 3. 本地运行验证

游戏必须走 **http://**（ES module + fetch 在 `file://` 下被浏览器禁掉）。写一个 ~20 行的静态服务器（参考仓库根 `open-game.bat` 内嵌版），验证清单：

1. 打开启动壳，iframe 加载游戏页
2. **无 404**（静态服务器打印 404 路径即可定位缺的资源）
3. 等待 25s+（SDK 加载超时 8s 是正常分支，游戏会在 SDK 失败后继续初始化）
4. 截图确认游戏画面出现（挖矿/跑酷类应有场景+操作提示）
5. 交互可用（点击/按键有反应）

### 4. 坑

- **`_local.html` 别忘生成**：录制脚本中途崩了（如 frame 定位失败）不会写启动壳，补上即可
- **SDK 是可选的**：crazygames SDK 拉不到时游戏会走超时分支继续跑，不用阻塞
- **静态服务器的 content-type**：`.mjs` 必须映射 `text/javascript`，否则触发下载；`.wasm` 要 `application/wasm`
- **file:// 打不开**：不要尝试 `file://` 直接开，必须本地 http 服务
- 会话过期 / 云存档：依赖 crazygames 账号的云存档功能离线不可用，进度存本地

## 产物

- `workspace/<游戏名>/game-local/`：游戏资源 + `_local.html` + `_manifest.json`（资源清单，gitignored）
- 仓库根 `open-game.bat`：一键起服务并打开浏览器（服务 8911 端口）
