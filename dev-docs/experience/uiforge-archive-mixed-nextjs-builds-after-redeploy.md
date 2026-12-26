# 抓取期间站点重新部署 → 归档混两套构建（static/chunks vs static/immutable/chunks）

- 发现日期：2026-12-21（naphop.online 站点克隆 + 游戏拆包）
- 关键词：Next.js / Turbopack、多分片抓取、CDN 缓存、构建产物目录、game-clone 拆包

## 问题现象

naphop.online 全站 61 页分片抓完后，回放体检（verify-replay）全绿、页面都能渲染，但做 game-clone 单游戏拆包时发现：

- 31 个归档 HTML 引用的 chunk 路径是 `/_next/static/immutable/chunks/*.js`
- 另 30 个 HTML 引用的却是 `/_next/static/chunks/*.js`
- 归档里同时存在两个目录（`immutable/` 2.2MB + `chunks/` 2.9MB），是同一站点的**两套不同构建**
- 再 `curl` 真站：所有页面现在都只返回 `static/chunks/…`（当前构建）

## 排查过程

1. `grep -l 'immutable/' archive/files/<domain>/**/*.html` → 31 个页面
2. 对比真站同 URL 的 HTML → 只有 `chunks/` 构建
3. 对照抓取时间线：首页抓于 18:44（`immutable`），分片抓取 18:45–18:55（先 `immutable` 后 `chunks`）→ 抓取窗口内站点发生了一次重新部署，部分页面命中 CDN 旧缓存的 HTML

## 根因

站点在长时间抓取窗口内重新部署（或 CDN 边缘节点缓存不同步）：同一批归档混了两个构建的 HTML，各自引用各自的 chunk 目录。
回放能跑（两套 chunk 都落了盘），但做「单包独立抽取」时只拷当前构建目录会让那 31 页引用失效；而且两套构建的 JS 版本不一致，不利于后续维护与再抽取。

## 解决方案

1. 找出引用旧构建的 HTML：`grep -rl 'immutable/' archive/files/<domain> --include=*.html`
2. 把这些页面 URL 重新抓一遍（新构建）：`capture-shards.mjs --urls ./urls-old-build.txt --out-dir ./archive-xxx-refresh --ego --per-url --shards 3 --no-merge`
3. `fast-merge.mjs --out ./archive-xxx --prefer-new ./archive-xxx-refresh-u*` 用新条目覆盖旧条目
4. 重跑 `localize-origin.mjs --archive ./archive-xxx --to https://<site>.localhost`（新抓的文本带真站域名）
5. 重跑 `download-game-assets.mjs`（新构建可能引用新的资源哈希）、重启回放、重跑 `verify-replay.mjs`
6. 验证：`grep -rl 'immutable/' archive/files/<domain> --include=*.html | wc -l` 应为 0

## 预防/注意事项

- 抓取窗口跨过站点发版时，**HTML 与 chunk 版本一致性**要单独检查：同一站点所有 HTML 引用的 `/_next/static/<dir>/chunks` 前缀应一致
- `verify-replay` 通过 ≠ 构建一致：它只看渲染是否正常，两套 chunk 都在归档里时一样全绿
- 拆包/抽取脚本里写死「只拷当前构建目录」前，先确认归档里没有过期构建目录
- 大批量抓取遇到站点刚发版，可在抓取前先记录一次首页引用的构建目录，结束后再比一次
