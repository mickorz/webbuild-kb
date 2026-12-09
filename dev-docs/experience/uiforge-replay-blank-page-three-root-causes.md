# 回放站「某页面白屏且无法返回」的三个独立根因（art-test 实战）

- 首次遇到：2026-12-07（克隆 external.xk-devops.com/art-test，React SPA + OAuth 登录）
- 现象：用户反馈「自动跳转到 `https://art-test.localhost/?view=video_analysis`，空白，无法返回其他页面」

## 现象拆解

一个用户反馈背后其实是三个独立缺陷叠加，逐个修才通：

| # | 缺陷 | 表现 |
|---|---|---|
| A | 漏抓 8 个 view | `video_analysis` 等视图的数据 API 回放未命中 |
| B | serve v1 把 5xx 降级成 200 | 真站 500 前端能优雅降级，回放却拿到 200+纯文本 → JSON 解析崩 → 白屏 |
| C | 从根路径进入 SPA base path 错位 | `https://art-test.localhost/` 而不是 `/art-test/` → SPA 内部 pathname 解析崩 |

**B 和 C 都会导致「渲染树崩掉后点不动任何导航」**——这是「无法返回」的直接原因，不是导航本身坏了。

## A. 漏抓 view：不要只抓肉眼看到的菜单

该站路由是 **query 参数**（`?view=xxx`），合法值硬编码在打包 JS 的 `L1` 数组里：

```bash
grep -oE 'L1=\["[^]]*\]' assets/index-*.js | tr ',' '\n' | grep -oE '"[a-z_0-9-]+"' | tr -d '"' | sort -u
# → admin-panel ai_tools asset_hub cost_dashboard dinov3 explore home leaderboard
#   model_hub monitor_dashboard product remove_bg tasks user_eval video_analysis video_gen
```

第一轮只抓了肉眼在默认菜单里点得到 + JS 里能看到的 13 个值，**漏了 `video_analysis`/`remove_bg`/`dinov3`/`leaderboard`/`admin-panel`/`product`/`user_eval`/`explore`**——它们藏在侧边栏「工具」分组的折叠菜单里。

**做法**：拿到合法 view 全集后逐个 `capture-all --url "...?view=<v>"` 抓一遍；不要凭菜单截图猜。

## B. serve v1 把 5xx 改成 200 → 前端从「优雅降级」变「崩溃」

```
真站:  GET /art-test/api/video-script/jobs → 500 Internal Server Error
       → axios 抛错 → 前端 catch → 列表渲染为空态，页面正常（324 字符，0 JS 错误）

回放:  serve v1 `res.writeHead(e.status < 500 ? e.status : 200)`
       → 200 + 纯文本 "Internal Server Error" + content-type
       → axios 当成功 → resp.data.items → undefined.length → TypeError → React 渲染树崩
```

真站后端这个端点本身就是 500（真站 bug），回放「忠实复刻」了数据但**改写了状态码**，导致前端走错分支。

**修复**：`upgrade-replay-serve.mjs --archive ./archive-<站点>` 升到 v2（保留原始 5xx），重启。

```bash
node <skill>/scripts/upgrade-replay-serve.mjs --archive ./archive-art-test
# serve v2: 5xx preserved / 未命中 599 + unmatched-requests.jsonl
```

**通用教训**：v1 的「>=500 一律返 200」是为了避免回放服务器崩，但**状态码是前端控制流的一部分**。任何依赖 `try/catch` 或 `if (res.ok)` 的前端，在 5xx→200 改写后都会走错分支，轻则数据错乱重则整树崩。能升 v2 就升。

## C. 根路径进入 → SPA base path 解析崩 → 必须 302

该 SPA 部署在 `/art-test/` 子路径，内部路由逻辑假定 `location.pathname` 一定含 `art-test` 段。用户从 `https://art-test.localhost/`（根）进入时（端口映射的默认入口、或手动改 URL），pathname 是 `/`，解析代码 `something.length` 拿 undefined → TypeError → 白屏 + 点不动。

真站根路径根本没部署（404），所以只有回放会踩。

**修复**：serve 里对根路径按站点 base path 302（保留 query），写在 `createServer` 开头、所有匹配逻辑之前：

```js
const basePath = new URL(idx.startNorm).pathname   // '/art-test/'
if (basePath !== '/' && (req.url === '/' || req.url === '' || req.url.startsWith('/?'))) {
  res.writeHead(302, { location: basePath + (req.url.slice(1) || '') })
  return res.end()
}
```

拼接务必是 `basePath + req.url.slice(1)`：`/` → `/art-test/`，`/?view=x` → `/art-test/?view=x`。写成 `basePath.replace(/\/$/,'') + ...` 会得到 `/art-test?view=x`（少尾斜杠）→ 599。

## D. 姊妹坑三连（同一轮踩到，都会让人误判「修了没用」）

1. **补抓会覆盖已注入的种子**：`capture-all` 的 `cpSync(files)` 用新抓的 HTML 覆盖旧的，登录态种子被冲掉 → 回放显示「未登录」。补抓后必须重跑 `inject-auth-seed.mjs` 遍历所有 HTML。
2. **portless 自己起 serve 实例**：`preview/register.mjs --start` 用 `portless <site> node serve.mjs` 起的实例，**不是**你手动 `PORT=8790 node archive/serve.mjs` 那个。改完 serve.mjs 只重启自己的端口 → portless 域名下行为不变（表现为「改了没生效」）。正确做法：`taskkill //PID <portless art-test 的 PID> //T` 后重跑 `register.mjs --site <site> --start`。
3. **`isRoot` 兜底掩盖问题**：serve 对根路径兜底返回「第一个 text/html 条目」，所以根路径**看起来能打开**（200），但 API 相对路径/base path 全错，排查时要看 `pathname` 而不是看页面是否 200。

## 排查顺序（下次照这个走）

1. 复现用户 URL → 抓 `pageerror` + >=400 响应 → **JS 错误信息直接指出是「渲染树崩」还是「数据空」**
2. 有 `undefined.length` 这类 TypeError → 先查**该页面触发的 API 在归档里是否存在**（缺 → 补抓 view）
3. API 存在但状态码不对 → 查 serve 是否 v1（5xx 改写）→ 升 v2
4. 页面能在 `/base/` 下正常但根路径崩 → 加 302
5. 修完必须：重注入种子 → 重启 **portless 的**实例 → 用 portless 域名复测（不要只测 localhost:端口）
