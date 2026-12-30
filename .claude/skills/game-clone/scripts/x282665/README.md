# 来源类型：x282665.com（自托管静态单页游戏）

识别特征：页面地址 `https://x282665.com/games/<slug>/`，游戏本体就是该 HTML 本身（无 iframe 门户壳），
内联 JS/CSS + 少量同域公共脚本（`/common/js/howto.js`、`/common/js/result.js`）+ 外部 three.js（cdnjs）。

## 处理方法（模式 B：静态源码下载 + 剥防嵌脚本）

`capture-game.mjs` → `common/standalone.mjs` 的 `captureStatic()`，再后处理：

- 下载入口 HTML / 同域 `/common/js/*.js` / `cdnjs.cloudflare.com` 的 three.js 到 `vendor/` 并改写引用
- **必做**：入口 HTML 顶部有 `<script id="frame-guard">` 防嵌脚本：`window.top !== window.self` 且 top host 不是
  `x282665.com` 时清空页面。本地 `_local.html` 用 iframe 加载会触发白屏 → 剥掉该脚本（`_capture.json.strippedFrameGuard`）
- 广告/相关推荐脚本（`result-ad.js`、`h5-ad.js`、`/games/games.json`）抓不到不影响玩法，离线降级

## 用法

```bash
node scripts/x282665/capture-game.mjs --url https://x282665.com/games/<slug>/ \
  --out ../../workspace/game-clone/standalone/<slug>
```

## 坑

- 不剥 `frame-guard` 直接开 `_local.html` → iframe 被清空、正文空、canvas=0（直接开 `index.html` 顶层层级则正常）
- 入口 HTML 里的绝对路径 `/common/js/*.js` 由本地服务按根路径提供，目录里已保留 `common/js/...`
