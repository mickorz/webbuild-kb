# 来源类型：GamePix（`play.gamepix.com/<slug>/embed`）

识别特征：URL 是 `play.gamepix.com/<slug>/embed`（或 gamepix 门户站点的播放器页）。
门户页只是 Vue 播放器壳，真正的游戏在 `games.builds.gamepix.com/<gid>/<version>/index.html`。

## 处理方法（模式 B：静态源码下载，不用浏览器录制）

1. **本体地址靠 API 解析**（门户 HTML 里没有）：
   `https://api.gamepix.com/v3/games/ns/<slug>/player` → `{ gameId, version }`
   播放器就是这么拼的：`https://games.builds.gamepix.com/<gameId>/<version>/index.html`
2. `captureStatic()` 递归落盘入口页、Build 产物、图片；平台 SDK
   `https://integration.gamepix.com/sdk/v3/gamepix.sdk.js` 本地化到 `vendor/`。
3. **Unity Addressables 补采**（gamepix 的 Unity 游戏都是 Addressables）：
   - `StreamingAssets/aa/settings.json`、`catalog.hash`、`catalog.bin` 静态扫不出来（只在运行时 fetch），必须显式补采
   - bundle 全名只在 `catalog.bin` 里（明文 `.bundle` 字符串），真实路径是 `StreamingAssets/aa/WebGL/<name>.bundle`
   - 适配器已自动：先拉 catalog.bin → 解析 bundle 名 → 作为 `extraPaths` 交给 `captureStatic`
4. **本地跑一遍看 404，再 `--extra-path` 补**：游戏自己拼名字去读的 StreamingAssets
   （实测 `StreamingAssets/Levels/Levels_0001_0100.txt`、`StreamingAssets/ResponsiveBg/home-bg-wide.jpg`）
   bundle 和代码里都扫不出来，只能看 serve-game 打出的 404 补。

```bash
node scripts/gamepix/capture-game.mjs \
  --url https://play.gamepix.com/ant-carry-party/embed \
  --out ../../workspace/game-clone/gamepix/ant-carry-party \
  --extra-path StreamingAssets/Levels/Levels_0001_0100.txt \
  --extra-path StreamingAssets/ResponsiveBg/home-bg-wide.jpg
```

## 坑

- **`.unityweb` 后缀**：Unity 的 data/framework/wasm 都是 `*.unityweb`，文件头是 UnityWeb 压缩魔数
  `6b 8d 00 55 6e 69 74 79`（Unity 自己解压），CDN **不发** `Content-Encoding`，落盘原样即可。
  `standalone.mjs` 的 `ASSET_EXT` 与 `extOf` 扩展名长度上限（原先 6 位会截断 unityweb）已相应放宽。
- **下载超时**：data.unityweb 9.7MB 实测可能 >25s，`fetchBuf` 超时已放到 120s（原先 25s 会把 data 静默丢进 skipped）。
- **catalog.bin 里的假 bundle 名**：catalog 里还有裸 hash 串被 `.bundle` 正则带出来（`<hash>.bundle`），
  请求会 403 进 `skipped`，无害。
- 入口 HTML 里 `loading-bg.jpg` / `loading-bg-wide.jpg` 是**裸文件名**（没有目录前缀），
  `standalone.mjs` 已支持「引号里的裸资源文件名」。
- 平台 SDK 拿不到不阻塞（页面里对 `window.GamePix` 的调用都有 `typeof` 守卫）。
