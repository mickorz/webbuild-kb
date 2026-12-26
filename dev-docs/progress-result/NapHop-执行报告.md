# NapHop 执行报告（naphop.online）

- 日期：2026-12-21
- 站点：https://naphop.online/ （NapHop – 免费浏览器小游戏门户，Next.js App Router + 自研 canvas/WebGL 小游戏，Google OAuth 登录）
- 目录：`workspace-game/naphop/`（游戏站目录约定）
- 回放：https://naphop.localhost/ （已登记 preview/sites.json，pid 复用 reload-replay）

## 一、站点画像

| 项 | 值 |
|---|---|
| 规模 | sitemap 61 个 URL（38 个 `/play/<slug>` 游戏页 + 首页/栏目/博客/条款/更新日志等 23 页） |
| 游戏形态 | 游戏本体是站点自带 JS bundle（`_next/static/immutable/chunks/*.js`，主包 `0im9as92sfqlg.js` 431KB）渲染的 canvas/WebGL 游戏，不是门户 iframe 托管 |
| 游戏资源域 | `assets.naphop.online/game-assets/<hash>/...`（art webp / audio wav.bin·mp3 / models glb.bin / scenes hdr.bin / audio worklet js） |
| API | 同源 `/api/auth/session`、`/api/favorites`、`/api/game-likes`、`/api/rankings/*`、`/api/farm/ticket`；跨域 `naphop-api.aunicall.workers.dev/public/game-opens` |
| 登录 | 头部「Sign in」弹层 → Google OAuth（头像来自 lh3.googleusercontent.com）；登录态是 HttpOnly cookie，ego 的 ls-dump 只能读到 localStorage 里的公开快照键 `naphop.game-opens.snapshot`（非鉴权数据，故未注入种子） |

## 二、执行链路

### NH-1 登录 + 全站归档（2026-12-21）

1. `ego-login.mjs --url https://naphop.online/` 开 ego 空间，用户在 ego 窗口内完成 Google 登录；`--finish` 导出 ls-dump.json（仅公开快照键）+ 关空间。
2. 首页先用 `uiforge-archive.mjs https://naphop.online/ --out-dir ./archive-naphop --explore --ego` 抓入口页（64 条响应）。
3. `reload-replay.mjs --site naphop --open` 立即起回放（https://naphop.localhost/ 200）。
4. `capture-shards.mjs --urls ./urls-rest.txt --out-dir ./archive-naphop --ego --per-url --shards 3` 抓完剩余 60 页：ok=60 failed=0，10.4 分钟，合并 61 个归档 → 273 条条目 / 1990 个文件，合并后自动 localize-origin（83 个文本文件改写 `assets.naphop.online` → `naphop.localhost`）。
5. 审计与体检：
   - `audit-route-coverage.mjs` → 缺失路由 0（61 个 HTML，230 个唯一路由）
   - `verify-replay.mjs --archive ./archive-naphop --base https://naphop.localhost` → 61 路由 **FAIL 0 / WARN 0**（replay-report.md）
   - 登录态证据：回放头部显示「我的账号 · 已登录」，`/api/auth/session`、`/api/favorites`、`/api/rankings/pig?view=total` 均为登录态 200 响应
6. `extract-game-detail-links.mjs --urls ./urls.txt --pattern '^/play/[^/]+/?$'` → `game-detail-urls.txt`（38 条）。

### NH-2 游戏本体下载（离线可玩）

**问题**：抓页面时只录到封面图（`art/play/*.webp`），游戏运行时才懒加载的资源（3D glb 模型、hdr 场景、大部分音频、audio worklet js）都不在归档里，回放点开始玩会 204 空白。

**做法**：`download-game-assets.mjs`（留在站点目录，可重复跑）

1. 扫描归档里 `files/naphop.online` 下 JS/HTML/JSON/TXT 引用的 `/game-assets/...` 路径（159 个，含映射表 + worklet 脚本）
2. 对照磁盘缺 86 个 → 从 `https://assets.naphop.online` 直接下载（公开 CDN，200 可下）
3. 落盘到 `files/assets.naphop.online/...` 并追加 index.json 条目（273 → **359**，缺 359-273=86），按扩展名写 content-type
4. `reload-replay.mjs --site naphop` 重启回放（index.json 启动时载入内存）

结果：159 个游戏资源全齐（+17.0 MB），`curl https://naphop.localhost/game-assets/.../pig-mobile.glb.bin` 200 3.4MB、meadow.hdr.bin 200 1.5MB。

### NH-3 构建一致性重抓（2026-12-21 下午）

拆包前发现归档混了两套 Next.js 构建：31 页引用 `/_next/static/immutable/chunks`、30 页引用 `/_next/static/chunks`（抓取窗口内站点重新部署 + CDN 缓存不同步，真站现在只返回 `static/chunks`）。
处理：`grep -rl 'immutable/'` 列出 31 页 → `capture-shards --urls` 重抓（5.8 分钟，31/31 ok）→ `fast-merge --prefer-new`（条目 359 → **392**）→ `localize-origin` 重写 47 文件 → `download-game-assets` 缺 0 → 重启回放 → `verify-replay` **62 路由 FAIL 0 / WARN 0**。
经验：`dev-docs/experience/uiforge-archive-mixed-nextjs-builds-after-redeploy.md`。

### NH-4 单游戏离线包（game-clone，38 个）

新增来源适配器 `.claude/skills/game-clone/scripts/naphop/extract-from-archive.mjs`（+ README，已登记到 `scripts/README.md` 与 SKILL.md 分类表）：

```bash
node .claude/skills/game-clone/scripts/naphop/extract-from-archive.mjs   --archive ./workspace-game/naphop/archive-naphop --all --out-base ./workspace/game-clone/naphop
```

每包（`workspace/game-clone/naphop/<slug>/`，244 文件 ~28.5MB，38 包共 1.1GB）：
- `index.html`：归档游戏页，`https://naphop.localhost`（含 RSC flight `.` 转义形式）改写为根相对
- `_next/static/chunks` + `media`：当前构建产物（不拷过期 immutable）
- `game-assets/`：全站 159 个资源整包（~26MB）——按游戏名切分不可靠（共用/懒加载），整包换独立可移动
- `api/**`、`public/**`：归档 API 响应按 pathname 落静态文件；`a/` 头像（session.avatar 的 `=s96-c` 与归档文件名 `_s96-c.jpg` 做映射改写）
- `_local.html` / `_manifest.json` / `_capture.json`（引擎均判 three）

实机验证（serve-game + ego）：

| 包 | 结果 |
|---|---|
| `pig`（3D glb） | canvas 1312×950，界面显示「0% 累计已洗」，无游戏资源 404 |
| `balloons`（2D） | 点「开始挑战」后计时运行「8 s · 已扎破 0」，canvas 渲染正常（toDataURL 70KB） |
| `lawn` | 点「开始挑战」进入游戏态，无资源 404 |

`preview/register.mjs --games` 已登记 38 个游戏（预览页游戏分类）。

## 三、实机验证（ego 浏览器）

| 游戏 | 类型 | 验证结果 |
|---|---|---|
| `/play/pig`（给小猪洗澡） | 3D WebGL（glb 模型 + hdr 场景） | canvas 1312×950 挂载；点击画布后有交互响应（进度「0% 累计已洗 · 0」、按钮/操作提示齐全）；页面无错误态 |
| `/play/balloons`（戳气球） | 2D canvas | canvas 挂载，10 秒挑战入口「开始挑战」按钮就绪，玩法说明完整 |

## 四、交付物与提交

| 路径 | 说明 | 入库 |
|---|---|---|
| `workspace-game/naphop/archive-naphop/` | 站点归档（359 条响应，含全部游戏资源 + serve.mjs 回放服务） | gitignored（`workspace-game/*/archive-*/`） |
| `workspace-game/naphop/urls.txt` | sitemap 全集 61 条 | 入库 |
| `workspace-game/naphop/game-detail-urls.txt` | 38 个游戏详情页 URL 清单 | 入库 |
| `workspace-game/naphop/download-game-assets.mjs` | 游戏资源补全脚本（幂等，可重跑） | 入库 |
| `workspace-game/naphop/replay-report.md` | 回放体检报告（61 路由 FAIL 0） | 入库 |
| `workspace-game/naphop/ls-dump.json` / `login-state.json` / `.ego-login.json` | 登录态导出 | gitignored |
| `preview/sites.json` | 登记 `naphop` → https://naphop.localhost/ + 38 个离线游戏条目 | 入库 |
| `workspace/game-clone/naphop/<slug>/`（38 个） | 单游戏独立离线包（1.1GB） | gitignored（`workspace/game-clone/*/*/`） |
| `.claude/skills/game-clone/scripts/naphop/` | 新来源适配器（extract-from-archive.mjs + README） | 入库 |

## 五、局限与遗留

- 登录态是 HttpOnly cookie，回放靠录到的登录态 API 响应（session/favorites/rankings）复现「已登录」；换账号/登出态视图未采集
- 游戏内多人联机（pig-farm 多人版等）依赖实时后端，离线回放只保证单机玩法与静态资源
- 排行/提交分数类写接口为录制响应回放，不产生真实写入
- 单游戏包内导航到别的游戏（`/play/<other>`、首页/栏目页）会 404：单包只保证当前游戏可玩
- 单包内 `game-assets` 是整包拷贝（~26MB/包），未按游戏瘦身；38 包合计 1.1GB
- 包内 `api/auth/session` 是录制的登录态响应（含账号昵称与头像，包目录已 gitignore）
