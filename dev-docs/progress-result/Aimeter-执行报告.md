# Aimeter-执行报告（aimeter.xk-devops.com 复刻）

- 执行日期：2026-12-07
- 目标站点：https://aimeter.xk-devops.com/ （「边锋智网」LLM Gateway Ops Console，Vue3 + Vite SPA）
- 登录方式：人工登录（OAuth 跳转 + 密码表单，cookie session + localStorage token 双载体）
- 归档位置：`workspace/aimeter/archive-aimeter/`（8.3MB，gitignored）
- 回放地址：`https://aimeter.localhost/access/unified-entry`（portless 已登记）

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | 157 条 |
| API | 40 个（37×200 + 3×403 真站权限限制） |
| HTML | 52 个（50 个路由页面） |
| 路由覆盖 | 50 条路由（14 用户前台 + 36 admin），**审计缺失 0** |
| 跨域依赖 | 无（单域站点） |
| 登录态种子 | localStorage 4 键（`access_token`/`refresh_token`/`save_user`/`dept_status`）+ session cookie |

## 站点特征（与前几站对比）

| 项 | aimeter | 对比 |
|---|---|---|
| 框架 | Vue3 + Vue Router | art-test 是 React |
| 部署路径 | 根路径 `/` | art-test 在 `/art-test/` 子路径（需 302 补丁，本站不需要） |
| 路由形态 | 真 pathname（53 条，`/admin/*` 占 38） | 从打包 JS 的 `path:"..."` 直接提取 |
| API 基址 | `/api/v1` | 探测时 `/api/*` 全 404，实际带 v1 |
| 鉴权 | `Authorization: Bearer <localStorage.access_token>` + session cookie | localStorage token 必须注入种子 |
| 数据敏感性 | **高**：强依赖日期的 dashboard | 见下节冻结时钟坑 |

## 执行过程

1. **探测**：首页 472B SPA shell → 主 JS 1.7MB → 提取 53 条 `path:"..."` 路由；`/api/*` 全 404，实际基址 `/api/v1`（从登录后网络请求确认）。
2. **人工登录**：`manual-login.mjs --url .../login` → 用户完成登录 → 保存 `auth.json`（session cookie + 4 个 localStorage 键）。登录后落地 `/access/unified-entry`（不是 `/`）。
3. **入口抓取**：`uiforge-archive --explore --storage-state auth.json` → 31 条 / 10 API。
4. **全路由抓取**：50 条路由分 4 片并行 `capture-all.mjs` → 合并后 156 条 / 40 API / 52 HTML，审计缺失 0。
5. **403 核对**：`/api/v1/models`、`/providers`、`/model-status-logs` 三条 403，用 Bearer token 实测真站同样 403（`{"code":"org.forbidden","message":"权限不足，当前操作需要更高级别"}`）→ 属真站权限限制，归档忠实记录。
6. **serve v2 升级**：保留原始 5xx，未命中 599 + unmatched 落盘。
7. **种子注入**：50 个 HTML 全部注入 localStorage 4 键。
8. **补采 `/auth/refresh`**：抓取时 token 新鲜未触发，回放时 SPA 主动刷新 → 未命中。手动 curl 真站拿 200 响应，按 `#sha256(body).slice(0,12)` 计算 key 登记（bodyHash `#4bc63ca466e5` 与 unmatched 记录完全吻合）。
9. **冻结时钟修正（关键）**：回放 `/my/usage` 全部 599。根因是 serve 注入的冻结时钟 `1751328000000` = **2025-07-01**，SPA 据此算出「本周」= `2025-06-25~2025-07-01`，与归档（抓取日 `2026-12-01~12-07`）不匹配。改注入时钟为抓取时刻 `1796644800000`（2026-12-07T12:00Z）+ 重启 portless 实例 → 未命中 0。

## 验证结果

| 页面 | 回放 | 真站 | 判定 |
|---|---|---|---|
| /access/unified-entry | 1230 | 1231 | 一致 |
| /keys | 270 | 270 | 一致 |
| /my/usage | 712 | 708 | 一致（修时钟后从 686 提升） |
| /my/quota | 410 | 410 | 一致 |
| /approvals | 294 | 294 | 一致 |
| /manual | 35 | 35 | 一致 |
| /my/budget | 488 | 443 | 差 45（预算消耗实时变化） |
| /announcements | 522 | 540 | 差 18（公告/相对时间） |
| /model-square | 18364 | 18950 | 差 586（**模型数 91 vs 91 完全一致**，差异全是实时性能指标 tok/s、延迟、可用率） |

交互验证：点「用量统计」→ `/my/usage`（712 字符）、点「API Key」→ `/keys`（270 字符）均正常；**0 JS 错误、0 异常响应**（修复前 `/auth/refresh` 599 与 `/my/usage` 599 均已消除）。

## 镜像定制（2026-12-07）

用户要求把界面上的公司名「边锋智网」改为「XX网关」。该名称来自 `/api/v1/settings/public` 的 `site_name` 字段（不是硬编码在 HTML 里），已批量替换归档内 9 个文件：

| 文件 | 原值 | 现值 |
|---|---|---|
| `api/v1/settings/public.json` | `site_name: 边锋智网` | `XX网关`（侧边栏标题/页面文案数据源） |
| `assets/LoginPage-*.js` | `智联边锋` / `alt="边锋网络"` | `XX网关创领未来` / `alt="XX网关"` |
| `assets/index-*.js` | `supplier_name:"边锋"` | `XX网关` |
| `assets/ManualPage-*.js` | 「欢迎登录边锋网络」等 | 「欢迎登录XX网关」 |
| `api/v1/usage/options.json` | 「边锋私有化部署」「边锋学堂」等 | 「XX网关私有化部署」「XX学堂」 |
| `api/v1/groups/*.json`、`health/performance`、`public/channel-monitors.json` | 渠道/组描述里的「边锋」 | 「XX网关」 |

替换顺序（避免子串错乱）：`边锋智网→XX网关` → `边锋私有化部署→XX网关私有化部署` → `智联边锋→XX网关` → `边锋网络→XX网关` → `边锋学堂→XX学堂` → 剩余 `边锋→XX`；最后把单独的 `supplier_name:"XX"` 补成 `"XX网关"`。

验证：侧边栏 `.sidebar-title` = `XX网关`；6 个页面（首页/keys/usage/model-square/login/manual）均无「边锋」残留；改动的 6 个 JSON 文件解析全部合法。

> 镜像定制要点：serve 每次请求读最新文件，改 `files/` 下文本即生效，无需重启；但 JS/CSS 文件名带 hash 不变，浏览器可能缓存，验收要强制 reload。

## 个人信息脱敏（2026-12-07）

用户要求移除界面上的个人信息（`<span class="user-name">张奇95</span>`）。实际清理范围比一个 span 大得多：

| 信息 | 出现位置 | 新值 |
|---|---|---|
| `name` 张奇95 | 70 个文件（HTML 种子 + 所有 API JSON + 消费明细记录） | 演示用户 |
| `email` / `passport` | `/api/v1/me`、token payload、种子 | demo@example.com / demo |
| `user_id` a2bf7f0e-... | 同上 + 审批/申请记录引用 | 00000000-0000-0000-0000-000000000001 |
| `dept_id` / `dept_name` | me、token、seed | ...0002 / 演示部门 |
| `studio_id` / `studio_name` | token payload | ...0003 / 演示工作室 |

**关键：JWT 里也编码了全部个人信息**（`access_token`/`refresh_token` 的 payload 含 name/email/passport/user_id/dept/studio）。处理方式：解码 payload → 替换为演示值 → 用 `base64url` 重新拼回，签名位用 `REPLAY_DEMO_SIGNATURE` 占位（前端不校验签名，只读 exp/role）。

做法：写一次性脚本按固定映射全局替换（长串优先：user_id/dept_id/studio_id → name → email → passport → 部门名），同步更新 `auth.json`/`ls-dump.json` 与归档内 154 个文本文件中的 70 个，最后重新注入种子。

验证：全归档对 `张奇95 / zhangqi95 / a2bf7f0e / 377A16DD / dac1a27e / T-Lab / AI-Lab` **零残留**；浏览器 localStorage 与 `access_token` payload 均为演示值；页面源码无泄露；5 个页面渲染正常（1229/269/711/18365 字符），0 JS 错误。

### 附带修复：`/manual` 的 403 页覆盖了首页

脱敏过程中发现 `files/index.html` 内容是 nginx 的 `403 Forbidden`——`GET /manual`（真站 301 → 403）的条目 `file` 被归档分配成 `aimeter.xk-devops.com/index.html`，把首页顶掉了（「非扩展名路由覆盖 index.html」坑，与 uiforge-archive-redirect-overwrites-index-html.md 同族）。

修复：从真站 `curl` 回首页（472B SPA shell）覆写 → 把 `/manual` 条目 file 改指 `manual/index.html`、status 改 403 → 重注入种子 → 重启 portless。修复后根路径 `/` 文本 1229（正常首页，不再是 403 页）。

## 局限与遗留

- **admin 视图 36 条路由**：当前账号为普通用户（`is_admin` 相关角色不足），admin API 返 403、页面显示权限提示；归档记录了真站的 403 行为，如需 admin 视角需管理员账号重抓。
- **`/model-square` 实时性能数据**（`health/performance?window=24h`、`health-check/group-timeline`）：每次请求都变的探测数值，回放为抓取瞬间快照，属预期差异。
- **预算/用量为抓取时刻快照**：`/api/v1/my/budget`、`/my/usage` 随账号实际使用变化，回放显示抓取时数据。
- **refresh_token 一次性**：补采时该 refresh_token 已被消耗（真站 401），归档里登记的是消耗前拿到的 200 响应；若回放中再次刷新可能走 401 分支（不影响已渲染页面）。

## 经验

- dev-docs/experience/uiforge-frozen-clock-breaks-date-range-queries.md — **serve 冻结时钟会让 dashboard 的日期区间查询全部未命中**（本次核心坑），含修复与「抓完 dashboard 站先核对 from/to」的检查法
- dev-docs/experience/uiforge-replay-blank-page-three-root-causes.md — 5xx 降级/根路径/base path 三连坑（本站验证了 serve v2 的价值）
