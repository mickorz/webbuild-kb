# webbuild-kb

网站构建知识库。以 git submodule 形式聚合三个开源工具，覆盖从「抓取还原网站」到「让 AI 操作浏览器」的完整链路：

1. 用 browser-bridge 让 AI 代理驱动真实浏览器；
2. 用 PrprprWarp / UIForge 把目标网站捕获为可离线回放、可编辑的结构化副本；
3. 基于捕获结果分析、复刻和重建网站。

## 第三方仓库（thirdparties）

| 子模块 | 源仓库 | 简介 |
|---|---|---|
| [PrprprWarp](thirdparties/PrprprWarp) | [StarsailsClover/PrprprWarp](https://github.com/StarsailsClover/PrprprWarp) | Chrome/Edge MV3 扩展，把网页捕获为结构化离线镜像（Snapshot 静态快照 + Live 本地服务器回放），包含 DOM 序列化、网络响应捕获、React 分析与路由图。 |
| [UIForge](thirdparties/UIForge) | [TaewoooPark/UIForge](https://github.com/TaewoooPark/UIForge) | 网站克隆工具，三种产物：Archive（离线回放真实 JS 与缓存数据，交互可用）、Freeze（像素级一致的冻结页）、Restore（像素一致、可编辑的 React + Tailwind 还原）。 |
| [browser-bridge](thirdparties/browser-bridge) | [vitalysim/browser-bridge](https://github.com/vitalysim/browser-bridge) | MCP 服务器 + MV3 扩展，让 Claude Code / Codex CLI 等 AI 代理直接控制用户日常登录的 Chrome，提供 78 个工具：浏览操作、DevTools 级网络捕获、安全测试、交互录制与 MP4 导出。 |

## 使用

克隆本仓库并一并拉取所有子模块：

```bash
git clone --recursive https://github.com/mickorz/webbuild-kb.git
```

已克隆但没有拉子模块时：

```bash
git submodule update --init --recursive
```

更新子模块到各自远程最新：

```bash
git submodule update --remote
```

## 本地回放访问（portless）

克隆站点的离线回放统一通过 [portless](https://github.com/vercel-labs/portless) 访问：每个站点获得固定的 `https://<站名>.localhost` 域名，端口由 portless 自动分配，多个回放服务器可同时运行而互不冲突（不再依赖固定端口号）。

首次使用（一次性，需要 Node.js 24+）：

```bash
npm install -g portless
```

启动某个站点的回放：

```bash
# 方式一：仓库根目录的 open.bat，默认 bishuxiezuo，可传站点名
open.bat bishuxiezuo

# 方式二：手动在归档目录启动
cd workspace/<站点>/<归档目录>
portless <站点名> node serve.mjs
# 浏览器打开 https://<站点名>.localhost/
```

约定：`workspace/<站点>/` 下的站点以其目录名作为 portless 路由名（如 `bishuxiezuo` → `https://bishuxiezuo.localhost`）。首次以 HTTPS 启动时 portless 会创建本地 CA 并请求管理员授权写入系统信任存储，之后浏览器即可直接信任 `*.localhost` 证书。

诊断：`portless list` 查看活动路由，`portless doctor` 排查访问问题。

### 预览页：一眼看到所有已克隆站点

预览页由后台守护进程托管（daemon 默认服务就是 preview）：

```bash
node preview/daemon.mjs start     # 后台启动（幂等；已运行直接返回）
node preview/daemon.mjs status     # 进程 + 真实 HTTP 健康检查
node preview/daemon.mjs restart
node preview/daemon.mjs stop       # 只结束记录的 pid，不做全量杀进程
node preview/daemon.mjs log -f     # 跟随日志

open.bat                           # 无参数 = 启动守护并打开预览页
```

预览页以卡片列出所有克隆站点（标题、技术栈、克隆规模、入口路径、回放版本），每张卡片的「打开 →」直接跳 `https://<站点名>.localhost/<入口>`（新标签页），并提供「复制启动命令」。

- 站点清单：`preview/sites.json`。**采集完成后用脚本自动登记**（不要手改条目数）：
  ```bash
  node preview/register.mjs --site <站点名> --start   # 登记 + 立即拉起 portless 路由
  node preview/register.mjs --scan                    # 批量刷新/补齐 workspace 下所有站点
  ```
  脚本会定位含 `index.json` 的归档目录、统计条目与 API 端点数、从归档 `start` 推导入口路径，并保留 `tech`/`replay`/`note` 等人工字段。skill（`uiforge-site-clone`）的主流程已把这一步列为收尾必做。
- 状态点：绿色=该站回放正在运行；灰色=未启动。**探测由预览服务在服务端完成**（`GET /api/site/status?site=<名>`：拉取页面并校验 marker），因此不受 CORS 限制——浏览器直连探测对不发 CORS 头的站点（如 python 复刻站）会误判，而 `no-cors` 又会被 portless 代理的错误页骗成"成功"
- 非归档站点：若某站的归档不在这台机器上（如 `yuzou-workbench` 在另一台机器采集），可在 `sites.json` 里给它写 `serveDir` + `serveCmd` 指向仓库内的等价产物（复刻站），预览页照样能按需启动
- 回放目录识别：必须**同时**有 `serve.mjs` 与 `index.json` 的目录才算可启动——站点根目录可能留着一份需要同目录 `index.json` 的旧 `serve.mjs`，在根目录启动会立刻 ENOENT 崩溃（`gameuidatabase` 踩过）
- **点击未启动的站点会自动拉起回放**：页面调用预览服务 `GET /api/site/start?site=<名>`，由它在该站目录执行 `portless <名> node serve.mjs`（站名白名单来自 `sites.json`，不接受任意命令），路由注册成功后跳到目标地址；归档不在本机的站点（如 yuzou）会直接提示原因而不是打开一个 404
- 预览页本身是零依赖静态服务：`node preview/serve.mjs [--port 8900]`；daemon 只是替它做后台托管（pid/日志在 `preview/.run/`，不入库）
- 开机自启（已支持，用户级、无需管理员）：
  ```bash
  node preview/autostart.mjs on       # 写入启动目录的隐藏窗口影子脚本
  node preview/autostart.mjs status   # 查看是否安装、指向哪个仓库路径
  node preview/autostart.mjs off      # 卸载
  ```
  实现方式：在 `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\` 放一个 `webbuild-preview.vbs`，登录时以隐藏窗口调用 `daemon.mjs start`（幂等，重复登录不会起多实例）。仓库换路径后重新执行一次 `on` 即可。

## 说明

- 三个子模块均为第三方开源项目的只读镜像，本仓库不修改其源码；各自的许可协议以其仓库为准。
- 子模块锁定在特定 commit，更新需显式执行上述命令，保证知识库状态可复现。
