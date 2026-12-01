---
name: uiforge-site-clone
version: 1.9.0
display_name: 网站复刻抓取
display_name_en: UIForge Site Clone
description: >
  Capture a live website into a self-contained, offline-replayable UIForge
  archive (including pages behind a login), then verify the offline replay
  renders and interacts like the original. Use when the user wants to clone,
  capture, mirror, or replicate a website for offline replay or rebuild
  study (keywords: 复刻, 克隆, 抓取, 镜像网站, 离线回放), or when an existing
  UIForge replay shows a blank page, a login redirect, or broken rendering.
description_zh: >-
  用 UIForge 把目标网站（含需要登录的页面）捕获为自包含、可离线回放的 Archive，
  并在真实浏览器里验证回放的渲染与交互。适用场景：用户要求复刻、克隆、镜像、
  抓取某个网站用于离线回放或重建研究；或已有回放出现白屏、跳转登录页、渲染
  异常需要排查修复。
description_en: >-
  Capture a live website (including login-gated pages) into a self-contained,
  offline-replayable UIForge archive, and verify the offline replay renders
  and interacts like the original in a real browser. Use when the user asks
  to clone, capture, mirror, or replicate a website for offline replay or
  rebuild study, or when an existing replay shows a blank page, a login
  redirect, or broken rendering.
---

# 网站复刻抓取（uiforge-site-clone）

用 UIForge（`thirdparties/UIForge`，只读 submodule）把目标网站捕获为自包含、可离线回放的 Archive：原站真实 JS + 全部网络响应离线重放，登录站注入种子保持登录态。捕获后起本地回放服务器，在真实浏览器里验证渲染与交互。

## 触发条件（硬性）

**用户说「复刻 / 克隆 / 镜像 / 抓取」某个网站时，必须走本 skill，不得手搓其它方案**（2026-11-29 用户明确要求）。本 skill 在项目 `.claude/skills/` 下，skill_search 可能索引不到——搜不到时直接读本目录 SKILL.md 与 references/clone-flow.md 按流程执行，并检查用户意图里是否隐含登录需求（要凭据先问）。

## When to Use

- 用户要求「复刻 / 克隆 / 镜像 / 抓取」某个网站，用于离线回放或重建研究
- 已有 UIForge 归档回放时出现白屏、跳转登录页、渲染异常，需要排查修复

## Capability Boundary

- 只做 **Archive 捕获 + 回放验证**。不做 Restore（可编辑 React 还原）、不做 Freeze（像素冻结）——用户需要时提示单独执行对应 UIForge 工具链
- 不修改 `thirdparties/` 下任何子模块源码
- **登录墙必须停**：目标站需要登录时，立即停下向用户询问账号密码，等用户提供后才能继续；不得猜测凭据，memory/文档中的旧凭据也必须先向用户确认沿用
- 凭据（`credentials.json` / `auth.json`）与抓取产物（`archive-*/`）一律 gitignore，不入库、不写进文档、不内嵌进脚本源码
- 不执行「杀全部 node 进程」类命令；回放服务器占用端口/目录时按 PID 单独处理

## Workspace 布局

每站一个独立目录，共享依赖放 `common/`：

```text
workspace/
├── common/                  # 跨站点共享：package.json + node_modules（playwright）
└── <站点名>/                # 每站独立目录，所有命令在本目录内执行
    ├── credentials.json     # 该站登录凭据（gitignored）
    ├── auth.json            # storageState（gitignored）
    └── archive-<站点名>/    # 抓取产物（gitignored）
```

自有脚本从 `cwd/../common` 解析 playwright；UIForge 工具需 `NODE_PATH` 指向 `common`（见速查命令）。

## Inputs

| 输入 | 必填 | 说明 |
|---|---|---|
| 目标 URL | 是 | 登录站填登录后入口页地址；公开站填页面地址 |
| 站点目录名 | 是 | `workspace/<站点名>/`，kebab-case |
| 凭据 | 登录站必填 | 检测到登录墙时**停下向用户索要**，写入 `workspace/<站点名>/credentials.json`（gitignored） |
| 归档目录 | 否 | 默认 `workspace/<站点名>/archive-<站点名>/` |

## Main Workflow

完整分步流程（环境准备 → 探测 → 登录捕获 → 抓取 → 回放 → 白屏修复 → 交互验证）见 [references/clone-flow.md](references/clone-flow.md)。速查（均在 `workspace/<站点名>/` 下执行，`<common-abs>` 为 common 目录的绝对路径）：

```bash
# 登录站：先停下向用户索要账号密码，写入 ./credentials.json 后再执行
node ../../.claude/skills/uiforge-site-clone/scripts/login-capture.mjs --url <登录后入口页URL>

# 自动登录走不通时（短信验证码 / 扫码 / 滑块 / 用户名被前端格式校验拦住）：让用户自己登
# nohup 后台跑；用户说「登录成功了」后 echo ok > save-state.txt，脚本即保存 auth.json
nohup node ../../.claude/skills/uiforge-site-clone/scripts/manual-login.mjs --url <登录页URL> > manual-login.log 2>&1 &
# ...用户手动登录完...
echo ok > save-state.txt   # 触发保存；也可以让用户直接关窗口（关闭时自动保存）

# 带登录态 + 交互预热抓取（NODE_PATH 让 UIForge 工具找到 common 里的 playwright）
NODE_PATH="<common-abs>" node ../../thirdparties/UIForge/tools/uiforge-archive.mjs <URL> --out-dir ./archive-<站点名> --explore --storage-state ./auth.json

# 【必做】路由完整性闭环：审计缺口 → 并行补抓 → 合并（剔 301 撞车）→ 全量重注入种子 → 再审计
# 不跑这步就等于「只抓了入口页」，其它路由回放全是 204 空白（用户视角 = 没复刻）
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --state ./auth.json --concurrency 4 [--sitemap] [--max-rounds 6]
#   --sitemap：把 /sitemap.xml 的 <loc> 当目标全集（内容/博客/工具站必加，一轮打到 0 缺口）
#   跑完看最后一行：缺失 0 才算完；>0 时第二轮会继续（新页面会诞生新链接）

# 起离线回放（打印 http://localhost:8787）
cd archive-<站点名> && node serve.mjs

# 用默认浏览器打开回放页（git-bash 写法；cmd 内去掉 cmd //c 前缀）
cmd //c start "" http://localhost:8787/console/console.html

# 仅当回放白屏且 network 出现 GET /login.html 失败时：注入 localStorage 登录态种子
cd .. && node ../../.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs --auth ./auth.json --files ./archive-<站点名>/files --entry <入口页相对路径，如 console/console.html>

# cookie / sessionStorage 站点（如 saucedemo）用通用种子注入
node ../../.claude/skills/uiforge-site-clone/scripts/inject-session-seed.mjs --files ./archive-<站点名>/files --entry <入口页> --cookie "session-username=demo"

# 收尾必做：登记到预览页 + 拿到稳定的 portless 域名（幂等，可反复执行）
node ../../preview/register.mjs --site <站点名> --start
#   --start 立即用 portless 起回放；不带则只登记，之后在预览页点灰点卡片按需启动
#   批量补齐历史站点：node ../../preview/register.mjs --scan
```

## API 覆盖率审计与交互补采

自动探索覆盖不到多步导航/中文按钮才能到达的子视图（见 dev-docs/experience/uiforge-explore-misses-interaction-gated-views.md），需要补采 + 审计闭环（设计方案见 dev-docs/design/2026-11-28-api-capture-audit-mvp.md）：

```bash
# 交互补采：有头浏览器里人工操作目标功能，回终端按 Enter 结束录制，自动合并进归档
# （要求终端 TTY；无 reqBody 的旧归档条目不会被覆盖错乱，key 含请求体指纹）
node ./capture-steps.mjs --out ./archive-<站点名> --state ./auth.json \
  --url <登录后入口页URL> --interactive

# 丢弃/失败会落盘 capture-failures.jsonl，不再静默

# 审计：端点清点、异常状态、变体冲突、POST 缺请求体、文件缺失、丢弃统计、回放未命中
node ../../.claude/skills/uiforge-site-clone/scripts/api-coverage-audit.mjs \
  --archive ./archive-<站点名> [--extra <补采归档>/index.json]
# 输出 api-coverage-report.md；判读顺序：先看 401/404（登录态）→ 变体冲突（覆盖历史）→ POST 缺请求体（旧格式）→ 回放未命中（补采任务）

# 回放升级（serve v2.3）：同签名多响应 FIFO、query 排序归一化、歧义拒绝（多候返回 599）、
# 原始 5xx 保留、截断请求体不指纹；未命中 599/204 可配 + unmatched-requests.jsonl（写入归档，v1 备份为 serve.mjs.orig，重启生效）
node ../../.claude/skills/uiforge-site-clone/scripts/upgrade-replay-serve.mjs --archive ./archive-<站点名>
# 回放期缺失/歧义/变体回退实时落盘 unmatched-requests.jsonl，重跑审计即进报告
```

## Error Policy

- **登录墙**：停下向用户索要账号密码（含 memory 中已有旧凭据的情况，需用户确认沿用），拿到后写入站点目录的 `credentials.json` 再继续；禁止自行尝试凭据
- 回放白屏 + network 有 `GET /login.html` 失败 → 登录态在 localStorage、回放 origin 没有，按 clone-flow.md 第 6 步注入种子
- `Playwright not found` → 确认 playwright 装在 `workspace/common/`；自有脚本自动解析 `cwd/../common`，UIForge 工具需 `NODE_PATH` 指向 common 绝对路径（git-bash 用 `cygpath -w`）
- **chromium build 不存在 / install 下载超时** → 不要硬下载：先 `ls ~/Library/Caches/ms-playwright/` 看已有 build，按 clone-flow.md 第 0 步的版本映射把 playwright 锁到命中缓存的版本（映射实测见 dev-docs/experience/playwright-version-chromium-cache-mismatch.md）
- **login-capture 在 SPA 上失败**（networkidle 超时 / 点了隐藏按钮 / 密码框判定误报）→ v1.4 脚本已修；仍失败时写站点本地变体（domcontentloaded + 等选择器 + 点表单 submit + cookie 判据），参照 workspace/yuzou-workbench/login-capture-local.mjs（经验见 dev-docs/experience/better-auth-spa-login-automation.md）
- **会话 TTL 很短的登录站**（better-auth 等，约 15~25 分钟）→ 批量抓一半会静默跳登录页（归档里反复出现 `/login` 条目）：每个 URL 前重新登录，模板见 `workspace/yuzou-workbench/recapture-all.mjs`；或 `fill-routes.mjs --batch 8 --relogin "node login-capture-local.mjs"`。经验见 dev-docs/experience/short-lived-session-relogin-and-iframe-text.md
- **iframe 视图判空白**：`/ops-tools` 这类父页只有导航，内容在 `*-frame?embed=1`；验收要把 `page.frames()` 的正文合计后再跟真站比，只看父页 innerText 会误判
- **用户反馈「某些链接没复刻 / 页面空白」** → 不是渲染问题，是这些路由没进归档（回放服务器对清单外 URL 返 204）：跑 `scripts/audit-route-coverage.mjs` 列出缺口 → 补抓 → 重注入种子 + 重启 serve。实战（picwish）：5 页 → 59 → sitemap 全集 294，7 轮后 367 页 HTML / 8600 条响应、审计缺失 0；同时注意「登录态下 `/` 会跳工作台，营销首页的链接要单独解析 HTML 才看得到」
- **凭据被前端格式校验挡住 / 站点只收短信验证码或扫码** → 不要在用户名 vs 手机号之间反复试：先用 `curl` 探后端登录接口（如 `POST /base/passport/v2/login/{telephone,email}` + `GET .../validates?...`）确认账号是否存在，再改走 `scripts/manual-login.mjs` 人工登录（open browser → 用户自己填 → `echo ok > save-state.txt` 保存）。佐糖实战：用户名登录不存在，见 dev-docs/experience/uiforge-username-login-not-supported-manual-login.md
- **审计异常状态（>=400）逐条用「登录态浏览器 fetch」与真站比对**（旧 curl cookie 会话可能已轮换，不能当基准）；确属采集污染的条目：登录态取真实 body → 覆写 files/ 文件 + 改 index.json entry status → **重启 serve.mjs**（index.json 启动时载入内存，不重启不生效），见 dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md
- `Cannot find module .../UIForge/tools/...` → UIForge submodule 未初始化：`git submodule update --init --recursive thirdparties/UIForge`
- 登录后抓取响应数明显偏少 → token 可能过期，重跑 `login-capture.mjs` 刷新 `auth.json`
- 完成标准：`fill-routes.mjs` 跑出**缺失路由 0**（否则等于没复刻全站）；已用 `preview/register.mjs --site <站点名> --start` 登记并在 `https://<站点名>.localhost<入口>` 验证可打开；起回放后用默认浏览器打开页面给用户看；真实浏览器验证渲染正常 + 至少一个页内交互可用（参照 `docs/testing.md` 冒烟清单），并汇报响应数、交互验证结果与局限。bishuxiezuo 归档可直接运行仓库根 `open.bat` 快速启动并打开

## 多 URL 合并抓取（SPA 多路由站推荐）

**默认用 `fill-routes.mjs` 把路由闭环跑完**（审计→补抓→合并→重注入→再审计，反复直到缺失 0）：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --state ./auth.json --concurrency 4 --sitemap
```

- 原理：解析归档里**所有** HTML 的站内 `href`（含登录后 `/` 会跳走、所以从没被浏览过的营销首页）+ 可选 sitemap 全集，把缺的路由分片并行抓回来
- 单 URL 约 1 分钟，4 并发；合并时自动丢弃「301 跳转页撞车」条目（防覆盖 index.html），并重注入登录态种子
- 只需知道缺口就够时：`node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点名>`

需要**手工指定**抓哪些页面时（精选页面 / 排除博客），才用 capture-all：

单页 shell 多路由的 SPA 用 capture-all.mjs 逐 URL 抓取后自动合并（模板拷自 workspace/bishuxiezuo/，yuzou 实战见 examples/yuzou-workbench-example.md）：

```bash
# 先枚举站内路由（尤其 SPA 壳 + 静态多路由站）：只抓入口页会让其它路由回放 204 空白
node ../../.claude/skills/uiforge-site-clone/scripts/collect-site-urls.mjs \
  --start https://site/ --start https://site/create --state ./auth.json --hover 全部工具 --out urls.txt

# urls.txt 每行一个 URL（含所有 *-frame?embed=1 之类 iframe 路由与落地页）
nohup env NODE_PATH="<common-abs>" node capture-all.mjs --out ./archive-<站点名> --state ./auth.json \
  $(sed 's/^/ --url /' urls.txt | tr -d '\n') > capture.log 2>&1 &
# 每 URL 约 1 分钟，定期 tail capture.log 看 [n/N] 进度；结束后自动合并为单一 index.json

# 路由多（50+）时分片并行：每片单独 --out ./archive-<站点>-partN，跑完用 merge-archives.mjs 并回主归档
# （scripts/merge-archives.mjs；4 片 50 URL 约 15 分钟）
node merge-archives.mjs ./archive-<站点> ./archive-<站点>-part1 ./archive-<站点>-part2 ...
```

> 合并/补采后必须对 **所有** `files/<域名>/**/*.html` 重跑 `inject-auth-seed.mjs`，并 **重启回放服务器**（index.json 启动时一次性载入内存）。
>
> **合并后必查首页标题**：301/JS 跳转路由会被存成 `index.html` 覆盖首页（经验见 dev-docs/experience/uiforge-archive-redirect-overwrites-index-html.md）；发现被覆盖就剔除指错条目、从真站 `curl` 回首页 HTML 再重注入。
>
> **闭环校验（必做）**：`node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点>` —— 它解析归档里全部 HTML 的站内 `href`，列出「页面里引用了但没抓到」的路由（退出码 2）。**页面链接会逐轮长出新路由（博客/API 文档类站尤甚），跑到 missing=0 为止**；反复下不去时改用 `sitemap.xml` 的 `<loc>` 列表当全集一次性抓完。

## References

- [references/clone-flow.md](references/clone-flow.md) — 完整执行流程与排错
- [references/workflow-mermaid.md](references/workflow-mermaid.md) — 全流程 mermaid 图（主流程 + 登录判定 + 审计速查）
- dev-docs/design/2026-11-28-api-capture-audit-mvp.md — API 补采与覆盖率审计三期设计
- dev-docs/experience/playwright-version-chromium-cache-mismatch.md — playwright 版本↔chromium build 映射与锁版本
- dev-docs/experience/better-auth-spa-login-automation.md — better-auth SPA 登录自动化三坑
- dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md — 采集瞬间鉴权异常污染归档的审计比对与修补
- [examples/bishuxiezuo-example.md](examples/bishuxiezuo-example.md) — 一次真实执行的完整参数与结果记录
- [examples/yuzou-workbench-example.md](examples/yuzou-workbench-example.md) — 多 URL 合并抓取 + iframe 路由站实战
