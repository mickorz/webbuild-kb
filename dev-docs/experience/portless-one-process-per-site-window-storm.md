# portless 每站一个进程 / 手动启动导致命令行窗口堆积

- 首次遇到：2026-12-09（用户反馈「每次启动网站，每个都会启动一个 portless，导致一大堆命令行」）
- 涉及：portless 0.18.1 + 本项目 preview/reload-replay 启动器

## 现象

用户执行类似命令后：

```
portless

  Proxy is running
  pogglo.localhost (auto-resolves to 127.0.0.1)
  Using port 4791

  -> https://pogglo.localhost

Running: PORT=4791 HOST=127.0.0.1 PORTLESS_URL=https://pogglo.localhost NODE_EXTRA_CA_CERTS="...\ca.pem" node serve.mjs

  UIForge replay → http://localhost:4791  (7266 responses, https://pogglo.com/)
```

每启一个站点就多一个前台命令行窗口，站多了以后窗口/进程一堆。

## 排查结论（两件事，要分清）

### 1. 「每站一个 portless 进程」是 portless 的设计，不是 bug

实测进程树（15 个站点）：

```
15876  node cli.js proxy start --foreground        ← 全局 proxy（1 个）
30424  node cli.js playmyai node serve.mjs         ← 站点路由（每站 1 个）
39256  node serve.mjs                              ← 实际回放服务（每站 1 个）
...
```

即：**1 个 proxy + 每站点 2 个 node 进程**。15 站 = 31 个 node 进程，属于预期。
portless 的「路由」本身就是一个常驻进程（`portless <name> <cmd>`），没有集中式路由表。

## 2. 「一大堆命令行窗口」来自 portless 上游的 Windows 缺陷（已修）

**真根因**（不是我们脚本的参数问题）：portless 启动实际命令时，`spawn` 的 Windows 分支**没有 `windowsHide`**：

```ts
// packages/portless/src/cli-utils.ts（v0.19.1 的 spawnChild）
if (isWindows) {
  child = plan.kind === "direct"
    ? spawn(plan.file, plan.args, { stdio, env, cwd })        // ← 无 windowsHide
    : spawn(comSpec, ["/d", "/v:off", "/s", "/c", plan.commandLine], {
        stdio, env, cwd, windowsVerbatimArguments: true,      // ← 无 windowsHide
      })
} else {
  child = spawn("/bin/sh", ["-c", ...], { stdio, env, cwd, detached: true })  // Unix 有 detached
}
```

即：上游只处理了 Unix，Windows 下每个 `portless <name> <cmd>` 都会给自己的应用命令开一个控制台。
（v0.18.x 形式相同：`spawn("cmd.exe", ["/d","/s","/c", ...], { stdio: "inherit", env })`）

**修复**（已 push 到自有 fork `mickorz/portless`，commit `fdd68d5`）：两个 Windows 分支都补 `windowsHide: true`。

由于运行的是**全局安装的**副本（`D:\DevTools\npm-global\node_modules\portless\dist\cli.js`），
还需先把该文件同步打上补丁（已改，备份 `cli.js.bak`）。验证：重启站点前后 `cmd` / `node` 的可见窗口数均为 0。

> ⚠️ **升级 portless 会覆盖这个补丁**。要永久生效，从 fork 构建安装：`npm i -g github:mickorz/portless`
> （fork 是 monorepo + Turbo，需先 `pnpm i && pnpm build`）。否则升级后重新手改一遍 `dist/cli.js` 的两个 spawn。

### 本项目启动器仍然做了双保险

三个后台入口均使用 `spawn(..., { detached: true, shell: true, stdio: ['ignore', logFd, logFd], windowsHide: true })`，
所以即使 portless 内部漏了 windowsHide，cmd.exe 也会继承「无控制台」状态而不弹窗 ——
但 portless 自身那个 cmd 层仍可能短暂出现，故上游补丁仍必要。

`portless <name> node serve.mjs` 是**前台阻塞**命令（打印日志、Ctrl+C 才退出）。
从 cmd / PowerShell / VS Code 终端里手动跑，就必然弹一个窗口并一直占着。

## 3. 为什么手跑 `portless` 一定有窗口

`portless <name> node serve.mjs` 是**前台阻塞**命令（打印日志、Ctrl+C 才退出）。
从 cmd / PowerShell / VS Code 终端里手动跑，就必然占一个窗口；叠加上面第 2 条的缺陷，每站还会多开控制台。

| 入口 | 实现 | 会弹窗吗 |
|---|---|---|
| `preview/register.mjs --start` | `spawn(..., { detached: true, shell: true, stdio: ['ignore', logFd, logFd], windowsHide: true })` | 不会 |
| `preview/serve.mjs`（预览页点「打开」按钮 → `/api/site/start`） | 同上，日志进 `portless-serve.log` | 不会 |
| `uiforge-site-clone/scripts/reload-replay.mjs` | 同上（先杀旧实例再起，并探测 HTTP 200） | 不会 |
| **手动** `portless <name> node serve.mjs` | 前台 | **会，且一直占着** |

## 正确用法（不要再手敲 portless）

```bash
# 单个站点：起/重启 + 验证可访问（推荐入口）
node .claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名> --open

# 批量：把所有有归档的站点后台拉起（日志各写 workspace/<站点>/portless-serve.log）
for s in $(ls workspace/); do
  node .claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site "$s" --quiet
done

# 预览页按需启动（最省资源）：先只登记，不常驻
node preview/register.mjs --site <站点名>          # 只写 sites.json
# 之后在 http://127.0.0.1:8900/ 点卡片「打开」→ 自动后台启动该站
```

验证方法（确认没弹窗、且真的能用）：

```bash
powershell -Command "(Get-Process node | Where-Object { \$_.MainWindowHandle -ne 0 }).Count"   # 应为 0
portless list        # 看 active routes
curl -sk -o /dev/null -w "%{http_code}\n" https://pogglo.localhost/   # 200
```

## 如何清理

### 关掉一堆命令行窗口
它们是前台 portless 进程的宿主窗口，直接关窗口即可（对应站点路由会断开，需要时用 `reload-replay` 重新拉起）。

### 停掉某个站点
```bash
powershell -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { \$_.CommandLine -match '<站点名> node serve' } | Select-Object -ExpandProperty ProcessId"
taskkill /F /T /PID <pid>
```

### 只留常用站点常驻
15 站全常驻 ≈ 31 个 node 进程 + 各 20~600MB 内存。建议：
- 常看的两三个站用 `reload-replay` 常驻；
- 其余用预览页按需启动（关浏览器后仍在跑，需手动停）。

## 预防 / 注意事项

1. **永远不要手动前台跑 `portless <name> node serve.mjs`**，用 `reload-replay.mjs` 或预览页按钮。
2. **Windows 隐藏窗口的三个必备参数**：`detached: true` + `windowsHide: true` + `stdio: ['ignore', logFd, logFd]`
   （第三个把 stdout/stderr 重定向到文件，否则子进程可能仍会挂到一个控制台）。
3. **日志去哪了**：后台启动的日志在 `workspace/<站点>/portless-serve.log`，排错就看它（0 字节 = spawn 秒退）。
4. **`portless list` 为空但 proxy 在跑** = 所有站点 serve 进程已停（另一类故障），用批量 `reload-replay` 恢复。
5. **别用「杀全部 node」清理**：会连 proxy、preview 8900、ego 一起杀掉；按命令行精确匹配 PID 单独处理。

## 配套脚本：`scripts/replay-all.mjs`（统一后台管理）

```bash
node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs status            # 每站进程数 + HTTP 码 + 可见窗口数
node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs start             # 全部后台拉起
node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs start --only pogglo,sgames
node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs stop              # 全部停止
```

`status` 会直接告诉你「可见命令行窗口: N 个（应为 0）」，窗口风暴一眼可查。

## 顺带发现：fill-routes 残留碎片吃磁盘

排查时发现 `workspace/xworkmind/` 里有 **785 个 `archive-fill-*` 碎片目录**，共 **1.3G**（主归档 `archive-xworkmind` 本身 855M）。
它们来自 `fill-routes.mjs` 每轮分片抓取的临时目录，正常跑完会清理，中断/崩溃时残留。

危害不只是占空间：选择归档目录的脚本会按「最新修改」或「任意候选」挑中碎片，
导致回放起的是 17 条响应的小碎片而不是真归档（表现为启动成功但页面 599）。

处理：

```bash
cd workspace/<站点>
du -sch archive-fill-* | tail -1        # 先看占多少
rm -rf archive-fill-*                   # 碎片可删；真正的归档是同名的 archive-<站点>
```

选归档目录的正确规则（`replay-all.mjs` 已实现）：
1. 优先 `archive-<站点名>`（或 `archive`）；
2. 否则取 `index.json` **条目最多**的；
3. 永远排除 `archive-fill-*` / `archive-part-*` / `part-*`。

## 后续优化：项目启动器再去掉一层 cmd（2026-12-09）

portless 内部 spawn `node serve.mjs` 时还会经一层 cmd（`planWindowsLaunch` 对非 .exe 命令走 cmd 包装）。
项目启动器（reload-replay / replay-all / register / serve）已改为**直接 node 执行 portless 的 cli.js**：

```js
const cli = portlessCliJs()   // 定位全局 npm 目录下的 portless/dist/cli.js
const child = cli
  ? spawn(process.execPath, [cli, site, 'node', 'serve.mjs'], { cwd, detached: true, stdio: [...], windowsHide: true })
  : spawn(`portless ${site} node serve.mjs`, { cwd, detached: true, shell: true, ... })  // 兜底
```

实测：单站点 cmd 从 3 层降到 1 层（只剩 portless 路由进程自身的包装）；
16 站全启的 cmd 数从 ~47 降到 ~16。站点功能不受影响（portless 路由照常注册，serve 照常回放）。

注意：`portlessCliJs()` 用 `npm root -g` 定位，若全局 npm 目录变更（如切 nvm 版本）会自动兜底回 shell 方式，不会失败。

已改造的四个文件：`reload-replay.mjs`、`replay-all.mjs`、`preview/register.mjs`、`preview/serve.mjs`。

## 终极方案：全链路零 cmd.exe（2026-12-09 完成）

三层都去掉了 cmd.exe：

| 层 | 之前 | 现在 |
|---|---|---|
| 我们的启动器 → portless | spawn('portless <name> ...', { shell: true }) | spawn(node, [portless/cli.js, name, 'node', 'serve.mjs'])，cli.js 用 npm root -g 定位，找不到时回退 shell |
| portless → npm shim（.CMD） | resolveWindowsExecutable 解析到 .CMD → cmd.exe 包装 | .CMD 且同目录有无扩展名 sh 入口 → 直接 node <sh 入口>（npm 为同一 bin 会生成 portless / portless.cmd / portless.ps1 三个文件） |
| portless → 应用（node serve.mjs） | cmd.exe 包装（v0.19.1 起解释器直连，但 .CMD shim 这层还是 cmd） | 同上，直接 node serve.mjs |

实测：replay-all start 后，serve.mjs 的父进程是 portless cli.js（node），站点相关 cmd = 0，两站 200。

注意 npm shim 的形态：npm 全局 bin 会生成三个文件（portless（sh）、portless.cmd、portless.ps1）。
Windows 下 resolveWindowsExecutable 按 PATHEXT 先命中 .CMD；补丁在命中 .CMD/.BAT 时检查同目录同名无扩展文件，
存在则改用 node 直接执行该入口 —— 这比逐个 shim 重写更通用（对所有 npm 全局包生效，不只 portless）。
