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

用 UIForge（`thirdparties/UIForge`，**自有 fork，可修改**）把目标网站捕获为自包含、可离线回放的 Archive：原站真实 JS + 全部网络响应离线重放，登录站注入种子保持登录态。捕获后起本地回放服务器，在真实浏览器里验证渲染与交互。

## 触发条件（硬性）

**用户说「复刻 / 克隆 / 镜像 / 抓取」某个网站时，必须走本 skill，不得手搓其它方案**（2026-11-29 用户明确要求）。本 skill 在项目 `.claude/skills/` 下，skill_search 可能索引不到——搜不到时直接读本目录 SKILL.md 与 references/clone-flow.md 按流程执行，并检查用户意图里是否隐含登录需求（见下条）。

**登录站硬性规则（已犯过多次，必须照做）**：需要登录的目标站，**一律走 ego-browser 手动登录**：`scripts/ego-login.mjs` 开 ego 空间 → 用户在 ego 窗口里自己登录 → `--finish` 接管校验并导出 `ls-dump.json`；登录态留在 ego profile 里，后续抓取一律加 `--ego`。**禁止用 Playwright 有头浏览器登录**（`login-capture.mjs` / `manual-login.mjs` 已硬拦截，运行即报错退出，除非显式设 `UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1` 且文档说明原因）。不得用其它浏览器工具或自写 Playwright persistent context 绕过。

## When to Use

- 用户要求「复刻 / 克隆 / 镜像 / 抓取」某个网站，用于离线回放或重建研究
- 已有 UIForge 归档回放时出现白屏、跳转登录页、渲染异常，需要排查修复

## Capability Boundary

- 只做 **Archive 捕获 + 回放验证**。不做 Restore（可编辑 React 还原）、不做 Freeze（像素冻结）——用户需要时提示单独执行对应 UIForge 工具链
- `thirdparties/UIForge` 是**本项目自有 fork（mickorz/UIForge），允许修改并 push 回该 fork**（规则见项目 CLAUDE.md「第三方参考项目」规则 2 例外）；改完同步 `thirdparties/REFERENCES.md` 的固定 commit。其余 `thirdparties/` 子模块（browser-bridge / portless / Agent-Reach / ego-lite / PrprprWarp）仍严格只读
- **登录墙必须停**：目标站需要登录时，立即停下告知用户，用 `scripts/ego-login.mjs` 在 ego 浏览器里打开登录页，由用户自己完成登录（凭据不落盘、不需要用户把密码发给 agent）；不得猜测凭据，memory/文档中的旧凭据也必须先向用户确认沿用。严禁改用 Playwright 有头浏览器登录
- 凭据（`credentials.json` / `auth.json`）与抓取产物（`archive-*/`、`.ego-login.json`、`login-state.json`、`ls-dump.json`）一律 gitignore，不入库、不写进文档、不内嵌进脚本源码
- 不执行「杀全部 node 进程」类命令；回放服务器占用端口/目录时按 PID 单独处理

## Workspace 布局

每站一个独立目录，共享依赖放 `common/`；**游戏站（游戏门户）统一放 `workspace-game/<站点名>/`**，其余站放 `workspace/<站点名>/`（两层目录深度一致，下方命令里的 `../../` 相对路径两边通用）：

```text
workspace/
├─ common/                  # 跨站点共享：package.json + node_modules（playwright）
└─ <站点名>/                # 非游戏站（每站独立目录，所有命令在本目录内执行）
    ├─ credentials.json     # 该站登录凭据（gitignored）
    ├─ auth.json            # storageState（gitignored）
    └─ archive-<站点名>/    # 抓取产物（gitignored）
workspace-game/
└─ <站点名>/                # 游戏站（游戏门户）统一目录（同上结构）
```

自有脚本从 `cwd/../common`（或仓库的 `workspace/common`）解析 playwright；UIForge 工具需 `NODE_PATH` 指向 `common`（见速查命令）。

## 并发配置：`config.json`

```json
{ "maxConcurrentEgoPages": 5, "cleanupEgoSpacesAfterCapture": true }
```

- `maxConcurrentEgoPages`：本机 ego-lite 能同时承载的页面/space 上限（默认 5；超过 CPU 吃不消）。`capture-shards.mjs` 的分片数、`fill-routes.mjs` 的默认并发都以它封顶；env `UIFORGE_MAX_EGO_PAGES` 可临时覆盖。
  - **实测 ego 稳定并发只有 3**（5 路会 2~3s 快速失败）——5 是「绝不允许超过」的硬天花板，不是推荐值，跑 ego 批量用 `--shards 3`。
  - `capture-shards.mjs` 开工前先 `listTaskSpaces()` 清场，之后每 10 页校一次页面总数，超上限就关最旧的残留 space；进程级锁防止两个脚本同时跑把页面数翻倍。经验见 dev-docs/experience/2026-12-10-ego-concurrency-limit-and-batch-hang.md。
- `cleanupEgoSpacesAfterCapture`：抓取结束后自动 `ego-cleanup.mjs` 关掉残留的 `uiforge-*` space（批量抓取被 Ctrl-C / timeout 掐断时 UIForge 的 `finish()` 跑不到，space 会留在后台吃 CPU）。

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/ego-cleanup.mjs [--dry-run] [--all-agent]   # 手动清残留
```

## Inputs

| 输入 | 必填 | 说明 |
|---|---|---|
| 目标 URL | 是 | 登录站填登录后入口页地址；公开站填页面地址 |
| 站点目录名 | 是 | `workspace/<站点名>/`，kebab-case |
| 凭据 | 否 | 登录站**不向用户索要密码**：用 `ego-login.mjs` 让用户在 ego 窗口里自己登录。确需留档时写 `workspace/<站点名>/credentials.json`（gitignored） |
| 归档目录 | 否 | 默认 `workspace/<站点名>/archive-<站点名>/` |

## Main Workflow

完整分步流程（环境准备 → 探测 → 登录捕获 → 抓取 → 回放 → 白屏修复 → 交互验证）见 [references/clone-flow.md](references/clone-flow.md)。速查（均在 `workspace/<站点名>/` 下执行，`<common-abs>` 为 common 目录的绝对路径）：

```bash
# 登录站（固定走 ego-browser，禁止 Playwright 有头浏览器）：
# 1) 开 ego 空间打开页面，控制权交给用户 → 用户自己在 ego 窗口里登录 → 回「登录好了」
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --url <登录后入口页URL>
# 2) 接管空间校验登录态（有可见密码框会警告）、导出 ls-dump.json、关闭空间
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --finish
#   已有交接中的 ego space 时：--finish --space-id <编号>
#   旧脚本 login-capture.mjs / manual-login.mjs 已硬拦截（Playwright 登录），不要用

# 大批量抓取（首页已抓完、清单已生成）：按 config 并发上限分片跑，完了自动合并 + 关 space
# ego 引擎务必加 --per-url --shards 3：UIForge 的 --ego 批量模式在部分站点第二个 URL 就卡死（exit 143），
# 且 ego 实测稳定并发只有 3（5 路会 2~3s 快速失败）。单 URL 模式有 ~8s 启动开销，实测 ~13s/页。
node ../../.claude/skills/uiforge-site-clone/scripts/capture-shards.mjs \
  --urls ./urls.txt --out-dir ./archive-<站点名> --ego --per-url --shards 3

# 登录后抓取：登录态在 ego profile，固定用 --ego（不需要 --storage-state/auth.json）
# NODE_PATH 让 UIForge 工具找到 common 里的 playwright
NODE_PATH="<common-abs>" node ../../thirdparties/UIForge/tools/uiforge-archive.mjs <URL> --out-dir ./archive-<站点名> --explore --ego
# 默认自动拦截广告/分析域（实测单页 18.3s → 7.6s，业务响应零损失）
#   --no-block           关闭拦截（某站业务依赖第三方域时）
#   --block '<pattern>'  自定义拦截名单（可多次）

# 【立即可视化——别等全部抓完】首页一抓完就起回放给用户看
# 一条命令：杀掉旧回放实例 → 用最新归档重新起 portless 路由 → **探测真实可访问性** → 打印 URL
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名> --open
#   成功会打印 `回放已刷新 → https://<站点名>.localhost/  (HTTP 200)`
#   失败会以非 0 退出并打印排查步骤 —— **绝不把没起来的 URL 报给用户**
#   注：Git Bash 下传 --entry / 必须加 MSYS_NO_PATHCONV=1，否则 / 会被转成 C:/Program Files/Git/

# 上面那条已经包含 preview/register.mjs --site <站点名> --start（首次登记也用它）
# 之后的补抓每完成一轮，再跑一次 reload-replay 刷新即可（serve 启动时把 index.json 载入内存，不重启看不到新页）：
#   node <skill>/scripts/reload-replay.mjs --site <站点名>        # 用户按 F5 就能看到新内容

# 【必做】路由完整性闭环：审计缺口 → 并行补抓 → 合并（剔 301 撞车）→ 全量重注入种子 → 再审计
# 不跑这步就等于「只抓了入口页」，其它路由回放全是 204 空白（用户视角 = 没复刻）
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --ego --concurrency 3 [--sitemap] [--max-rounds 6]
#   --ego：登录站必须加（补抓走 ego 浏览器、复用 profile 里的登录态；不加就是 Playwright 匿名抓，全是登录页）
#   --sitemap：把 /sitemap.xml 的 <loc> 当目标全集（内容/博客/工具站必加，一轮打到 0 缺口）
#   跑完看最后一行：缺失 0 才算完；>0 时第二轮会继续（新页面会诞生新链接）

# 起离线回放（如果已在「立即可视化」那步起过，这里只需刷新）
cd archive-<站点名> && node serve.mjs         # 手动起一个独立端口（默认 8787）用于本地调试
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名> --open   # 推荐：走 portless，稳定域名

# 用默认浏览器打开回放页（git-bash 写法；cmd 内去掉 cmd //c 前缀）
cmd //c start "" http://localhost:8787/console/console.html

# 仅当回放白屏且 network 出现 GET /login.html 失败时：注入 localStorage 登录态种子
cd .. && node ../../.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs --auth ./ls-dump.json --files ./archive-<站点名>/files --entry <入口页相对路径，如 console/console.html>
#   ls-dump.json 由 ego-login.mjs --finish 导出（旧站点若只有 auth.json 也可传）

# cookie / sessionStorage 站点（如 saucedemo）用通用种子注入
node ../../.claude/skills/uiforge-site-clone/scripts/inject-session-seed.mjs --files ./archive-<站点名>/files --entry <入口页> --cookie "session-username=demo"

# 【收尾必做】回放体检：全部已归档 HTML 路由逐条在真实浏览器里打开，自动抓 FAIL/WARN
node ../../.claude/skills/uiforge-site-clone/scripts/verify-replay.mjs \
  --archive ./archive-<站点名> [--base https://<站点名>.localhost] [--filter 子串] [--wait 3500]
#   判据：http-miss(599/204) / miss-json(整页 JSON) / error-ui(Something went wrong、couldn't load、Page not found)
#         / thin(正文<200字，空壳) / redirected(落点不对) / warn(子请求 599，多为遥测或预览媒体)
#   产出 ./replay-report.md；退出码 2 = 有 FAIL。补抓修完后重跑，FAIL 0 才算验收通过。

# 收尾必做：登记到预览页 + 拿到稳定的 portless 域名（幂等，可反复执行）
node ../../preview/register.mjs --site <站点名> --start
#   推荐直接用 reload-replay.mjs（它会先杀掉旧实例再起，避免多个进程抢端口）
#   批量补齐历史站点：node ../../preview/register.mjs --scan
```

## 批量站点（一次处理多个 URL，含统一登录）

一次传入多个站点 URL：先逐个在 ego 浏览器检查登录墙；**需要登录的站点会一次性在同一个 ego 空间打开多个登录页并 handOff**，用户在 ego 窗口一次性把所有登录做完；`--resume` 接管后导出各站 `ls-dump.json` 并逐站抓入口页。

```bash
# 1) 登录检测（有需登录的站点会打开多个登录页并退出码 4，等你去 ego 浏览器一次登完）
node ../../.claude/skills/uiforge-site-clone/scripts/batch-clone.mjs --urls ./sites.txt [--root workspace|workspace-game]
# 2) 登完后接管校验 + 抓各站入口页（自动建目录 archive-<site> + 可选 reload-replay）
node ../../.claude/skills/uiforge-site-clone/scripts/batch-clone.mjs --urls ./sites.txt --root workspace --resume
# 选项：--skip-login-check  --no-replay
```

`sites.txt` 每行一个站点：`https://example.com/` 或 `site-name https://example.com/`（目录名默认取域名第一段）。游戏站传 `--root workspace-game`（自动归「游戏站」分类）。完成后每个站点目录已含入口页归档，后续按常规流程逐站 `fill-routes` / `verify-replay` / 抓详情策略。

## 大站先搭骨架，验收后再补细节（>500 页必走）

**问题**：页面量一大（门户/聚合/内容站常见几千上万页），一次性抓全耗时数小时以上，中途无法交付、用户只能等，且比例极高的详情页往往根本不需要。

**规则**：sitemap 或清单 **超过 500 页**时，必须先做分级并只抓骨架，**停下来交给用户验收**，确认后再继续。

```bash
# 1) 分级：读 sitemap（含子 sitemap，按来源名分层）或已有清单，产出三层 URL + 报告
node ../../.claude/skills/uiforge-site-clone/scripts/plan-capture-tiers.mjs \
  --start https://site/ --out ./tiers --sample 3
#   --urls urls.txt        已有清单（无子 sitemap 信息，走结构启发式）
#   --max-skeleton 200     骨架页数上限（浅层单页超出的归详情，默认 200）
#   --keep-shallow         浅层单页全部保留在骨架
#   产出: urls-skeleton.txt / urls-theme.txt / urls-detail.txt + tier-report.md
```

分层依据（优先级从高到低）：**子 sitemap 名**（`main`/`categories`/`tags` → 骨架或主题；`games_1`/`posts_2` → 详情）→ **URL 深度**（≤1 视为骨架）→ **一级路径关键词**（`tags`/`categories`/`collections` → 主题）。

分阶段执行：

```bash
# 阶段 1：只抓骨架（通常几十到一两百页）
# 先抓入口页，然后**立刻**起回放让用户看到效果（不等骨架全部抓完）
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点> --open

# 批量骨架（分 2-3 片并行，每片独立 --out；ego 并发 ≤3）
node ../../thirdparties/UIForge/tools/uiforge-archive.mjs --urls urls-skeleton.txt --out-dir ./archive-<站点> --ego
# 分片时：--urls urls-part-N.txt --out-dir ./archive-<站点>-partN，完成后 fast-merge

# 骨架抓完后再刷一次，此时才把骨架交给用户验收
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点> --open
# → **停在验收点**：汇报「骨架 N 页已完成，覆盖 X 个栏目；站点共 Y 页，详情层 Z 页待定」

# 阶段 2（用户验收后）：主题层，每跑完一轮就 reload-replay 刷新，用户边看边等
node ../../thirdparties/UIForge/tools/uiforge-archive.mjs --urls urls-theme.txt --out-dir ./archive-<站点> --ego
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点>

# 阶段 3（用户明确要求时才做）：详情层，先问要哪些前缀/多少页
```

> **持续可见原则**：任何批量抓取都应该「跑一段 → reload-replay → 用户能看到进展」循环，不要闷头抓完再展示。批量模式自带 `.ego-done` 续抓，中途 Ctrl-C 不会丢进度。

**验收点必须停下来问用户**，不要自作主张继续抓详情层。两个门都要停：

> **同类子页面只克隆一份（默认策略，强制）**：详情/列表类子页面（`/apps/<id>/<slug>`、`/skills/...`、`/posts/...` 这种同一套模板、只是数据不同的页面）数量大时，**等种类只抓 1~3 个代表样本**（骨架阶段抓 1 个即可，用来验证回放渲染与交互），不要逐条全抓。用户明确要求更多/全量时再扩。流程：先抓骨架（首页 + 全部导航/一级栏目页 + 每类子页面 1 个样本）→ reload-replay 给用户看 → 再问要不要扩
> **例外（游戏站，用户 2026-12-16 明确要求）**：游戏门户站的「游戏详情页」**只要枚举并保存详情页 URL 清单**（后续抓游戏/按需再处理），**不抓详情页 HTML、不下载游戏本体**——见下方「游戏站（门户）规则」。

## 游戏站（门户）规则（硬性）

判断是游戏站：页面里有大量「游戏详情页」链接（形如 `/<slug>/`、`/<数字id>/`、`/game/<slug>`、`/play/<slug>`、`/g/<slug>` 等，详情页里用 iframe/脚本加载游戏本体）。

**目录约定（强制）**：游戏站的站点目录一律建在 `workspace-game/<站点名>/`（不是 `workspace/`）；已有的旧游戏站也已迁到 `workspace-game/`（sgames、playmyai、pogglo、tapegame、tile-tide、sorceress、aigame-news、gamestats、gameuidatabase、remix-gg、coolmathgames、y8、poki）。`preview/register.mjs` 会自动把 `workspace-game/` 下的站点归到预览页的「游戏站」分类（除非显式传 `--category`）。

遇到游戏站只做一件事：**把游戏详情页的 URL 全部枚举并保存成清单**。

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/extract-game-detail-links.mjs \
  --archive ./archive-<站点> [--pattern '<正则>'] [--urls ./extra.txt] [--sitemap | --sitemap-url '<url或本地文件>']
# 产出（默认在站点目录）：game-detail-urls.txt —— 全部游戏详情页 URL（一行一个）
# --sitemap / --sitemap-url 支持 sitemap index 递归 + .gz；门户站优先用 sitemap 拿全集
```

常见游戏门户的详情页路径风格（用 `--pattern` 指定，sitemap 用 `--sitemap-url`）：

| 站点 | 详情页 pattern | sitemap |
|---|---|---|
| remix.gg | `^/g/[^/]+/?$` | `https://remix.gg/sitemaps/games-1.xml` |
| poki.com | `^/zh/g/[^/]+/?$` | `https://poki.com/zh/sitemaps/index.xml` |
| y8.com | `^/games/(?!tags/)[^/]+/?$` | `https://zh.y8.com/sitemaps/y8/zh/sitemap.xml.gz` |
| coolmathgames.com | `^/[0-9]+-[^/]+/?$` | `https://www.coolmathgames.com/sitemap.xml`（Cloudflare 挡住 curl，用 ego 浏览器 fetch 后存本地传 `--sitemap-url ./sitemap.xml`） |

- 默认启发式认「单段根路径 /<slug>/ 或 /<数字id>/」并排除 tags/build/media 等栏目；若站点详情页是 `/games/<slug>` 这种多层路径，用 `--pattern '^/(?:games|play)/'` 指定
- **不抓详情页本身**（不要用 capture-shards 批量抓 game-detail-urls.txt 里的地址），除非用户明确要求抓取详情页
- **不下载游戏本体**：不拉 `.pck/.wasm/.unityweb/` 游戏 iframe 资源、不点「开始玩」；游戏本体用 `game-clone` skill 的来源适配器另行处理
- 清单随站点目录保留（`game-detail-urls.txt`），供后续抓游戏或用户自行取用

样例（sgames.org）：tag/分类页里枚举出 14700 个详情页（`https://sgames.org/<slug>/`），已存 `workspace/sgames/game-detail-urls.txt`。


**门 1（骨架验收）**：骨架抓完 → `reload-replay.mjs --open` → 汇报「骨架 N 页覆盖哪些栏目 / 站点总页数 / 待定多少」。

**门 2（详情规模统计 → 问答定范围，强制）**：动详情层之前**必须先数清楚每类子卡片有多少页**，再用问答让用户选，禁止自己拍一个数量就开抓：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/plan-detail-scope.mjs \
  --archive ./archive-<站点> [--urls ./tiers/sitemap.txt] [--per-page 11] [--top 10] \
  --report ./detail-scope-report.md
# 输出：栏目表（页数 + 预计耗时）+ tiers/urls-detail-<组>.txt 清单 + 现成问答选项文案
#      + **detail-scope-report.md 报告（必存，随仓库入库）**
#   --urls：用 sitemap 等外部清单当全集（默认只数「已归档页面里引用的链接」，会偏小）
#   --per-page：当前并发下的「每页实际耗时」（实测：ego 3 片约 11s/页、5 片约 5.2s/页）
#   注：同类子页面默认只挑代表样本（见上方强制策略），不要把整份 urls-detail-<组>.txt 当默认目标
```

**表格与报告必须同时落盘**（`detail-scope-report.md` 随仓库入库；用户选定范围后回填报告里的「用户选择」一节），然后**立刻**用 `ask_user_question` 给选项（页数与耗时写进选项描述里，默认第一项是「只抓框架层」）：

> ① 只抓骨架/框架层就够（详情 X 页全部跳过）② 抓某栏目前 N 页（说明该栏目共几页、耗时）③ 全量（说明总耗时、是否要分多轮）

用户选定后再抓对应清单：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/capture-shards.mjs \
  --urls tiers/urls-detail-<组>.txt --out-dir ./archive-<站点> --ego [--max-count N]
```

> 实战（skillry.dev）：sitemap 9521 页 / 10 语言，详情层 `skills/…` 993 页、`learn/…` 108 页、`ai-videos/…` 135 页 —— **不数就问，用户只会得到“怎么又在扒卡片页”**；数完再问，用户一句话就能定范围。

成本估算（决定要不要问）：**页数 × 每页耗时 ÷ 并发**。实测参考：

| 抓取方式 | 每页耗时 | 说明 |
|---|---|---|
| **ego-lite + 默认禁广告（当前默认）** | **7~8s** | 实测 sgames 单页 7.6s |
| ego-lite + `--no-block` | 18~50s | 广告/分析域阻塞网络空闲 |
| **ego-lite 内容卡片页（图多）** | **20~30s** | skillry 实测 24~38s/页 |
| Playwright 无头 | 10~15s | 公开站 |
| Playwright 有头 | 20~50s | Cloudflare 站 |
| 627 页 × 3 片（默认配置） | 约 30 分钟 | |
| 5000 页 × 5 片 | 约 3~5 小时 | 必须先问用户 |

实战（sgames.org）：sitemap 43,083 页；先问范围 → 用户选「主题层」→ 只抓 627 页（分类 + tags）；**若一开始就抓全量，需 40+ 小时且 Cloudflare 会限流中断**。

性能优化清单与实测瓶颈见 dev-docs/research/2026-12-07-capture-performance-analysis.md（ROI 排序：禁广告域 > 关 explore > 复用进程）。

## API 覆盖率审计与交互补采

登录站交互补采（ego 模式，不依赖 auth.json）：`uiforge-archive.mjs <url> --out-dir ./archive-ops --ego --steps ./ops-steps.json`，steps 支持 `{wait}` / `{goto}` / `{selector}`(CSS 点击) / `{click}`(按钮文本前缀,可带 `scope:"dialog"`) / `{key}`；补采完 `fast-merge --prefer-new` 合并并重注入种子。经验见 dev-docs/experience/2026-12-23-ego-capture-interactive-steps.md。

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

- **登录墙**：停下，用 `scripts/ego-login.mjs --url <登录页>` 在 ego 浏览器里打开，让用户自己登录，登录后 `--finish` 校验；禁止用 Playwright 有头浏览器或 `login-capture.mjs`/`manual-login.mjs`（已硬拦截）。不得猜测凭据；memory 中旧凭据需用户确认沿用
- 回放白屏 + network 有 `GET /login.html` 失败 → 登录态在 localStorage、回放 origin 没有，按 clone-flow.md 第 7 步注入种子
- `Playwright not found` → 确认 playwright 装在 `workspace/common/`；自有脚本自动解析 `cwd/../common`，UIForge 工具需 `NODE_PATH` 指向 common 绝对路径（git-bash 用 `cygpath -w`）
- **chromium build 不存在 / install 下载超时** → 不要硬下载：先 `ls ~/Library/Caches/ms-playwright/` 看已有 build，按 clone-flow.md 第 0 步的版本映射把 playwright 锁到命中缓存的版本（映射实测见 dev-docs/experience/playwright-version-chromium-cache-mismatch.md）
- **需要让用户本人登录（验证码/扫码/滑块/两阶段验证/前端账号格式校验）** → 一律 `scripts/ego-login.mjs --url <URL>` 开 ego 空间并 handOff，让用户在 ego 窗口里自己登；用户说好了后 `ego-login.mjs --finish` 接管校验并导 `ls-dump.json`。登录态在 ego profile，后续抓取（含 `fill-routes.mjs`）一律加 `--ego`。**不要改走 Playwright 有头浏览器**（`manual-login.mjs`/`login-capture.mjs` 已硬拦截）
- **会话 TTL 很短的登录站**（better-auth 等，约 15~25 分钟）→ 批量抓一半会静默跳登录页（归档里反复出现 `/login` 条目）：重新跑 `ego-login.mjs --url <URL>` → 用户重登 → `--finish`，再继续未完成的抓取（`.ego-done` 断点续抓）。经验见 dev-docs/experience/short-lived-session-relogin-and-iframe-text.md
- **iframe 视图判空白**：`/ops-tools` 这类父页只有导航，内容在 `*-frame?embed=1`；验收要把 `page.frames()` 的正文合计后再跟真站比，只看父页 innerText 会误判
- **用户反馈「某些链接没复刻 / 页面空白」** → 不是渲染问题，是这些路由没进归档（回放服务器对清单外 URL 返 204）：跑 `scripts/audit-route-coverage.mjs` 列出缺口 → 补抓 → 重注入种子 + 重启 serve。实战（picwish）：5 页 → 59 → sitemap 全集 294，7 轮后 367 页 HTML / 8600 条响应、审计缺失 0；同时注意「登录态下 `/` 会跳工作台，营销首页的链接要单独解析 HTML 才看得到」
- **登录站回放全部跳 `/auth/login`** → 先看归档里 `get-session`（或同类鉴权接口）的 body 是不是 `null`（那是匿名抓的），再**用 CDP 看回放页实际请求的域名**：归档 JS 常把 API 基址写死成真站域名，请求根本不打回放服务器。修法：① 登录态重抓后用 `fast-merge.mjs --prefer-new` 覆盖旧条目/文件；② 批量改写 `files/` 里 `https://<真站域名>` → `https://<站点>.localhost`（html/js/json/css）。见 dev-docs/experience/2026-12-10-login-site-replay-requires-origin-rewrite.md
- **tab 类 query 变体（?tab=earnings / ?view=calls）打开后报 “couldn't load”** → 页面本体同 HTML、数据接口不同，必须把每个真实 tab URL 都当独立页面抓一遍；serve v2.8 起未采集的变体至少返回 HTML（不再整页一屏 JSON）。
- **回放页报 "Something went wrong" 且控制台是 `Minified React error #412`（Next.js App Router）** → 是 HTML 内联 RSC flight 数据的 `id:T<十六进制长度>,<文本>` 行长度前缀被域名改写改坏了（`https://site` → `https://site.localhost` 改变了字符串长度，React 解析到中途“连接关闭”）。注意 T 行长度是 **UTF-8 字节数**且 T 行后直接接下一行（无换行分隔）；`localize-origin.mjs` 已按此正确重算长度，旧数据修补建议先重拉真站 HTML 再重跑 `localize-origin.mjs --archive <archive> --to https://<site>.localhost` + 重启 serve
- **回放页报 "Something went wrong" 但业务请求全 200** → 先怀疑静态资源被当成页面抓坏了：归档里出现「URL 以 .js/.css 结尾、`ct` 却是 `text/html`」的伪条目（导航到资源 URL 录下的是 HTML 文档），回放时报 `Failed to fetch dynamically imported module`。修法：剔掉这些条目 → 重抓**引用它们的页面**（不是资源 URL）→ `--prefer-new` 合并 → `localize-origin.mjs` → 重启。`capture-shards.mjs` 已硬拦截 .js/.css/.woff 清单。见 dev-docs/experience/2026-12-10-asset-url-captured-as-html-breaks-chunks.md
- **补抓后回放又跳真站/跳登录页** → 新抓的文件带真站绝对域名，必须重跑 `scripts/localize-origin.mjs --archive ./archive-<站点> --to https://<站点>.localhost`（`capture-shards.mjs` 合并后已自动跑，手工 fast-merge 时要自己补）
- **登录站回放显示未登录（Sign in）但接口都是登录态数据** → 先看登录态载体：`localStorage` → `inject-auth-seed.mjs`；**非 HttpOnly cookie**（Supabase 的 `sb-<ref>-auth-token.0/.1` 就是这种）→ `page.evaluate(() => document.cookie)` 读出来再 `inject-session-seed.mjs --cookie` 注入；HttpOnly → ego 读不到，只能「录登录态 API 响应 + localize-origin」或重走登录流程。见 dev-docs/experience/2026-12-11-login-state-in-js-visible-cookies.md
- **跨域数据域（Supabase/自建 API）没改写** → 客户端请求打到 vendor 域名，回放拿不到数据：`localize-origin.mjs` 已自动把 `files/` 下出现过的宿主全纳入改写（也可 `--from` 重复指定），改完重启 serve
- **回放出现 599 /cdn-cgi/image/.../https://<回放域名>/... 或同接口换域名/随机 seed 后 599** → serve v2 已内置：`seed` 视为易变参数、去域名归一兜底（同源代理接口）、`/cdn-cgi/image/<opts>/<内嵌绝对URL>` 去域名归一（Cloudflare 图片缩放）。改动同步在 skill 的 `replay-serve-v2.mjs`，升级旧归档：`upgrade-replay-serve.mjs` 或直接拷 serve.mjs + 重启
- **ego 读不到 cookie**（`Network.getCookies` → `Reading cookies is not allowed`）→ 登录站别指望导 `auth.json` 给 Playwright，一律 `--ego`（会话在 profile）+ 录登录态 API 响应；需要给回放注入种子时用 `ego-login.mjs --finish` 导出的 `ls-dump.json`（页面内 `localStorage` / 非 HttpOnly cookie）。另：用户手动登录交接的 space 名不匹配 `uiforge-*`/`ego-capture*`，`capture-shards.mjs` 清场不会关它，别改回「关掉所有 agent space」
- **凭据被前端格式校验挡住 / 站点只收短信验证码或扫码** → 不要在用户名 vs 手机号之间反复试，直接用 `scripts/ego-login.mjs --url <URL>` 让用户在 ego 窗口里自己登（登录完成后 `--finish`）。佐糖实战：用户名登录不存在，见 dev-docs/experience/uiforge-username-login-not-supported-manual-login.md
- **审计异常状态（>=400）逐条用「登录态浏览器 fetch」与真站比对**（旧 curl cookie 会话可能已轮换，不能当基准）；确属采集污染的条目：登录态取真实 body → 覆写 files/ 文件 + 改 index.json entry status → **重启 serve.mjs**（index.json 启动时载入内存，不重启不生效），见 dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md
- `Cannot find module .../UIForge/tools/...` → UIForge submodule 未初始化：`git submodule update --init --recursive thirdparties/UIForge`
- **Cloudflare 拦截**（`403 Attention Required` / `Sorry, you have been blocked`）→ `curl` 与**无头** Playwright 都会挂；改用 **ego-lite**（`uiforge-archive.mjs ... --ego`，本项目规则默认）或有头模式（`--headed`）。连 `sitemap.xml` 也会被限流（返回 0 条或超时）—— sitemap 也在浏览器内 `fetch` 拿，再导出清单交给 `--urls`
- **批量抓取脚本必须容错**：`capture-all.mjs` 已内置（单 URL 失败记 `capture-failures.log` 并继续）。自写脚本用 `execFileSync` 时必须 try/catch，否则 Cloudflare 间歇拦截/超时会让**整个分片退出**，前面已抓的全白费
- **合并大量分片不要用递归 `cpSync`**：数百分片 × 数万文件会超时（`merge-archives.mjs` 对 <=50 页级没问题）；大站用 `workspace/<站点>/fast-merge.mjs` 模式：entries 按 key 去重 + 逐文件 `copyFileSync` 跳过已存在。**合并前先备份主 `index.json`**（参数写错会把主归档写成 0 条；真丢了可从 `files/` 扫 `index.html` 重建 entries）
- **语言切换/站内跳转跳出回放** → HTML 里的绝对 URL（包括多语言**子域名**如 `de.site.org`、跨域 iframe 域）。批量改写为相对路径：先子域后主域、带尾斜杠与不带尾斜杠各一条，避免双斜杠。改写后验证：`grep -rhoE 'https?://[a-z]{0,2}\.?site\.org' files/<主域>/ | wc -l` 应为 0；再用浏览器查 `document.querySelectorAll('a')` 的绝对链接数
- **回放域名 404 / 打不开** → 先分三层查，不要重抓：
  1. `portless list` —— 路由在不在？不在就是回放服务没起来（不是归档问题）
  2. `tail workspace/<站点>/portless-serve.log` —— 0 字节说明 spawn 的子进程秒退（Windows 上 `register --start` 偶发静默失败：仍打印「启动 1 项」但进程不存在）
  3. `node <skill>/scripts/reload-replay.mjs --site <站点名>` —— 它会杀旧进程、重启、**并且探测 HTTP 状态**；失败会自动兜底手动拉起并在真的不可达时报错退出
  
  归档侧要查的只有两件：`archive-*/serve.mjs` 是否存在、`index.json` 里有没有目标路径的条目（`node -e "const j=require('./index.json');console.log(j.entries.filter(e=>e.url==='https://site/').length)"`）

- 完成标准：`fill-routes.mjs` 跑出**缺失路由 0** + `verify-replay.mjs` 跑出 **FAIL 0**（前者查「路由没归档」，后者查「归档了但页面是坏的」），否则等于没复刻全站；已用 `preview/register.mjs --site <站点名> --start` 登记并在 `https://<站点名>.localhost<入口>` 验证可打开；起回放后用默认浏览器打开页面给用户看；真实浏览器验证渲染正常 + 至少一个页内交互可用（参照 `docs/testing.md` 冒烟清单），并汇报响应数、交互验证结果与局限。bishuxiezuo 归档可直接运行仓库根 `open.bat` 快速启动并打开

## 多 URL 合并抓取（SPA 多路由站推荐）

**默认用 `fill-routes.mjs` 把路由闭环跑完**（审计→补抓→合并→重注入→再审计，反复直到缺失 0）：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --ego --concurrency 3 --sitemap
```

- 原理：解析归档里**所有** HTML 的站内 `href`（含登录后 `/` 会跳走、所以从没被浏览过的营销首页）+ 可选 sitemap 全集，把缺的路由分片并行抓回来
- 单 URL 约 1 分钟，4 并发；合并时自动丢弃「301 跳转页撞车」条目（防覆盖 index.html），并重注入登录态种子
- 只需知道缺口就够时：`node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点名>`

需要**手工指定**抓哪些页面时（精选页面 / 排除博客），用**内置批量模式**（推荐）或 capture-all：

### 内置批量模式 `--urls`（推荐，5.2s/页、可续抓）

```bash
# 先枚举站内路由（尤其 SPA 壳 + 静态多路由站）：只抓入口页会让其它路由回放 204 空白
node ../../.claude/skills/uiforge-site-clone/scripts/collect-site-urls.mjs \
  --start https://site/ --start https://site/create --state ./auth.json --hover 全部工具 --out urls.txt

# 一次 ego 进程 + 同一个 space 顺序抓完，结果合并成单一 archive
# 每页输出进度与 ETA；已完成 URL 记在 <out-dir>/.ego-done，中断后重跑自动续抓
NODE_PATH="<common-abs>" node ../../thirdparties/UIForge/tools/uiforge-archive.mjs \
  --urls urls.txt --out-dir ./archive-<站点名> --ego

# 路由很多（>200 页）时分片并行：每片单独 --out + 单独 urls 文件，跑完用 fast-merge 合并
# 注意：ego 浏览器并发建议 ≤3 片（更多会互相抢资源，反而变慢）
for p in 1 2 3; do
  node ../../thirdparties/UIForge/tools/uiforge-archive.mjs --urls urls-part-$p.txt --out-dir ./archive-<站点>-part$p --ego &
done
node ../../.claude/skills/uiforge-site-clone/scripts/fast-merge.mjs \
  --out ./archive-<站点> ./archive-<站点>-part1 ./archive-<站点>-part2 ./archive-<站点>-part3
```

批量模式的关键行为：

| 行为 | 说明 |
|---|---|
| 单进程复用 space | 省掉每页 5~8s 的进程/space 创建（实测 7.6s → **5.2s/页**） |
| 默认禁广告域 | 导航 7.4s → 1.1s（`--no-block` 关闭） |
| 单页失败自动重试 1 次 | 失败项记入结果而不中断整批 |
| `.ego-done` 断点续抓 | 中断后重跑自动跳过已完成页 |
| 进度 + ETA | 每页输出 `[n/N] ok 5.2s/页 剩余约 X 分钟` |

### capture-all.mjs（旧方案，需按站点 `--state` 注入登录态时）

```bash
# 需带 storageState（Playwright 登录态）时用它；公开站/ego 模式用上面的 --urls 批量模式
nohup env NODE_PATH="<common-abs>" node capture-all.mjs --out ./archive-<站点名> --state ./auth.json \
  $(sed 's/^/ --url /' urls.txt | tr '\n' ' ') > capture.log 2>&1 &
# 失败项进 <out>/capture-failures.log（单 URL 失败不会带崩整片）

# 分片并行后合并
node ../../.claude/skills/uiforge-site-clone/scripts/fast-merge.mjs \
  --out ./archive-<站点> ./archive-<站点>-part1 ./archive-<站点>-part2
```

> 合并后必须对 **所有** `files/<域名>/**/*.html` 重跑 `inject-auth-seed.mjs`，并 **重启回放服务器**（index.json 启动时一次性载入内存）。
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
