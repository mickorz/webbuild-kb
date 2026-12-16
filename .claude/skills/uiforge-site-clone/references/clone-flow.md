# clone-flow — 网站复刻抓取完整流程

从零到「离线回放验证通过」的完整步骤。

## 工作区布局

```text
workspace/
├─ common/                  # 跨站点共享：package.json + node_modules（playwright）
└─ <站点名>/                # 非游戏站（每站一个独立目录，所有命令在本目录内执行）
    ├─ credentials.json     # 该站登录凭据（gitignored）
    ├─ auth.json            # storageState（gitignored）
    ├─ archive-<站点名>/    # 抓取产物（gitignored）
    └─ serve.log            # 回放服务器日志（gitignored）
workspace-game/
└─ <站点名>/                # 游戏站（游戏门户）统一放这里，结构与上面相同
```

所有命令默认在站点目录（`workspace/<站点名>/` 或 `workspace-game/<站点名>/`）下执行：自有脚本从 `cwd/../common` 或仓库 `workspace/common` 解析 playwright；UIForge 工具需 `NODE_PATH` 指向 `common`（见第 3 步）。

## 第 0 步：环境准备（一次性）

```bash
cd workspace && mkdir -p common && cd common
npm init -y
npm i -D playwright@<版本>          # 版本选择见下方「chromium build 缓存匹配」
git submodule update --init --recursive thirdparties/UIForge   # 仓库根执行；未初始化时 tools/ 为空，uiforge-archive.mjs 会 Cannot find module
```

**chromium build 缓存匹配（别硬下载）**：playwright 的 npm 版本与浏览器 build 一一对应，`npm i` 最新版可能要求本机没缓存的 build，`npx playwright install chromium` 大文件下载易超时。先查缓存再锁版本：

```bash
ls ~/Library/Caches/ms-playwright/                      # 已有 build：chromium-1208/1223/1248...
node -e "console.log(require('playwright').chromium.executablePath())"   # 当前版本期望的 build 号
```

版本→build 映射实测（见 dev-docs/experience/playwright-version-chromium-cache-mismatch.md）：1.58→1208、1.60→1223、1.62→1234、**1.64→1248**、1.65+/latest→1255。挑命中缓存的版本装（如 `npm i -D playwright@1.64.0`），仅当缓存确实没有可用 build 时才 `npx playwright install chromium`。

检查仓库根 `.gitignore` 已包含以下条目（缺失则补）：

```text
workspace/*/auth.json
workspace/*/credentials.json
workspace/*/inject-ls.json
workspace/*/ls-dump.json
workspace/*/.ego-login.json
workspace/*/login-state.json
workspace/*/archive-*/
workspace/*/serve.log
```

> 原因：`auth.json` 含登录 token、`credentials.json` 含明文凭据、`archive-*/` 含抓取到的用户数据，全部不允许入库。

## 第 1 步：建站点目录并判断是否需要登录

```bash
# 普通站：cd workspace && mkdir -p <站点名> && cd <站点名>
# 游戏站（游戏门户）：cd workspace-game && mkdir -p <站点名> && cd <站点名>
cd workspace && mkdir -p <站点名> && cd <站点名>
```

> 先判定是不是游戏站（门户）——是的话站点目录一律建在 **`workspace-game/<站点名>/`**（不是 `workspace/`）；游戏站的详情页只枚举 URL 存清单，不抓详情页也不下载游戏本体（见第 3.45 步）。

任选其一快速探测目标站：

- `curl -s <URL> | grep -i "login\|登录"` —— 页面源码直出登录表单说明该 URL 是登录页
- 匿名快速抓取一次（不带 storage-state），回放看渲染结果

**硬性策略（已犯过多次，必须照做）：检测到登录墙必须立即停下，用 `ego-login.mjs` 在 ego 浏览器里打开登录页，让用户自己在 ego 窗口完成登录。**

- 本项目所有浏览器任务一律走 **ego-browser**（见仓库 CLAUDE.md）。登录站**禁止用 Playwright 有头浏览器**：`login-capture.mjs` / `manual-login.mjs` 已硬拦截（运行即退出，除非显式设 `UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1` 并在进度文档说明）；也不得自写 Playwright persistent context 或换其它浏览器工具绕过
- 不需要用户把账号密码发给 agent（凭据不落盘）；agent memory 或文档中存有同站旧凭据时，也必须先向用户确认是否沿用，且仍走 ego 手动登录
- 如用户主动提供了凭据并要求留档，才写入本站点目录的 `credentials.json`（gitignored）；**禁止**把凭据写进脚本源码、文档或任何 git 跟踪的文件

公开站（无登录墙）跳过第 2 步，直接进第 3 步（同样用 `--ego`）。

## 第 2 步：登录（固定走 ego-browser：`ego-login.mjs`）

登录站**唯一**的登录方式：用 ego 空间把登录页交到用户手里，用户自己登（密码/验证码/扫码/滑块都行），登录态留在 ego lite profile 里，后续抓取加 `--ego` 直接复用。

### 1. 开 ego 空间并交给用户

```bash
cd workspace/<站点名>
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --url https://site/
# 输出：ego 登录空间已就绪：space #<id> "<host>-login" · <title> · <url>
```

脚本动作：新建/复用名为 `<host>-login` 的 ego TaskSpace → 打开 URL → `handOff()` 把控制权交给用户，把空间信息写到 `.ego-login.json`。

然后告诉用户在 ego 浏览器窗口里完成登录（需要的话自己点登录/注册入口、跳到子域或子路径都行），等用户回「登录好了」。

### 2. 接管、校验并导出

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --finish
# 已有交接中的 ego space 时（比如手开的/中途换过）：--finish --space-id <编号>
```

脚本动作：`takeOverTaskSpace` → 读当前 URL/标题/页面内 `localStorage`/`sessionStorage`/非 HttpOnly cookie → 写 `ls-dump.json`（扁平 localStorage，第 7 步注入种子直接能用）与 `login-state.json`（含键名与 cookie 名）→ 关闭空间（`--keep-space` 可保留）。页面上仍有可见密码框时会以退出码 2 警告（多半没登成功，让用户重登）。

- `--finish` 后立刻 grep 一下 `ls-dump.json` / `login-state.json` 的用户信息（如 api_token / user_id），确认登录态到底在 localStorage 还是 cookie
- 登录态过期 / 会话 TTL 短（掉回登录页）→ 重新 `ego-login.mjs --url ...` → 用户重登 → `--finish`，再继续抓取

## 批量 URL（多个站点一次处理 + 统一登录）

多个站点同时要抓时用 `batch-clone.mjs`（自动逐站建目录、登录检测、统一登录、抓入口页）：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/batch-clone.mjs \
  --urls ./sites.txt [--root workspace|workspace-game]
```

- 登录检测：基于 ego 浏览器逐站打开，识别密码框 / 登录路径 / 登录提示页 / bilibili Toy 登录门等；**需登录的站点会在同一个 ego 空间里保留多个登录 tab 并 handOff**，用户在 ego 窗口一次性登完全部站点
- 脚本以退出码 4 结束并打印登录地址；登完后重跑同一条命令加 `--resume`：接管登录空间 → 校验已登录 → 逐站导出 `ls-dump.json` → 关闭空间 → 逐站抓入口页（`archive-<site>`）+ 自动 `reload-replay`
- 清单格式：每行 `https://site/` 或 `site-name https://site/`；`--root workspace-game` 放游戏站；`--skip-login-check` 跳过检测，`--no-replay` 不自动起回放
- 完成后各站点按常规流程继续（骨架/详情策略/fill-routes/verify-replay）

## 第 3 步：带登录态抓取 Archive（固定 `--ego`）

```bash
NODE_PATH="$(cygpath -w "$(pwd)/../common")" \
node ../../thirdparties/UIForge/tools/uiforge-archive.mjs <URL> --out-dir ./archive-<站点名> --explore --ego
```

- 登录态在 ego profile 里，**不需要 `--storage-state ./auth.json`**（ego 模式下传了也会被忽略）
- `NODE_PATH` 必须设为 `common` 的绝对路径（git-bash 下用 `cygpath -w` 转换）：UIForge 工具从 cwd 与 NODE_PATH 解析 playwright，站点目录内没有 node_modules
- `--explore` 必须加：抓取过程中自动滚动、点击页内控件，把这些交互触发的 API 数据也录进归档——探索越多，离线回放可用的交互越多
- 结束后关注输出的响应数（scripts/css/data-API/fonts/images 分类计数），登录后抓取的 data/API 载荷应明显多于匿名抓取；明显偏少说明登录态失效，重跑第 2 步

## 第 3.2 步：首页一抓完就起回放，让用户实时看（必做，不要等）

**规则**：抓完入口页（哪怕只有 1 页）就**立刻**起回放并把 URL 给用户，之后所有补抓都是「边跑边看」。用户能自己刷页面看进度，不需要等几小时才看到第一眼。

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名> --open
```

它做三件事：**杀掉该站点旧的回放实例** → 用最新归档重新起 portless 路由 → 打印（并打开）`https://<站点名>.localhost<entry>`。

为什么需要专门的脚本（而不是直接 `preview/register.mjs --start`）：

- `serve.mjs` 启动时把 `index.json` **一次性载入内存**，补抓/合并后不重启看不到新页面；
- `register.mjs --start` 只负责起新进程，**不会杀旧的**（重复调用会叠进程，旧进程继续服务旧数据、甚至抢端口）。

此时的状态要说清楚给用户：

- 首页/入口页完整可用，可以真实交互（滚动、点按、表单、锚点）
- 站内其它链接若未抓，会 599（serve v2）或 204（serve v1）——属预期，不是缺陷

## 第 3.4 步：大站先搭骨架并验收（>500 页必做）

**先拷骨架，同类子页面只克隆一份（用户 2026-12-15 明确要求，强制）**：

- 第一次抓取只抓**骨架**：首页 + 全部导航/一级栏目页 + **每类子页面只取 1 个代表样本**（如 `/apps/<id>/<slug>` 挑 1 个验证模板渲染，不逐条全抓）
- 同一种类的子页面（同一套模板、只是数据不同）默认最多 1~3 个样本；用户明确要求全量/更多时再扩
- 骨架抓完立刻 reload-replay 给用户看，不要闷头抓几百个卡片页

先算规模，别赌自己能一次抓完：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/plan-capture-tiers.mjs \
  --start https://site/ --out ./tiers --sample 3
```

它读 sitemap（含子 sitemap，按 `games_*` / `categories` / `tags` 等来源名分层）或已有清单，输出 `urls-skeleton.txt` / `urls-theme.txt` / `urls-detail.txt` + `tier-report.md`（含每组页数与耗时估算）。

| 总页数 | 做法 |
|---|---|
| ≤ 500 | 直接全量抓（跳过本步） |
| 500 ~ 2000 | 先抓骨架（几十到一两百页）→ 起回放给用户看 → 确认后抓主题层 |
| > 2000 | 同上，但**详情层必须先问用户**要哪些前缀/多少页，禁止默认全量 |

骨架阶段产出的回放就是**验收点**，汇报三件事：骨架覆盖了哪些栏目、总页数、详情层待定多少页。用户回复后再继续。

### 门 2（强制）：详情层先数后问

动详情层之前**必须**先统计每个栏目的子卡片页数，再把数字写进问答选项让用户选；禁止自己拍一个数量就开抓（skillry.dev 实战：941 张 skill 卡片页被默认全抓，用户当场叫停）：

```bash
node <skill>/scripts/plan-detail-scope.mjs --archive ./archive-<站点> [--top 8]
# 输出：栏目表（页数 / 预估耗时）+ tiers/urls-detail-<组>.txt + 现成问答选项文案
```

然后 `ask_user_question`：① 只到框架层（详情全部跳过，推荐）② 某栏目前 N 页（写清该栏目总页数与耗时）③ 全量（写清总耗时）。选定后：

```bash
node <skill>/scripts/capture-shards.mjs --urls tiers/urls-detail-<组>.txt --out-dir ./archive-<站点> --ego [--max-count N]
```

> 实战（sgames.org）：43,083 页 → 先问范围 → 只抓主题层 627 页（约 4 小时）；若不问直接全量，需 40+ 小时且会在 Cloudflare 限流处中断。

## 第 3.5 步：路由完整性闭环（必做，别等用户反馈）

**这一步不是可选的。** 回放服务器只服务归档清单里的 URL，清单外的请求一律返回 204 空 body —— 用户点导航就是空白，看上去像「没复刻」。而只抓入口页几乎必然漏：

- 登录态下 `/` 常常直接跳工作台（如 picwish 跳 `/create`），**营销首页从头到尾没被浏览过**，它的上百条站内链接全部漏采
- 工具站/内容站的页脚、博客、API 文档页只在具体页面里才出现链接
- `--explore` 的启发式点击覆盖不到中文菜单多级导航

```bash
cd workspace/<站点名>
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --ego --concurrency 3 --sitemap --max-rounds 6
```

> 登录站固定加 `--ego`（补抓走 ego 浏览器、复用 profile 里的登录态）；不加就是 Playwright 匿名抓，补回来的全是登录页

它一轮做五件事：审计归档里**所有 HTML 的站内 href**（+ 可选 sitemap 全集）→ 缺口分片并行抓取 → 合并（自动剔除 301 撞车条目）→ 对全部 HTML 重注入登录态种子 → 再审计。**看到「缺失路由 0」才算完**；每轮都会诞生新链接，让它自己跑 2-6 轮。

- 只要缺口清单：`node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点名>`（退出码 2 表示有缺口）
- 跑完必须 **重启回放服务器**（index.json 启动时一次性载入内存）
- picwish 实战：5 页 → 59 → 199 → sitemap 全集 294 → 367 页 HTML / 8600 条响应 / 缺失 0；没跑这步前用户报的就是「其它链接都没复刻」
- 坑：301/JS 跳转路由会被存成 `index.html` 盖掉首页（见 dev-docs/experience/uiforge-archive-redirect-overwrites-index-html.md）；`fill-routes` 已在合并时剔除，手工合并后要 `grep -o "<title>[^<]*" files/<域名>/index.html` 自查

## 第 3.45 步：游戏站（门户）——只保存游戏详情页 URL 清单，不抓详情页、不下载游戏本体

**规则（用户 2026-12-16）：游戏站目录统一放 `workspace-game/<站点名>/`；只把游戏详情页的 URL 枚举出来存成清单，不抓取详情页 HTML，也不下载游戏本体。**

适用：门户站里大量「游戏详情页」（`/<slug>/`、`/<数字id>/`、`/game/<slug>`、`/play/<slug>`、`/g/<slug>` 等）。

```bash
cd workspace-game/<站点名>
node ../../.claude/skills/uiforge-site-clone/scripts/extract-game-detail-links.mjs \
  --archive ./archive-<站点名> [--pattern '<正则>'] [--urls ./extra.txt] [--sitemap]
# → ./game-detail-urls.txt（全部游戏详情页 URL，一行一个，后续抓游戏/按需使用）
```

- **不要**拿这份清单去 `capture-shards` 批量抓详情页（除非用户明确要求抓取详情页）
- **不要**下载游戏本体（`.pck/.wasm/.unityweb`、游戏 iframe 资源）；游戏本体用 `game-clone` skill 的来源适配器另行处理
- sgames 实例：14700 个详情页 URL 已存 `workspace/sgames/game-detail-urls.txt`

## 第 4 步：补抓每一轮后刷新回放（让用户看到进展）

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名>
```

用户按 F5 就能看到新抓的页面。建议每完成一轮批量抓取（或每 5~10 分钟）刷一次，**不要闷头抓完才展示**。

## 第 5 步：起回放服务器并用默认浏览器打开

```bash
cd archive-<站点名> && node serve.mjs
```

输出 `UIForge replay → http://localhost:8787`。**起服务后立即用默认浏览器打开回放页给用户看**：

```bash
cmd //c start "" http://localhost:8787/console/console.html   # git-bash 写法；cmd 内为 start "" <URL>
```

bishuxiezuo 归档有速启脚本：仓库根 `open.bat`（检查 8787 未占用才启动服务器，然后打开默认浏览器，双击即可用）。

**镜像定制**：回放服务器只服务抓取清单内的文件，新增文件返回 204（详见 `dev-docs/experience/uiforge-replay-serve-manifest-204.md`）。要改样式/行为，修改清单内已有文件：CSS 覆盖追加到 `console.css` 末尾，同时把 `console.html` 里对应 link 的版本参数加后缀（如 `_df44o2`）防浏览器缓存；内联脚本写在 `<body>` 开头。

**多页面 / 交互才能到达的子视图**：`--explore` 只按启发式点按钮，覆盖不到中文按钮多步导航的子视图（如 bishuxiezuo 的「铸造一个世界」向导）。用 `workspace/<站点>/capture-all.mjs` 多 URL 合并抓取、`capture-steps.mjs` 按选择器/按钮文本序列补录，两者都合并进同一份 `index.json`。详见 `dev-docs/experience/uiforge-explore-misses-interaction-gated-views.md`。

**登录态会过期**：抓前先查 `auth.json` 里 access_token 的 exp；抓完查 `index.json` 里 `/api/` 条目的状态码分布，出现 401 说明登录态失效，需重新登录重抓。

**采集瞬间的两类污染**（yuzou 实战教训）：

1. **API 鉴权异常**：会话竞态会让个别请求拿到未登录响应（如真站登录态 200，归档里却是 401）。审计后逐条用**登录态浏览器 fetch** 比对（不要用 curl+旧 cookie 当基准——会话可能已轮换，同样 401，会误判成「真站如此」）。确属污染的条目：登录态取真实 body → 覆写 `files/` 对应文件 → 改 `index.json` entry 的 status → **重启 serve.mjs**（index.json 启动时一次性载入内存，不重启不生效）。见 dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md
2. **HTML 特性开关烤入**：shell 上的 data-* 特性标志（如 `data-video-board-enabled="0"`）是采集瞬间 JS 未置位的瞬时值，会把对应导航/功能隐藏。验证时发现功能缺失先 grep `files/` 里入口 html 的 data- 标志，与真站比对后批量替换（serve 每次读最新文件，改完刷新即生效）

端口占用或目录删不掉（`Device or resource busy`）→ 上次的 serve.mjs 还在跑：`netstat -ano | grep 8787` 找 PID，`taskkill //F //PID <pid>` 单独处理，**禁止杀全部 node 进程**。

镜像在 `files/` 下按真实 URL 路径存放（真实文件名与扩展名），服务器每次请求读最新文件——改镜像内文本，刷新即生效。

## 第 6 步：回放验证（渲染）

真实浏览器打开回放 URL，检查三项：

1. `document.getElementById('root')`（或等价挂载点）内容非空、标题正确
2. 渲染的是目标页面而非登录页
3. 控制台无阻塞性 JS 报错

**验证时机**：SPA 懒加载 iframe / 按需拉数据的视图需要等网络请求完成（几秒级），刚 navigate 完就 `evaluate` 查 iframe src 或 innerText 会误判为空——先 sleep 数秒或等网络空闲再断言。`serve.mjs`（v1）对未捕获 URL 返回 204 空 body，network 里 204 多为未抓到的接口（telemetry 类无害，业务类要补采）。

## 第 7 步：白屏修复（仅登录站需要）
**症状**：抓取正常（响应数多）但回放全白，network 面板出现 `GET http://localhost:8787/login.html` 失败（ERR）。

**根因**：站点 JS 启动时校验 localStorage 里的 token，失败则跳登录页。`--storage-state` 只在抓取时的 Playwright 上下文生效；回放用的是用户自己的浏览器，其 origin（localhost:8787）没有这些 localStorage 键 → 校验失败 → 跳 `login.html` → 镜像里没有该文件 → 404 → 白屏。详见 `dev-docs/experience/uiforge-replay-login-localstorage-whitepage.md`。

**修复**：把登录态里的 localStorage 键值做成种子脚本注入镜像入口 HTML（从站点目录运行；登录态用 `ego-login.mjs --finish` 导出的 `ls-dump.json`，格式兼容）：

```bash
cd ..   # 回到 workspace/<站点名>/
node ../../.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs \
  --auth ./ls-dump.json --files ./archive-<站点名>/files --entry <入口页相对路径>
```

`--entry` 是入口 HTML 在 `files/<域名>/` 下的相对路径（如 `console/console.html`）。脚本幂等：已注入自动跳过。刷新回放页面即可看到登录后界面。

## 第 7.5 步：会话 TTL 短的站——每个 URL 前重新登录

better-auth 一类站点的会话绝对有效期可能只有 15~25 分钟。批量抓几十个 URL 时，会话一过期 SPA 就静默跳 `/login`，归档里会塞满登录页壳、API 全覆盖不到（症状：每轮补采只新增个位数条目、`/login` 条目反复出现、回放页面只剩导航）。

判断方法：登录后立刻访问业务路由看正文长度，过 10~20 分钟再访问同一路由，掉成登录壳的短文本即 TTL 短。

处理方式（固定走 ego-browser）：重新 `node <skill>/scripts/ego-login.mjs --url <入口页>` → 用户在 ego 窗口重登 → `ego-login.mjs --finish`，再继续未完成的抓取（`.ego-done` 断点续抓会跳过已完成页）。需要分轮重登时用 `fill-routes.mjs --ego --batch 8 --relogin "node <skill>/scripts/ego-login.mjs --finish --space-id <id>"`（先由人工完成重登）。

## 第 8 步：交互验证与收尾

- **iframe 视图**（`/ops-tools` 这类 → `*-frame?embed=1`）父页只有导航：验收要把 `page.frames()` 的正文合计后再与真站比，只看父页 `innerText` 会把正常页面误判为空白
- 在回放页面至少真实点击一个交互（选项卡、编辑按钮、下拉等），确认弹出/切换的是预期内容——离线回放跑的是原站真实 JS + 缓存数据，交互应与原站一致
- **注意登录态判定**：better-auth 类 cookie 会话站，回放靠 API 响应重放保持登录态（无需 localStorage 种子）；localStorage token 站才需要第 6 步注入
- 汇报：归档路径、响应数、验证结果（渲染 + 交互）、局限（未探索到的交互其 API 数据可能缺失、token 有过期时间）
- 可选下一步：可编辑代码版用 Restore 工具链（`uiforge-detect → uiforge-sourcemap → uiforge-restore`），像素冻结用 `uiforge-freeze`
- **敏感数据**：归档目录含登录态种子和用户数据，确认未被 git 跟踪后再提交任何文件
