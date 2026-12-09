# UIForge ego-lite 捕获引擎（--ego 模式）设计

日期：2026-12-04
状态：实施中
上游：TaewoooPark/UIForge v3.64.0（00eca20）→ 工作副本 https://github.com/mickorz/UIForge（用户 fork，允许修改）

## 背景与问题

复刻登录站（xworkmind.com）时，登录态在 **HttpOnly cookie** 里，而 ego lite 的安全机制
禁止 agent 读取任何 cookie（`Network.getCookies` / `Storage.getCookies` / `Network.getAllCookies`
全部被拦，页面 JS 层 `document.cookie` 也读不到 HttpOnly）。

UIForge 现有抓取引擎基于 **Playwright**，登录态唯一入口是 `--storage-state`（auth.json），
而 auth.json 必须由 Playwright 浏览器上下文生成 → 登录墙站点要么在 playwright 里重新登录
（微信扫码类无法自动化），要么凭据自动登录（用户不愿提供）。ego lite 里的登录态**传不出来**。

## 可行性验证（2026-12-04 实测）

ego-browser v2.2.1 的 Page API 具备完整网络捕获能力：

| 能力 | API | 验证结果 |
|---|---|---|
| CDP 命令 | `page.cdp(method, params)` | `Network.enable` 可用；读 cookie 被拦（无需） |
| CDP 事件流 | `page.events()` | 缓冲全部 `Network.requestWillBeSent / responseReceived / loadingFinished / dataReceived`，读后清空（需自行累积） |
| 响应体 | `page.cdp("Network.getResponseBody", { requestId })` | HTML 134KB / CSS 232KB / JS / PNG（base64）全部可取 |
| 页面自动化 | `goto / waitForLoadState / evaluate / click / fill` | 与 Playwright 子集对齐 |
| 登录态 | ego profile 持久会话 | **天然登录态，彻底不需要 auth.json** |
| 进程模型 | 每次调用独立 node 进程，TaskSpace/Tab 持久 | 跨调用复用 `taskSpace(id)` |

## 设计

**原则：不改 Playwright 主路径，归档产物 100% 兼容现有回放/审计/注入工具链。**

```
uiforge-archive.mjs --ego
  ├─ spawn `ego-browser nodejs`（stdin 注入 runner 脚本）
  │    └─ runner: 参数常量 + import('./ego-capture.mjs') + run(PARAMS)
  │         ├─ taskSpace(EGO_TASK_SPACE_ID)  复用已登录空间
  │         ├─ page.cdp("Network.enable")
  │         ├─ goto(url) → waitForLoadState → 静默等待
  │         ├─ [--explore] warm()：evaluate 滚动 + 点页内控件（逻辑照抄原版）
  │         ├─ 轮询 page.events() 累积事件，loadingFinished 后 getResponseBody
  │         └─ 写 JSON：{ start, origin, docHtml, responses[] }（body base64）
  └─ 读回 JSON → 还原成原 rec Map 结构 → relFor/index.json/serve.mjs/README 零改动复用
```

### 对齐规则（照抄原版，保证归档格式一致）

- `norm(url)`：剔除 `_rsc / __nextDataReq / _ / cb / ts / timestamp`，key = `METHOD + ' ' + norm(url)`，同 key 覆盖
- 响应过滤：`data:` / `blob:` 跳过；body 空或 > 12MB 跳过
- header 剔除：`content-encoding / content-length / transfer-encoding / set-cookie / strict-transport-security / content-security-policy`
- `relFor` files 布局、`_blobs` 回退、index.json 字段、serve.mjs、README 全部原样
- 301/302：CDP 重定向链的 `redirectResponse` 记为独立响应（对齐 Playwright 行为）
- 主文档兜底：无匹配 HTML 响应时用 `document.documentElement.outerHTML` 合成（对齐 `page.content()`）

### 开关与参数

- 启用：`--ego` 旗标 或 `UIFORGE_EGO=1` 环境变量（fill-routes 的 CHILD_ENV 继承 process.env，上层工具零改动透传）
- ego CLI 定位：`--ego-cmd` > `EGO_BROWSER_CMD` 环境变量 > PATH 上的 `ego-browser`
- TaskSpace：`--ego-space <id>` > `EGO_TASK_SPACE_ID` 环境变量 > 新建空间（无登录态）
- `--storage-state` 在 ego 模式下忽略并提示（登录态来自 ego profile）

### 已知局限

- ego 每次调用是独立进程，批量抓取由上层循环调用（fill-routes 已是循环模式，兼容）
- cloudflare 挑战页（challengeGoto）在 ego 模式下降级为普通 goto
- 读 cookie 被禁 → ego 模式下无法生成 auth.json；如需 auth.json（如给旧流程）仍走 Playwright 路径

## 验收

1. `uiforge-archive.mjs <url> --ego --out-dir ./archive-x` 产出归档，结构/字段与 Playwright 版一致
2. `node serve.mjs` 回放渲染正常，无白屏
3. 用 xworkmind.com 实测：ego profile 已扫码登录，归档内 radar/rankings 等登录后数据可回放
4. fill-routes.mjs + `UIFORGE_EGO=1` 路由闭环可用
