# 宇宙第一工作台：全站重采 + 会话 TTL 攻坚（YZ-3）

- 执行时间：2026-12-01
- 站点：https://yuzoudiyigongzuotai.cn/
- 归档：`workspace/yuzou-workbench/archive-yuzou/`（**315 条响应 / 83 API 端点 / 54 个 HTML**）
- 回放：`https://yuzou-workbench.localhost/`（portless，已替换掉原先的静态复刻站）
- 凭据：`workspace/yuzou-workbench/credentials.json`（gitignored）

## 一、起因：用户报 /ops-tools 一大片链接没抓

查证结论与用户描述不同：

1. `yuzou-workbench.localhost` 当时服务的不是 UIForge 归档，而是 `dev-examples/clone-yuzou-workbench` 的**静态复刻站**（快照解包 + 剥掉全部 `<script>`）；UIForge 归档在另一台机器上。
2. 对 41 个复刻页做正文哈希：**24 个页面逐字相同**（`ops-tools`、`lowfans`、`bookshelf`、`studio`、`topic-library`…），全是同一个 SPA 外壳 + 隐藏弹窗文案 —— 内容压根没抓到，所以“页面里的链接”自然也不存在。
3. 链接图本身是完整的：全站 href 只有 3 个目标不在路由表里，且都与真站一致（`/one-click-image` 404、`/workbench` 307、`/api/auth/authing/login` 是接口）。

即：不是链接漏抓，是 24 个页面只有壳。

## 二、重采过程与真正的坑：会话 TTL 很短

第一次用 `fill-routes.mjs --sitemap --concurrency 4` 抓 45 条路由：每轮只有 +8 条新增，绝大多数 capture 的记录里 `/login` 出现十几次 —— 说明抓取时会话已失效，SPA 全部重定向到登录页。

关键实测（同一 context 连续访问 3 个路由）：

```
login → 立刻访问 /lowfans /market → 正文 1419 / 3117 字（正常）
约 15~25 分钟后同一 auth.json → 正文 637 字（登录壳），URL 变 /login?next=...
```

即 **`__Secure-better-auth.session_token` 的绝对有效期很短**，与并发无关（新开 4 个 context 共享同一 token 也没问题，只要还在有效期内）。

最终可行的采集方式（`workspace/yuzou-workbench/recapture-all.mjs`）：

```
for URL in urls.txt(50 条):
    node login-capture-local.mjs        # 每个 URL 前重新登录，覆盖 auth.json
    uiforge-archive.mjs <URL> --explore --storage-state ./auth.json
    合并进 archive-yuzou（同 key 覆盖）
```

- 每条约 25~30 秒，50 条约 25 分钟
- 结果：**315 条响应、83 个 API 端点**（此前机器上的好归档是 311 / 87，基本对齐）
- 批量塞进一轮（哪怕并发 1）都会因为中途过期而大批落登录页，所以“每 URL 一次登录”是这里的硬要求

## 三、回放验证（portless 域，父页 + iframe 合计字数）

| 路由 | 真站 | 回放 |
|------|------|------|
| /ops-tools | 406 | **406** |
| /hotspots | — | 2763 |
| /lowfans | — | 1430 |
| /market | — | 3128 |
| /bookshelf | 2262 | **2262** |
| /topic-library | 681 | **681** |
| /benchmark | 540 | **540** |
| /studio | 897 | **897** |

`/ops-tools`（一键起号）是 iframe 视图，父页只有导航（185 字），内容在 `/ops-tools-frame?embed=1` 里 —— **验证时必须把 frames 的正文一起算**，只看父页会误判为空白。

## 四、服务切换

原 `preview/sites.json` 里 yuzou 是人工配置（`serveDir=dev-examples/clone-yuzou-workbench`，静态复刻），`register.mjs` 会“保留人工配置”不覆盖。已删掉该人工覆盖字段后重新登记：

```bash
node preview/register.mjs --site yuzou-workbench --entry / --start
```

旧 portless 进程（pid 50692，静态复刻站）还占着域名，需按 PID 单独 kill 后再起，否则仍是老站点在应答（`/api/hotspots` 返回 `{"detail":"offline clone (static replica)"}` 就是老服务在答）。

## 五、skill 同步（v1.9.0）

- `fill-routes.mjs` 新增：`--relogin "<cmd>"`（每轮前重跑登录捕获）、`--batch N`（每轮限条数）、`--headed`；合并时支持 SPA 多路由共用同一个 `index.html`（改名 `index__<route>.html` 而不是丢弃）
- clone-flow.md Error Policy 增补：会话 TTL 短的站必须“每个 URL 前重新登录”，模板见 `workspace/yuzou-workbench/recapture-all.mjs`
- 验证标准增补：iframe 视图要把 frames 正文合计后再与真站比对，父页字数不等于页面内容
