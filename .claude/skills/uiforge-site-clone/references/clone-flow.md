# clone-flow — 网站复刻抓取完整流程

从零到「离线回放验证通过」的完整步骤。

## 工作区布局

```text
workspace/
├── common/                  # 跨站点共享：package.json + node_modules（playwright）
└── <站点名>/                # 每站一个独立目录，所有命令在本目录内执行
    ├── credentials.json     # 该站登录凭据（gitignored）
    ├── auth.json            # storageState（gitignored）
    ├── archive-<站点名>/    # 抓取产物（gitignored）
    └── serve.log            # 回放服务器日志（gitignored）
```

所有命令默认在 `workspace/<站点名>/` 目录下执行：自有脚本从 `cwd/../common` 解析 playwright；UIForge 工具需 `NODE_PATH` 指向 `common`（见第 3 步）。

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
workspace/*/archive-*/
workspace/*/serve.log
```

> 原因：`auth.json` 含登录 token、`credentials.json` 含明文凭据、`archive-*/` 含抓取到的用户数据，全部不允许入库。

## 第 1 步：建站点目录并判断是否需要登录

```bash
cd workspace && mkdir -p <站点名> && cd <站点名>
```

任选其一快速探测目标站：

- `curl -s <URL> | grep -i "login\|登录"` —— 页面源码直出登录表单说明该 URL 是登录页
- 匿名快速抓取一次（不带 storage-state），回放看渲染结果

**硬性策略：检测到登录墙必须立即停下，向用户询问该站的账号密码，等用户提供后才能继续。**

- 不要自行猜测、拼接或尝试凭据
- agent memory 或文档中存有同站旧凭据时，也必须先向用户确认是否沿用，确认后才能写入
- 用户提供凭据后，写入本站点目录的 `credentials.json`（gitignored）：

```json
{ "email": "user@example.com", "password": "..." }
```

**禁止**把凭据写进脚本源码、文档或任何 git 跟踪的文件。

公开站（无登录墙）跳过本步，直接进第 3 步（命令去掉 `--storage-state`）。

## 第 2 步：登录捕获（生成 auth.json）

### A. 自动登录（默认先试）

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/login-capture.mjs --url <登录后入口页URL>
```

> 技能目录相对仓库根固定；从 `workspace/<站点名>/` 运行时路径为 `../../.claude/skills/uiforge-site-clone/scripts/login-capture.mjs`，下同以仓库内实际相对路径为准。

脚本行为（v1.4 起，适配常驻轮询的 SPA 与蜜罐/隐藏按钮形态）：goto 用 domcontentloaded + 等密码框选择器（不用 networkidle，SPA 常驻轮询永不满足）→ 只填**可见**的邮箱/密码框 → 优先点密码框所属 form 里的 submit 按钮（回退可见的同名文本按钮，绝不裸点 `getByRole(name).first()`——会点中壳内隐藏视图里的同名按钮）→ 登录生效判据**任一**：会话 cookie（名字含 session/token/auth）出现、URL 离开登录路径、密码框全部消失。很多 SPA 壳 DOM 常驻隐藏密码表单，「密码框消失」单判据会误报失败。

- 退出码 2 → 凭据错误或表单结构特殊（蜜罐字段、多表单、验证码等）：**回到用户处核对凭据**，必要时人工打开页面确认表单结构，写站点本地变体脚本（参照 workspace/yuzou-workbench/login-capture-local.mjs；经验见 dev-docs/experience/better-auth-spa-login-automation.md）
- 成功标志：输出「登录生效判据: ...」并列出命中的判据，`auth.json` 已保存

### B. 人工登录（自动走不通时）

命中以下任一情形就**别再跟用户来回试凭据**，直接转人工登录：

- 登录页只有短信验证码 / 微信扫码 / 滑块，没有密码表单
- 前端对账号格式写死（如只接受手机号/邮箱），用户给的用户名连请求都发不出去
- 用户表示"手机号在哪里填，我自己来"

先花一分钟用 curl 探后端，确认账号是压根不存在还是只是前端拦了（佐糖实例：`POST /base/passport/v2/login/telephone|email` + `GET /base/passport/v2/validates?telephone=`）：

```json
{"status":11000,"message":"User not exist"}      // 账号不存在，试别的凭据没意义
{"status":200,"data":{"state":0}}                // 未注册
```

然后：

```bash
cd workspace/<站点名>
nohup node ../../.claude/skills/uiforge-site-clone/scripts/manual-login.mjs \
  --url https://site/login [--out auth.json] [--profile ./chrome-profile] > manual-login.log 2>&1 &

# 提示用户在弹出的窗口里自己完成注册/登录（验证码、扫码都由用户处理）
# 用户说「登录成功了」后：
echo ok > save-state.txt      # 触发保存，脚本打印 SAVED / COOKIES / PAGES / LOCALSTORAGE_KEYS
```

- 脚本用 persistent context（`./chrome-profile`，已在 gitignore），窗口关闭也会自动尝试保存
- 同时导出 `ls-dump.json`（localStorage 全量），第 6 步注入登录态种子可直接用
- 保存后立刻 grep 一下 `ls-dump.json` 里的用户信息（如 `passport_user_info` 含 api_token / user_id），既能确认登录成功，也能确认登录态到底在 localStorage 还是 cookie

## 第 3 步：带登录态抓取 Archive

```bash
NODE_PATH="$(cygpath -w "$(pwd)/../common")" \
node ../../thirdparties/UIForge/tools/uiforge-archive.mjs <URL> --out-dir ./archive-<站点名> --explore --storage-state ./auth.json
```

- `NODE_PATH` 必须设为 `common` 的绝对路径（git-bash 下用 `cygpath -w` 转换）：UIForge 工具从 cwd 与 NODE_PATH 解析 playwright，站点目录内没有 node_modules
- `--explore` 必须加：抓取过程中自动滚动、点击页内控件，把这些交互触发的 API 数据也录进归档——探索越多，离线回放可用的交互越多
- 结束后关注输出的响应数（scripts/css/data-API/fonts/images 分类计数），登录后抓取的 data/API 载荷应明显多于匿名抓取；明显偏少说明 token 失效，重跑第 2 步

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

> 实战（sgames.org）：43,083 页 → 先问范围 → 只抓主题层 627 页（约 4 小时）；若不问直接全量，需 40+ 小时且会在 Cloudflare 限流处中断。

## 第 3.5 步：路由完整性闭环（必做，别等用户反馈）

**这一步不是可选的。** 回放服务器只服务归档清单里的 URL，清单外的请求一律返回 204 空 body —— 用户点导航就是空白，看上去像「没复刻」。而只抓入口页几乎必然漏：

- 登录态下 `/` 常常直接跳工作台（如 picwish 跳 `/create`），**营销首页从头到尾没被浏览过**，它的上百条站内链接全部漏采
- 工具站/内容站的页脚、博客、API 文档页只在具体页面里才出现链接
- `--explore` 的启发式点击覆盖不到中文菜单多级导航

```bash
cd workspace/<站点名>
node ../../.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs \
  --archive ./archive-<站点名> --state ./auth.json --concurrency 4 --sitemap --max-rounds 6
```

它一轮做五件事：审计归档里**所有 HTML 的站内 href**（+ 可选 sitemap 全集）→ 缺口分片并行抓取 → 合并（自动剔除 301 撞车条目）→ 对全部 HTML 重注入登录态种子 → 再审计。**看到「缺失路由 0」才算完**；每轮都会诞生新链接，让它自己跑 2-6 轮。

- 只要缺口清单：`node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点名>`（退出码 2 表示有缺口）
- 跑完必须 **重启回放服务器**（index.json 启动时一次性载入内存）
- picwish 实战：5 页 → 59 → 199 → sitemap 全集 294 → 367 页 HTML / 8600 条响应 / 缺失 0；没跑这步前用户报的就是「其它链接都没复刻」
- 坑：301/JS 跳转路由会被存成 `index.html` 盖掉首页（见 dev-docs/experience/uiforge-archive-redirect-overwrites-index-html.md）；`fill-routes` 已在合并时剔除，手工合并后要 `grep -o "<title>[^<]*" files/<域名>/index.html` 自查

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

**修复**：把 `auth.json` 里 localStorage 键值做成种子脚本注入镜像入口 HTML（从站点目录运行）：

```bash
cd ..   # 回到 workspace/<站点名>/
node ../../.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs \
  --auth ./auth.json --files ./archive-<站点名>/files --entry <入口页相对路径>
```

`--entry` 是入口 HTML 在 `files/<域名>/` 下的相对路径（如 `console/console.html`）。脚本幂等：已注入自动跳过。刷新回放页面即可看到登录后界面。

## 第 7.5 步：会话 TTL 短的站——每个 URL 前重新登录

better-auth 一类站点的会话绝对有效期可能只有 15~25 分钟。批量抓几十个 URL 时，会话一过期 SPA 就静默跳 `/login`，归档里会塞满登录页壳、API 全覆盖不到（症状：每轮补采只新增个位数条目、`/login` 条目反复出现、回放页面只剩导航）。

判断方法：登录后立刻访问业务路由看正文长度，过 10~20 分钟再用**同一个** `auth.json` 访问同一路由，掉成登录壳的短文本即 TTL 短。

```bash
# 站点本地模板：workspace/yuzou-workbench/recapture-all.mjs（每个 URL 前 login-capture-local.mjs）
# 或者用 fill-routes 的分批 + 每轮重登
node <skill>/scripts/fill-routes.mjs --archive ./archive-<站点> --state ./auth.json   --relogin "node login-capture-local.mjs" --batch 8 --concurrency 2 --sitemap --max-rounds 12
```

## 第 8 步：交互验证与收尾

- **iframe 视图**（`/ops-tools` 这类 → `*-frame?embed=1`）父页只有导航：验收要把 `page.frames()` 的正文合计后再与真站比，只看父页 `innerText` 会把正常页面误判为空白
- 在回放页面至少真实点击一个交互（选项卡、编辑按钮、下拉等），确认弹出/切换的是预期内容——离线回放跑的是原站真实 JS + 缓存数据，交互应与原站一致
- **注意登录态判定**：better-auth 类 cookie 会话站，回放靠 API 响应重放保持登录态（无需 localStorage 种子）；localStorage token 站才需要第 6 步注入
- 汇报：归档路径、响应数、验证结果（渲染 + 交互）、局限（未探索到的交互其 API 数据可能缺失、token 有过期时间）
- 可选下一步：可编辑代码版用 Restore 工具链（`uiforge-detect → uiforge-sourcemap → uiforge-restore`），像素冻结用 `uiforge-freeze`
- **敏感数据**：归档目录含登录态种子和用户数据，确认未被 git 跟踪后再提交任何文件
