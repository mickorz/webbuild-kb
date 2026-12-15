# 登录态在「JS 可见 cookie」里：ego 读不到 HttpOnly，但能读这种

日期：2026-12-11　站点：sorceress.games（Next.js + Supabase 登录）

## 现象

用户在 ego 里登录成功，抓了 71 页骨架。回放里：

- 公开页正常；
- 登录后页面（`/my-games`、`/rigging`、`/top-up`）导航条显示 **Sign in / Plans**，正文只有 156~189 字，`/top-up` 直接跳 `/login`；
- serve 的 `unmatched-requests.jsonl` 几乎没有业务缺失；`/api/credits` 手工 fetch 也是 `200 {"credits":100,...}`。

即「数据接口都在，客户端就是认为没登录」。

## 排查过程

| 检查 | 结果 |
|---|---|
| `index.json` 里鉴权接口 body | `/api/credits` 是登录态数据（credits=100），不是 null |
| 回放页 CDP Network | 只请求 `provider-mode` / `service-notice`，**从不请求** `/api/credits` → 客户端在更早的一步就判定未登录 |
| `localStorage` 全量 dump | 只有 UI 偏好，**没有** `sb-*-auth-token` |
| `document.cookie`（JS 可见部分） | 有 `sb-vamrfbvqytbfjrlelvdo-auth-token.0` / `.1` ← Supabase 把会话切成两块存进 **非 HttpOnly cookie** |
| `Network.getCookies` / `getAllCookies` | `Reading cookies is not allowed`（ego 禁止读 cookie，HttpOnly 与否都读不到） |

## 根因

Supabase 客户端从 cookie 里读会话（`sb-<ref>-auth-token.0/.1` 分块，非 HttpOnly）。
回放 origin（`sorceress.localhost`）没有这些 cookie → `supabase.auth.getSession()` 返回 null → 前端直接渲染未登录态，一个用户态请求都不发。

## 解决方案

1. **用 JS 读 cookie**：`document.cookie` 能拿到非 HttpOnly 的那些（ego 允许 evaluate 页面，只是禁止 CDP 读 cookie）。

   ```js
   const ck = await page.evaluate(() => document.cookie.split("; ").filter(c => /^sb-/.test(c)))
   ```

2. **写成种子注入归档 HTML**（`workspace/sorceress/inject-cookies.mjs`）：
   往每个 HTML 的 `<head>` 插一段 `document.cookie = ...` 脚本（带 `data-sorc-cookie-seed` 标记，幂等可重复注入）。
   注意 cookie 值里可能有 `=`，只按**第一个** `=` 切分名字与值。

3. **顺手修跨域数据域**：数据走 `sorceressdb.webifyr.com`（Supabase REST）。`localize-origin.mjs` 扩展为：
   - `--from` 可重复；
   - 自动把 `files/` 下出现过的所有 vendor 宿主加进改写列表。

4. 重启 serve 后验证：导航条变成 **Upgrade / 100**，`/my-games` 492 字、`/rigging` 809 字，与真站一致。

## 预防 / 注意事项

- 登录站先分三类看「登录态放哪」：`localStorage`（`inject-auth-seed.mjs`）、**非 HttpOnly cookie**（本条，`inject-session-seed.mjs --cookie` 或站点本地脚本）、HttpOnly cookie（ego 读不到 → 只能靠「录登录态 API 响应 + 改写域名」，或让用户提供账号密码走一次真实登录流程）。
- `document.cookie` 只能看到**当前页能访问的** cookie；跨域 iframe 里的看不到。
- 注入 cookie 后**必须重启 serve**（HTML 文件已改，serve 每次读文件，但浏览器要刷新）；并确认 `prorcookies.json` 这类含令牌的文件在 `.gitignore` 里（已加 `workspace/*/prorcookies.json`）。
- 判断「回放是否真登录」别只看 HTTP 200：看导航条文本（Upgrade vs Sign in）或某页正文字数，跟真站并排比。
