# 回放页 "Something went wrong"：把 .js 当页面抓，录进去的是 HTML

日期：2026-12-10　站点：skillry.dev（TanStack Start + Vite 分块资源）

## 现象

登录后台部分路由（最典型 `/settings/profile`）在回放里渲染成错误页：

```
ERROR  Something went wrong
This page ran into a problem. Try again, or head back home.
Error reference: FE1954A9
```

同一批抓的 `/dashboard`、`/settings/usage` 却正常。serve v2 的 `unmatched-requests.jsonl` 里**没有**任何相关缺失请求，CDP 抓到的业务请求全是 200 —— 看起来「数据都在，却还是崩」。

## 排查过程

1. serve v2 未命中日志：只有 `POST /cdn-cgi/rum` 遥测 → 不是缺接口。
2. 与真站对比请求清单：真站 `/settings/profile` 会调 `GET /api/auth/list-accounts`，回放里**根本没发**这个请求 → 说明崩在更早的渲染阶段。
3. 在归档 HTML 里注入一小段 hook（`window.__ERRS` + 捕获 `error` / `unhandledrejection` / `console.error`），再打开回放页读 `window.__ERRS`：

   ```
   CE TypeError: Failed to fetch dynamically imported module: /assets/profile-Cwde5mDZ.js
   CE [error-ref FE1954A9] TypeError: Failed to fetch dynamically imported module: ...
   ```

4. curl 那个资源：`200 61346`，而归档里真正的文件只有 12871 字节 → **服务的内容不是那个文件**。
5. 查 index.json：该 URL 的条目是 `ct: text/html, file: skillry.dev/index.html` —— 抓的时候把 **首页 HTML 存成了 profile chunk**。

## 根因

用 `capture-shards.mjs --urls` **直接导航**到 `/assets/xxx.js` 这类静态资源 URL 时：

- 浏览器不会把它当脚本下载，而是按文本/HTML 文档打开；
- UIForge 记录的是导航后的文档响应 → 归档里出现「URL 以 .js 结尾、内容却是首页 HTML」的伪条目；
- 再叠加 `fast-merge --prefer-new`，这条伪条目**覆盖了原本正确的 JS 条目**；
- 回放时浏览器拿 HTML 当 ES module 解析 → import 失败 → 路由 error boundary → "Something went wrong"。

同一批里另外 10 条 `.js`（`dashboard-*.js`、`sidebar-*.js`、`billing-*.js` 等）都是这样废掉的。

## 解决方案

1. **删掉伪条目**：URL 匹配 `\.(js|css)(\?|$)` 且 `ct` 是 `text/html` 的 entry，直接从 index.json 剔除。
2. **重新抓「引用它们的页面」**（不是抓资源 URL 本身）：页面导航会把 JS/CSS 作为子资源正常录下来，ct 与 body 都正确。
3. 合并 `--prefer-new` + `localize-origin.mjs` 改写域名 + 重启 serve，错误页消失（`/settings/profile` 405 字正常渲染）。
4. **在 capture-shards 里加硬拦截**：清单里 `.js/.mjs/.css/.woff/.map` 一律跳过并打印提示 —— 静态资源只能靠所属页面的子资源录制。

## 预防 / 注意事项

- 排查「业务请求全 200 但页面崩溃」时，`Failed to fetch dynamically imported module` 是第一嫌疑：先比对「归档文件大小 vs 回放返回大小」，不一致就是命中错条目。
- 判断伪条目一行命令：

  ```bash
  node -e "const j=require('./archive/index.json');console.log(j.entries.filter(e=>/\.(js|css)(\?|$)/.test(e.url||'')&&/text\/html/.test(e.ct||'')).map(e=>e.url))"
  ```

- 定位前端崩溃原因的高性价比手段：往归档 HTML 里临时插 `window.__ERRS` hook，再用 CDP/evaluate 读回来（比翻 network 快得多，且不用还原 minified 代码）；用完重新抓一次页面即可清掉 hook。
- React 的 `Minified error #418`（hydration mismatch）通常是伪条目的伴生现象，不用单独修。
