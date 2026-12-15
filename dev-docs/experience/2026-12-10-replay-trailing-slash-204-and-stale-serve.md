# 回放「页面直接丢失」的两个真凶：尾斜杠不匹配 + 旧 serve 进程没被杀掉

日期：2026-12-10　站点：skillry.dev（Next.js，回放 https://skillry.localhost）

## 现象

用户报「https://skillry.localhost/skills/use-case/web-design 页面直接丢失」。

排查结果分两层：

1. 不带尾斜杠的 `/skills/use-case/web-design` → 200，正文 6553 字，正常；浏览器里直接打开、从 Categories 菜单点进去都正常。
2. 带尾斜杠的 `/skills/use-case/web-design/` → **204 空 body**（页面白屏）。

`curl` 逐个对比：

```
/skills/use-case/web-design    200 437786
/skills/use-case/web-design/   204 0        ← 用户点到的就是这种
/skills                        200 244583
/skills/                       204 0
/zh/                           200 652585  （首页恰好是带斜杠的，所以首页一直正常）
```

## 根因 1：serve.mjs 只做精确 pathname 匹配

`serve.mjs` 的兜底查找是 `byPath.get(method + ' ' + pathname)`，`/x` 与 `/x/` 是两个不同 key：

- 归档条目的 pathname 取自录制时的 URL（Next.js 多数不带尾斜杠），
- 而站内链接、用户手敲/粘贴的 URL 经常带尾斜杠，
- 匹配不上 → 走到 `res.writeHead(204)` → 浏览器拿到空 body → 白屏（不是 404，所以看起来像「页面丢了」）。

**修复**：pathname 归一化（去掉尾部 `/`，根路径除外），查找和建索引两侧都归一。

改了三处（一处生效，两处保证以后生成的归档自带修正）：

| 位置 | 作用 |
|---|---|
| `workspace/<站点>/archive-*/serve.mjs` | 当前归档立即生效（改完必须重启 serve） |
| `thirdparties/UIForge/tools/uiforge-archive.mjs`（生成 serve.mjs 的模板） | 以后新抓的归档自带归一 |
| `.claude/skills/uiforge-site-clone/scripts/replay-serve-v2.mjs`（serve v2.3 模板） | 升级到 v2 的归档自带归一 |

```js
const np = p => (p.length > 1 ? p.replace(/\/+$/, '') : p)
add(byPath, e.method + ' ' + np(new URL(e.url).pathname), e)   // 建索引
byPath.get(req.method + ' ' + np(req.url.split('?')[0]))       // 查找
```

## 根因 2：`reload-replay.mjs` 杀不掉旧 serve，改动一直没生效

改完 serve.mjs 后跑 `reload-replay.mjs --site skillry`，它打印「已刷新 (HTTP 200)」，但带尾斜杠的 URL 依旧 204 —— 因为**旧进程还在服务**。

`findPids()` 用命令行模式匹配 `"<site> node serve.mjs"`，而 portless 真正拉起的 serve 子进程命令行是光秃秃的：

```
CommandLine : C:\nvm4w\nodejs\node.exe serve.mjs      ← 不带站点名，模式匹配不到
```

`portless list` 里记录的 pid（38272）也不是监听 4883 的那个（45384），所以按 pid 也杀不中。

**修复**：`findPids()` 增加兜底——从 `portless list` 解析该站点的端口，再 `netstat -ano` 反查 `127.0.0.1:<port> ... LISTENING <pid>`，一并 kill。

**验证方式**（改完必做，别只看脚本输出的 HTTP 200）：

```bash
for u in /skills/ /zh /pricing/ /skills/use-case/web-design/; do
  printf "%-34s %s\n" "$u" "$(curl -sk -o /dev/null -w '%{http_code} %{size_download}' "https://<site>.localhost$u")"
done
```

只看无斜杠版本会漏掉这个 bug（首页 `/zh/` 恰好带斜杠，反而一直正常）。

## 预防 / 注意事项

- 用户报「某页丢失」时，先分清 **404 / 204 / 200 但白屏**：204 = 路由不在归档（未抓或路径形态不匹配），404 = 归档里有条目但文件没了。
- 同一路由用「带斜杠 / 不带斜杠」各 curl 一次，是排查回放缺页最快的一招。
- `reload-replay.mjs` 报 200 不代表新代码生效：顺手 `curl` 一个「本次改动才有的行为」再确认，或者 `netstat -ano | grep :<port>` 看监听 PID 的启动时间。
- serve.mjs 是归档内的生成文件，改它属于「镜像定制」，重启 serve 才生效；想长期生效必须改生成端模板。

---

## 补充（同一天，serve v2.8）：query 变体让整页变成一屏 JSON

症状：`/dashboard/studio?tab=earnings` 打开后页面正文是

```
{"error":"ambiguous-replay-variant", ... "hint":"同 URL 录到多个请求变体…拒绝猜测返回错数据"}
```

原因：同 pathname 录到了多份 GET 条目（`/dashboard/studio`、`?tab=earnings`、`?tab=submissions`），请求 query 不在候选里（如 `?tab=none`）时，serve v2.3 的 `byPath` 兜底「多候选就拒绝」直接 599 —— 而这次请求其实是**文档导航**，只要返回任意一份同 pathname 的 HTML 就够（query 只是前端 tab 状态）。

修法（serve v2.8，`replay-serve-v2.mjs`）：`byPath` 兜底前先看 `Accept` 头，含 `text/html` 且候选里有 HTML 条目时，返回最新那份 HTML（`loose: doc-html-fallback`），API/XHR 请求仍走原来的「多候选拒绝猜测」。

注意：`upgrade-replay-serve.mjs` 靠 `serve-upgrade-version: x.y` 判断是否已升级，改模板必须**同时 bump 版本号**，否则已有归档永远跳过升级。

### 追加：tab 类 query 变体要逐个当 URL 抓

`/settings/usage?view=calls|history`、`/dashboard/studio?tab=earnings|submissions` 这类前端 tab：

- 页面本体同一份 HTML，但**每个 tab 的数据接口不同**（`_serverFn` POST 变体、`/api/billing/*`），
  只抓不带 query 的那一次 → 切到别的 tab 就是 "We couldn't load your Skills." 之类的错误态；
- 处理：把每个真实 tab URL 都写进清单抓一遍（`capture-shards --urls`），数据请求随之入库；
- serve v2.8 之后，**未采集的 query 变体至少会返回 HTML**（`doc-html-fallback`），不再整页变一屏 JSON。
