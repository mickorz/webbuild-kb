# UIForge archive 把重定向路由写进 index.html，覆盖掉首页

- 首次遇到：2026-11-30（克隆 picwish.cn 佐糖，多轮补采合并之后）
- 涉及工具：`thirdparties/UIForge/tools/uiforge-archive.mjs` + 自建 `merge-archives.mjs`

## 现象

多轮补采（5 → 59 → 199 → 325 → 354 个路由）合并进同一归档后，回放首页 `https://picwish.localhost/` 从佐糖营销首页变成了「佐糖照片修复会员服务协议」——同一份 `files/picwish.cn/index.html` 里躺着完全不相干的页面。

## 排查过程

```bash
node -e "const i=require('./archive-picwish/index.json');console.log(i.entries.filter(e=>e.file==='picwish.cn/index.html').map(e=>e.url))"
```

六个条目都指向同一个文件：

```
https://picwish.cn/
https://picwish.cn/frequently-asked-questions.html
https://picwish.cn/free-portrait-restoration
https://picwish.cn/quick-online-cutout
https://picwish.cn/ai-image-generator
https://picwish.cn/photo-enhancer-vip-agreement/
```

即：这些路由在真站会 301/JS 跳转（`/frequently-asked-questions.html` → `/faq/...`，其余跳首页或服务页），uiforge-archive 记录最终落地的 URL 路径作为文件名，于是它们全部落到 `index.html`；**后抓的覆盖先抓的**，合并（cpSync）时同理。

## 根因

- 归档把「响应 URL 的 pathname」直接映射成 `files/<host>/<pathname>`，重定向到 `/` 的页面 pathname 就是 `/` → 文件名 `index.html`。
- `merge-archives.mjs` / `capture-all.mjs` 的合并是 `cpSync(partFiles, mainFiles)`，同名文件直接覆盖，没有主次。
- index.json 里这些条目仍然存在，`serve.mjs` 的 `byPath` 兜底也可能命中错的那条。

## 解决方案（已固化进 skill）

1. **合并前剔重**：合并时跳过「file 已被主归档里另一个不同 URL 占用」的条目，或合并后按下面第 2 条修复。
2. **合并后必查首页**：`grep -o "<title>[^<]*" files/<域名>/index.html` 看标题与抓取站点是否一致；不一致就重新从真站取回首页 HTML（`curl https://site/ > files/<域名>/index.html`）再重注入登录态种子。原地重抓一次首页 URL 也可以，但注意别再让重定向页面在后面覆盖。
3. 删掉 index.json 里指向 `index.html` 的伪条目（保留真正的 `https://site/`），避免 `serve.mjs` 的 byPath 兜底命中错页。

## 预防/注意事项

- 多轮补采 + 合并的站，**每轮合并后都验一次首页标题**（成本 1 秒，比事后排查整个首页不对快得多）。
- 这种重定向路由即使抓了也基本没有价值（内容就是跳转目标页），发现 `index.html` 多主就直接剔条目，不必纠结。
- `audit-route-coverage.mjs` 报的「缺失路由」里，若某个 URL 在真站是 301，抓它只会再污染一次 `index.html`——优先剔条目而不是补抓。
- **姊妹变体（2026-12-04，pogglo.com）**：非 HTML 入口 URL 也会覆盖首页——对 `https://site/site.webmanifest` 直接跑 uiforge-archive，产出条目 file 被分配成 `index.html`（内容是 manifest 的 JSON viewer 包裹页）。修复同上三步，另把该 entry 的 file 改指独立落盘文件（`site.webmanifest.json`）。详见 uiforge-portal-crossdomain-iframe-games.md 现象四。
- **姊妹变体 2（2026-12-07，aimeter）**：**无扩展名的非首页路由**也会覆盖——`GET /manual`（真站 301 → 403 nginx）的条目 file 被分配成 `aimeter.xk-devops.com/index.html`，首页变成 nginx 403 页，而根路径照样能打开（只是内容是 403）。特征：`index.json` 里 `/` 条目 status=200 但 `files/index.html` 开头是 `<html><head><title>403 Forbidden</title>`。修复：curl 真站首页覆写 → 把该路由条目 file 改指自己的落盘文件（`manual/index.html`）、status 改回 403 → 重注入种子。检查法：`head -c 200 files/<主域>/index.html` 看是否以 `<!DOCTYPE html>` 开头。
