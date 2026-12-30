# itch.io 直链 H5 游戏（html-classic.itch.zone）

## 识别特征

- 游戏页：`https://<作者>.itch.io/<slug>`（可能带 18+ 出生日期闸门）
- 真实游戏地址在该页源码里：`https://html-classic.itch.zone/html/<id>/index.html?v=<ts>`
- 没有门户 iframe：顶层页面本身就是游戏（Unity WebGL / HTML5）

## 处理方法

```bash
node <skill>/scripts/itch/capture-game.mjs \
  --url "https://html-classic.itch.zone/html/<id>/index.html?v=<ts>" \
  --out ../../workspace/game-clone/itch/<slug>
```

脚本用 `common/capture-core.mjs` 的直链兜底（顶层页 URL 命中 cdnHost 时取 `page.mainFrame()`），
`cdnHost: html-classic.itch.zone`、`stripVersion: false`，构建路径以 `/html/<id>/` 为根。

## 坑

- **反热链守卫**：`index.html` 底部 `<script defer src="https://static.itch.io/htmlgame.js">`
  离线打开会把整页替换成 `itch.io/embed-hotlink`，必须剥掉（脚本后处理已自动剥）。
- **大文件 sweep 拿不到**：`Build/*.data/wasm` 由 Unity loader 运行时按需取，常漏采；
  脚本后处理会按 `index.html` 里的 `dataUrl/frameworkUrl/codeUrl` 补拉缺失文件。
- **itсh CDN 响应是已解码字节**：`.wasm.br`/`.data.gz` 存下来是裸 wasm / `UnityWeb` 数据，
  `serve-game.mjs` 已按魔数处理 content-encoding，直接可跑。
