# AIGameNews-执行报告（aigame.news 复刻）

- 执行日期：2026-12-07
- 目标站点：https://aigame.news/ （AI 游戏新闻站，Next.js App Router，4 语言）
- 登录墙：**无**（纯内容站）
- 归档位置：`workspace/aigame-news/archive-aigame-news/`（148MB，gitignored）
- 回放地址：`https://aigame-news.localhost/zh`（portless 已登记）

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | 424 条（全部 200） |
| HTML 文档条目 | **312 条** |
| 页面覆盖 | sitemap 292 + 20 篇新文章 = **312 页**（zh/en/ja/ko 各 ~78 页） |
| 路由审计 | **缺失 0** |

## 站点结构

```
/<lang>                    语言首页（zh / en / ja / ko）
/<lang>/news               新闻列表（23 篇）+ /<lang>/news/<slug> 详情
/<lang>/games              游戏列表（22 款）+ /<lang>/games/<slug> 详情
/<lang>/guides             教程（12 篇）+ 详情
/<lang>/events             活动（9 个）+ 详情
/<lang>/learn /charts /calendar /about /privacy
```
- `sitemap.xml` 有 292 个 `<loc>`（4 语言 × 73），可直接当抓取清单
- 游戏详情页无 iframe，外链到 Steam
- 根路径 `/` → 302 → `/zh`

## 执行过程

1. **探测**：首页 193KB（Next.js SSR）→ sitemap 292 URL → 提取前缀分布确认语种/栏目结构。
2. **入口抓取**：`uiforge-archive /zh --explore` → 111 条。
3. **sitemap 全量**：292 URL 分 4 片并行 `capture-all` → 合并 404 条 / 65 HTML。
4. **发现并修复两个归档缺陷**（详见下文）。
5. **路由闭环**：审计发现首页链接里有 20 篇 sitemap 未含的新文章（站点在更新）→ 补抓 → 缺失 0。
6. serve v2 升级 + portless 登记。

## 修掉的两个 Next.js 特有缺陷（本次核心）

### 1. RSC payload 污染 HTML 条目（严重，227 条）

Next.js App Router 的每个路由有两种响应：浏览器导航返回 HTML，客户端路由/预取返回 `?_rsc=<hash>` 的 **RSC payload**（`text/x-component`）。uiforge-archive 记录的 `/zh` 等条目实际是 RSC 那份——文件内容是 HTML、但 `headers['content-type']` 是 `text/x-component`。

**症状**：回放页面把整页 HTML 当纯文本渲染，`document.title` 为空、DOM 里查不到任何链接，但 `curl` 长度正常（198KB）。

**修复**：
1. 对全部 292 个 URL 重新 `fetch(url, { Accept: text/html })` 落盘真 HTML
2. 覆盖 index.json 条目（key 用干净 URL）
3. **把 `entry.headers['content-type']` 改成 `text/html`**（serve 用 headers 优先于 `ct` 字段，只改 ct 无效）

修完 227 条，`/zh` 从「198KB 纯文本」变成正常网页（8446 字符、24 个新闻链接）。

### 2. 58 个无扩展名路由共用 `index.html` 互相覆盖

`/zh/news/xxx` 这类无扩展名路由在部分抓取中被映射成 `aigame.news/index.html`，58 个条目共用同一文件、互为覆盖。修复：按 pathname 重新落盘到 `<path>.html` + 改 entry.file。

## 验证结果（真站 vs 回放正文长度）

| 页面 | 回放 | 真站 | 判定 |
|---|---|---|---|
| /zh | 8446 | 8446 | 一致 |
| /zh/news | 7172 | 7172 | 一致 |
| /zh/games | 4502 | 4502 | 一致 |
| /zh/guides | 2234 | 2234 | 一致 |
| /zh/events | 2969 | 2969 | 一致 |
| /zh/about | 736 | 736 | 一致 |
| /en | 17587 | 17587 | 一致 |
| /ja | 9740 | 9581 | 差 159（**仅访问计数器**：今日 370/352、累計 488/470） |

交互验证：首页 → 点文章（`/zh/news/tim-sweeney-epic-all-in-on-ai`）标题正确渲染；切语言 `/en` title「AI Game News」；游戏详情 `/zh/games/slotbound` 551 字符。**0 JS 错误、0 异常响应**。

## 局限

- **访问计数器**为抓取时刻快照（真站实时变化），`/ja` 的 159 字符差异全部来自这里
- **新文章**：站点持续更新，本次抓完后首页又出现 20 篇 sitemap 外的新文（已补），后续新增需重跑
- **冻结时钟**：serve 注入的时间是 2025-07-01，但该站是纯静态新闻（不按 `Date.now()` 构造查询），无影响；若有「N 天前」相对时间显示可能与真实不符
- RSC 请求（客户端路由跳转）在回放时会命中 `?_rsc` 条目返回 RSC payload，行为与真站一致（不是缺陷）

## 经验

- dev-docs/experience/uiforge-nextjs-rsc-poisons-html-entries.md — **Next.js RSC 污染 HTML 条目**的完整诊断与三步修复，含「抓完 Next.js 站必查 content-type」的检测命令
- 抓 Next.js / Nuxt 等支持 RSC 或 streaming 的站，**不要相信 `curl` 返回的长度**，要用浏览器验 `document.title` + 元素计数
