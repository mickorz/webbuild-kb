# 登录站回放跳 /auth/login：不是没抓到，是 API 基址写死了真站域名

日期：2026-12-10　站点：skillry.dev（Next.js App Router + better-auth 会话）

## 现象

用户在 ego 浏览器里手动登录成功（profile 里有会话 cookie），用 `--ego` 把 `/dashboard`、`/dashboard/studio`、`/dashboard/contributions/write`、`/settings/usage`、`/settings/connections`、`/creators` 抓下来后，回放里这些路由**全部 302/跳转到 `/auth/login`**，看板内容一点都没有。

直接 curl 是 200 + 18KB HTML，说明归档里页面在。

## 排查过程

| 检查 | 结果 |
|---|---|
| `index.json` 里 `/api/auth/get-session` 的 body | 第一版是 **`null`** → 匿名抓取时的响应，被 fast-merge「已存在就保留」死死锁住 |
| 重新用登录态抓到的新 body | `{"session":{...,"token":"..."}}` 正常 |
| 覆盖合并后回放 | **依旧跳 /auth/login** |
| serve v1 没有未命中日志 | 升级 serve v2.3（`upgrade-replay-serve.mjs`），`unmatched-requests.jsonl` 只有 `POST /api/ev`、`/cdn-cgi/rum`（遥测，无害） |
| 在回放页开 CDP Network 记录请求 | 抓到真凶：页面请求的是 **`https://skillry.dev/api/auth/get-session`**（真站绝对地址），不是 `/api/auth/get-session` |

## 根因

归档的 JS 里 API 基址被写死成 `https://skillry.dev`。回放跑在 `https://skillry.localhost`，这些请求直接打到真站：

- 浏览器对 `skillry.dev` 没有会话 cookie → 真站返回 `null`
- 客户端拿到 `null` → 判定未登录 → 跳 `/auth/login`

即使我们把 `get-session` 的登录态响应录进归档，回放页**根本不会请求回放服务器**，所以永远无效。

## 解决方案

1. **批量改写归档里的绝对域名**（`files/<域名>/**/*.{html,js,json,css,...}`）：

   ```js
   s.split('https://skillry.dev').join('https://skillry.localhost')
   ```

   本次改了 242 个文件；改写后 `grep -rl "https://skillry.dev" --include=*.js .` 为 0。
   这同时修掉「站内链接跳到真站/跳出回放」的老问题。

2. **补抓的条目必须能覆盖旧条目**：`fast-merge.mjs` 默认「先到的赢」(`if (!isHtml && merged.has(e.key)) continue`)，文件也是 `existsSync → 跳过`。
   新增 `--prefer-new`：新归档覆盖同 key 条目 + 覆盖同名文件。

   ```bash
   node <skill>/scripts/fast-merge.mjs --out ./archive-site ./archive-auth-u1 ... --prefer-new
   ```

3. **别用「清场」杀掉用户交接的 space**：`capture-shards.mjs` 开工前会关残留 space，早先版本关掉**所有** agent space，把用户手动登录住的那个 space 一起关了（`takeOverTaskSpace(168)` 直接 `task space not found`）。现改为**只关名字匹配 `uiforge-*` / `ego-capture*` 的**，用户自定义 space（如 `skillry manual login`）不动。

## 预防 / 注意事项

- 登录站抓完先看 `/api/auth/get-session`（或同类）的归档 body：`null` = 匿名抓的，需要登录态补抓 + `--prefer-new` 覆盖。
- 回放跳登录页时，**先看页面实际请求的域名**（CDP Network 或 serve v2 的 `unmatched-requests.jsonl`），不要只盯着归档里有没有条目。
- 登录站归档含会话 token（`get-session` body），属于敏感数据：`archive-*/` 已 gitignore，别手动塞进仓库或贴到文档里。
- ego 禁止读取 cookie（`Network.getCookies` → `Reading cookies is not allowed`），所以登录态没法导成 `auth.json` 给 Playwright 用；登录站必须走 `--ego`，会话由 profile 提供，回放侧靠「录下登录态的 API 响应 + 改写绝对域名」还原。
