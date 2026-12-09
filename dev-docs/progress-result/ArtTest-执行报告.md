# ArtTest-执行报告（external.xk-devops.com/art-test/ 复刻）

- 执行日期：2026-12-07
- 目标站点：https://external.xk-devops.com/art-test/ （ArtFlow UI 演示站，React+vite SPA）
- 登录方式：**OAuth 专用**（`password_login_allowed: false`）→ 人工登录
- 归档位置：`workspace/art-test/archive-art-test/`（14MB，gitignored）
- 回放地址：`https://art-test.localhost/art-test/`（portless 已登记）；本机 `http://localhost:8790/art-test/`

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | 72 条（含 24 个 API：23 个 200 + 1 个 500 真站后端 bug） |
| HTML | 23 个（16 个合法 `?view=` 视图 + 变体） |
| 路由审计 | **缺失 0** |
| 跨域依赖 | 无（单域站点，全部资源同源） |
| 登录态种子 | 已注入 15 个 HTML 的 localStorage（`art_auth_token` 等 8 键） |

## 探测发现

| 项 | 结论 |
|---|---|
| 站点形态 | React + vite SPA，`<title>ArtFlow UI 演示（无登录）</title>` 仅为标题；**实际 API 全部需鉴权** |
| API 基址 | `https://external.xk-devops.com/art-test/api` |
| 鉴权方式 | `Authorization: Bearer <token>`，token 存 **localStorage `art_auth_token`**（非 cookie） |
| 登录方式 | OAuth（oauth.daqunchat.net），`password_login_allowed: false`，密码登录端点 403 |
| 路由形态 | **query 参数路由**：`/art-test/?view=<home\|ai_tools\|asset_hub\|video_gen\|model\|model_hub\|gallery\|ref_gallery\|studio\|tasks\|cost_dashboard\|monitor_dashboard…>`（13 个 view 常量，从打包 JS 提取） |
| 资源域 | 全部同源 external.xk-devops.com（无 CDN 跨域，复刻天然自包含） |

## 执行过程

1. **探测**：首页 HTML 仅 770 字节（SPA shell）→ 主 JS 1MB → 提取 API 端点 123 个、view 常量 13 个；`/art-test/api/auth/me` 无 token 返 401「Missing token」确认登录墙。
2. **人工登录**：`manual-login.mjs --url https://external.xk-devops.com/art-test/` → 用户在有头浏览器完成 OAuth → `echo ok > save-state.txt` → 保存 `auth.json`；`ls-dump.json` 确认 token 在 localStorage。
3. **token 校验**：带 Bearer 探测 `/auth/me`（用户 id 326）、`/artflow/assets/tree`、`/projects` 全部 200。
4. **入口抓取**：`uiforge-archive --explore --storage-state auth.json` → 18 条、9 个 API 全 200。
5. **视图枚举补采**：从打包 JS 提取 13 个 view 常量，`capture-all.mjs` 逐 view 抓取（`?view=xxx`）→ 合并后 51 条 / 17 个 API。
6. **种子注入**：该站登录态在 localStorage，对全部 15 个 HTML 跑 `inject-auth-seed.mjs`（8 个键），回放才能保持登录。
7. **交互补采尝试**：自动遍历 12 个 view 的可点元素（排除生成/提交类），仅 +2 条 —— 各视图数据首轮已抓全，更深层需 admin 权限或真实生成额度，主动止步（不消耗用户额度）。

## 验证结果

| 检查项 | 结果 |
|---|---|
| 渲染 | ✓ root HTML 22.9KB，导航完整（首页/AI 工具/资产管理/视频生成/模型管理） |
| 登录态 | ✓ 回放 `localStorage.art_auth_token` 存在，显示「退出」而非登录入口 |
| **数据对齐（关键）** | ✓ **真站 vs 回放文本量逐项完全一致**：home 448/448、ai_tools 418/418、asset_hub 210/210、video_gen 687/687 |
| 交互 | ✓ 点「AI 工具」→ `?view=ai_tools`（418 字符）；点「资产管理」→ `?view=asset_hub`（210 字符） |
| 控制台 | ✓ 0 条 JS 错误 |
| 回放未命中 | ✓ 0 条 204 |
| 路由审计 | ✓ 缺失 0 |

## 二轮修复（用户反馈：video_analysis 白屏且无法返回）

用户反馈后定位到**三个独立缺陷叠加**（详见 dev-docs/experience/uiforge-replay-blank-page-three-root-causes.md）：

1. **漏抓 8 个 view**：合法 view 全集是打包 JS 里的 `L1` 数组（16 个），首轮只抓了菜单里可见的 13 个，漏掉 `video_analysis` / `remove_bg` / `dinov3` / `leaderboard` / `admin-panel` / `product` / `user_eval` / `explore`（藏在侧边栏「工具」折叠组）→ 补抓 8 个 URL，条目 51 → 72。
2. **serve v1 把 5xx 降级成 200**：真站 `/api/video-script/jobs` 返回 500，前端 axios catch 优雅降级；回放拿到 200 + 纯文本 → JSON 解析后 `undefined.length` → React 渲染树崩 → **白屏且点不动任何导航**。修：`upgrade-replay-serve.mjs` 升 v2（保留原始 5xx）。
3. **根路径进入 SPA base path 错位**：用户 URL 是 `https://art-test.localhost/?view=video_analysis`（丢 `/art-test/`），SPA 内部 pathname 解析崩。修：serve 里对根路径按 `startNorm` base path 302（保留 query）。

另修两个配套坑：补抓覆盖导致 localStorage 种子被冲掉（重注入 23 个 HTML）；portless 会自己起 serve 实例（改 serve.mjs 后必须重启 portless 路由，只重启自己的端口无效）。

**修复后验证**：入口 `/?view=video_analysis` → 302 → `/art-test/?view=video_analysis` → 324 字符（含「视频脚本分析」）；展开「工具」可点「视频分析」；首页 448 / AI 工具 418 / 资产管理 210 / 视频生成 687 全部可切换，0 JS 错误。

## 局限与遗留

- **API 覆盖 24/123**：JS 里 123 个端点字符串，未覆盖的主要是 `/admin/*`（当前账号 `is_admin: false`，403）、`/analytics/*` 深度报表（admin 视图）、AI 工具真实生成链路（`/ai-tools/process` 等会消耗额度，主动未触发）、以及 POST 写操作。
- **`/video-script/jobs` 真站本就是 500**（后端 bug）——回放已保留 500 状态码，前端走 catch 降级，表现与真站一致（324 字符）。
- 该账号为新账号（刚注册），素材/项目/任务数据本身为空 —— 所以回放数据面与真站一致是「空态一致」，不代表有数据时也一致。若后续账号有素材数据，需重抓。
- OAuth token 有有效期；回放不受影响（token 是采集瞬间快照已注入种子），但重新抓取前需重新登录。
- 生成类功能（文生图/视频）回放只能到表单态，无法真实产出（原站也要真算力）。

## 经验

- 本站与 pogglo 的关键差异：**单域无跨域**、**localStorage 而非 cookie 鉴权**（必须注入种子）、**query 参数路由而非 pathname**（`fill-routes` 的 href 解析不适用，改从打包 JS 提取 view 常量再逐 URL 抓）。
- `capture-all.mjs` 不能在两个进程里同时跑同一 `--out`（`.parts` 目录内 `rmSync` 会互相清掉，末尾读 `parts/0/index.json` 崩），串行或分片独立目录。
