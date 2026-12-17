# 来源类型：直链单页游戏（独立域名 / 静态构建 SPA）

识别特征：URL 直接就是游戏入口页（如 `https://xxx.pages.dev/`），没有再包一层门户 iframe；
通常是 Vite/单文件 HTML + 同域静态资源，运行时程序化生成素材（Three.js / 原生 Canvas / 内联 JS）。

## 处理方法（模式 B：静态源码下载）

`capture-game.mjs` → `common/standalone.mjs` 的 `captureStatic()`：

- 拉入口 HTML → 解析标签属性 / CSS `url()` / JS 里带目录的资源路径 → 递归下载同域资源
- 外部引用（CDN 字体、SDK 等）用 `--extra-assets` / `--extra-hosts` 显式允许下载并本地化到 `vendor/<host>/...`
- 过滤 SPA 兜底页（缺失路径返回 200 + index.html）
- 剥掉顶层防嵌跳转（`window.self===window.top → location.replace(外站)`）
- 产出 `_local.html` / `_manifest.json` / `_capture.json`（`strategy: static-download`）

站点若把排行榜等快照放在同域 json 里（如 `standings.json`），JS 字符串里以 `/standings.json` 出现会被自动抓下来；
纯接口路径（`/api/...`）抓不到，离线按降级处理并记在 `_capture.json` 备注。

## 用法

```bash
node scripts/standalone/capture-game.mjs --url https://game.example/ \
  --out ../../workspace/game-clone/standalone/<slug>
# 选项：--extra-assets <URL>（可多次） --extra-hosts <host>（可多次） --title <名字>
```

## 坑

- 压缩 JS 里的 `a.b.js` 之类标识符会被误当文件路径；扫描只认带 `/` 目录、`./` 开头或根路径，并给扩展名加边界
- 字体 CSS 里 `url()` 往往有上百个分片文件，递归扫描要允许大量小文件
- 离线必须走 http（`serve-game.mjs`），`file://` 下 ES module 被浏览器拦
- **Cloudflare 挡 Node/curl（403）**：`captureStatic` 的裸 fetch 会被 403；改用 ego 浏览器 `page.fetch` 同源下载（含 JS/art 资源，实例：plop.toys）
