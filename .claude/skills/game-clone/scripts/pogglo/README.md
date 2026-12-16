# 来源类型：pogglo（门户站自托管游戏，从站点归档抽取）

识别特征：游戏页 `https://pogglo.net/play/<slug>/`（门户 `pogglo.com`）；pogglo 把游戏本体**自托管**在
`pogglo.net/play/<slug>/` 下（Godot `.pck` / Unity `.wasm.gz` / Cocos / Three 等混合），
不像 crazygames 那样放独立 CDN 域。离线素材已被 UIForge 站点归档顺带落盘在
`workspace/pogglo/archive-pogglo/files/pogglo.net/play/<slug>/`。

## 处理方法（从归档抽取，strategy: archive-extract）

`extract-from-archive.mjs`：

1. 复制 `files/pogglo.net/play/<slug>/` → `workspace/game-clone/pogglo/<slug>/`
2. 生成 `_local.html`（iframe 壳，避免顶层跳转）、`_manifest.json`
3. 用 `common/detect.mjs` 识别引擎，写 `_capture.json`（source = `https://pogglo.net/play/<slug>/`）
4. 之后照常 `serve-game.mjs` 验证 + `preview/register.mjs --games` 登记

## 用法

```bash
node scripts/pogglo/extract-from-archive.mjs \
  --archive ../../workspace/pogglo/archive-pogglo \
  --slug whats-in-the-ice \
  --out ../../workspace/game-clone/pogglo/whats-in-the-ice
# 多个：--slug a --slug b --out 只有单个时省略（省略则输出到 cwd/<slug>）
```

## 坑

- 归档里可能缺懒加载的资源：抽出后必须跑 serve-game + ego 验证，看服务端 404 日志
- 游戏页 HTML 里有 pogglo 的 sandbox-shim（localStorage 内存兜底等），保留即可，离线无害
- 顶层直接开 index.html 可能被平台脚本行为影响，验证统一走 `_local.html`
- Godot `.wasm.gz` 页面自己 `fetch('.wasm.gz')` + `DecompressionStream` 解压：服务端不能再发 `Content-Encoding: gzip`（否则二次解压报 compressed data corrupt）；`serve-game.mjs` 已对 `.gz/.br` 结尾文件跳过 Content-Encoding
- 归档可能缺 Godot audio worklet（`index.audio.worklet.js` / `index.audio.position.worklet.js`）：404 日志看到就从 `https://pogglo.net/play/<slug>/<file>` 补下来
