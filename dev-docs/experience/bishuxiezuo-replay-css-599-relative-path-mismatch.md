# bishuxiezuo 回放 CSS/JS 599 + 页面渲染空白（两级路径错位）

- 首次遇到：2026-12-09（bishuxiezuo 回放，用户点预览页「打开」按钮后页面空白）
- 站点特征：`bishuxiezuo.cn`，自研 SPA，入口 `/console/console.html`，页面用**相对路径**引用资源

## 现象（两个问题叠在一起）

1. 点预览页「打开」→ 弹命令行窗口 + 页面空白
2. serve 日志大量 `[replay] unmatched GET /console.css?v=... → 599`、`/vendor/react.production.min.js → 599`

## 根因一：预览服务的「打开」按钮还在跑旧代码

`preview/serve.mjs` 已改为直接 node 执行 portless cli.js（不弹窗），但 **8900 端口的预览服务是旧代码启动的，改完没重启** → 用户点按钮仍走旧逻辑（弹窗）。

**教训：改完任何 `preview/*.mjs` 必须重启 8900 预览服务，否则改了等于没改。**

## 根因二：页面相对路径 vs 归档绝对路径差一级目录（599 的真相）

bishuxiezuo 的入口是 `/console/console.html`，页面里用**相对路径**引用资源：

```html
<link href="console.css?v=20261127_5e81o2">       ← 相对于 /console/
<link href="outline-status-card.css?v=...">
<script src="vendor/react.production.min.js?v=...">
```

浏览器解析成 `/console/console.css`、`/console/vendor/react.production.min.js` —— 归档里都有。

**但 unmatched 日志里记的是 `/console.css`、`/vendor/react.production.min.js`（少了 `/console`）**。

原因：用户（或某次跳转）进入的页面 URL 不是 `/console/console.html`，而是某个**把资源解析到根目录**的路径（例如直接访问 `/` 或某个 404 页，然后它引用了同样的相对资源）—— 444 个 unmatched 里只有 3 个带 `/console/` 前缀，说明请求主体来自一个非 `/console/` 的页面上下文。

## 修复（分三级，按优先级）

### 1. alias 条目（本次落地，222 条）

对「少一级 `/console/`」的请求：归档 `/console/<file>` 存在 → 补一条 `GET https://bishuxiezuo.cn/<file>` 指向同一 `file` 的 alias 条目。

- `/console` 前缀可修 **222 个**（CSS 44 + JS 178，实测 curl 全 200）
- 用 `/site` 前缀又多修 1 个（`/site-context.js` → `/site/site-context.js`）

```js
// 按 unmatched-requests.jsonl 的 pathname 建 alias
const byPath = new Map(j.entries.map(e => [new URL(e.url).pathname, e]))
for (const from of unmatchedPaths) {
  for (const prefix of ['/console', '/site']) {
    const src = byPath.get(prefix + from)
    if (src) { j.entries.push({ key: 'GET https://bishuxiezuo.cn' + from, ..., file: src.file }); break }
  }
}
```

### 2. 真站也不存在的（178 个，不处理）

全是 `/_gallery/*`（预览 gallery 页引用的 react/vendor JS）。实测真站 `/_gallery/cards.html` 也是 **404** —— 站点本来就没有这些文件，是某个未上线的预览页留下的引用。归档 + alias 都无意义。

### 3. `/api/*` 未覆盖的 34 条（章节/任务/世界观 API）

属于「交互补采」范围（用户没走到那些章节），不是本次 599 主因。需要时用 `capture-steps.mjs --interactive` 补。

## 修后验证

```
/console.css?v=20261127_5e81o2            200（原 599）
/outline-status-card.css?v=...            200
/vendor/mobile-kit.css?v=...              200
/vendor/react.production.min.js           200
/console/console.html                     200
```

ego 实测渲染：title「笔枢 · 创作控制台」，50 个样式表，「铸造一个世界」流程正常显示。

## 必须记住的重启链

改了以下任何文件，对应服务都要重启，否则「改了等于没改」：

| 改了什么 | 重启什么 |
|---|---|
| `preview/serve.mjs` / `preview/register.mjs` | 8900 预览服务（`taskkill PID → cd preview && node serve.mjs --port 8900`） |
| `archive-*/index.json` / `files/**` | 该站点的 portless 路由进程（`reload-replay.mjs --site <站点>`） |
| `portless` 全局安装（npm-global/dist） | 全部 portless 路由 + proxy |
| `ego-capture.mjs` 等捕获引擎 | 不需要（每次抓取新进程） |

**通用检查法**：改完文件后对比「服务进程启动时间」vs「文件修改时间」——进程早于文件 = 服务在跑旧代码。

## 顺带发现

- `reload-replay.mjs` 刷新时会把 portless 路由进程一起杀掉重启 —— 这是**必要**的（serve 启动时读 index.json 进内存），不要省
- `unmatched-requests.jsonl` 是发现「路径错位」类问题的金矿：把里面的 pathname 与归档 pathname 集合做个差集，缺失立刻现形

## 附：预览页「打开」按钮 404 的第二个根因（2026-12-09）

用户反复遇到「点打开 → 404」。除 css 路径问题外，还有一个**接口误报就绪**的缺陷：

`preview/serve.mjs` 的 `httpsOk()` 就绪判据是 `statusCode >= 200 && < 500` —— **把 404 也当就绪**。
而 portless 对「路由已注册但上游 serve 进程死了」恰好返回 404。

时序：

1. 长时间未访问（或机器重启）→ serve 进程已死，portless 路由还在
2. 用户点「打开」→ `startSite()` 看到 `routes.includes(site)` 直接短路返回 `already:true`
3. 浏览器打开 → portless 返回 404 → 用户看到 404

**修复（两处）**：

1. `startSite()` 的 already 短路前先用 `httpsOk(entry)` 探测；不通则杀掉残留 serve 进程 + 删 pid 文件，**继续走完整启动流程**（而不是直接返回）
2. `httpsOk()` 就绪判据收紧为 **2xx/3xx**（`< 400`）——portless 的 404 不再被误判为就绪

修后实测：杀服务 → 点按钮（接口阻塞 ~2.2s 直到真正 200）→ 立即访问 200。

**通用教训**：做「等服务就绪」的探测时，**状态码的语义边界要收紧到成功区间**。
「不是 5xx」≠「就绪」——404 在反代场景里恰恰代表「上游死了」。
