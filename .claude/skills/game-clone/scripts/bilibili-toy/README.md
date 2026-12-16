# 来源类型：bilibili Toy（登录壳门户 + 独立域静态 SPA）

识别特征：URL 形如 `https://www.bilibili.com/toy/<slug>/index.html`。

## 必做处理链（b 站类型游戏都要照做）

1. **登录检查（先做）**：门户页有登录墙，未登录只返回「登录提示」页。
   `login-check.mjs` 用 ego 浏览器打开门户页查 `nav.isLogin` + 登录提示判定；
   未登录 → `openLoginSpace()` 开 ego 空间 `bilibili-login` 并 handOff → 打印提示让用户**去 ego 浏览器完成登录**，退出码 3；登录后重跑本命令。
   登录态在 ego profile 内（不用 Playwright 登录、不落盘 auth.json）。
2. **候选域探测**：游戏本体不在 bilibili.com，在独立域；按顺序探测：
   - `https://www.bebox.net/toy/<slug>/index.html`（toy-host.js 声明的线上 origin，实测可达）
   - `https://www.bilibilitoy.com/toy/<slug>/index.html`（备用；本机网络实测连接被重置）
   取第一个 200 且不是登录提示页的 HTML（`origin-resolve.mjs`）。
3. **静态源码下载**（`common/standalone.mjs`，模式 B）：
   - 只下游戏本体源码，**不下 bilibili 门户网页**
   - 入口 HTML + 同域静态资源递归落盘
   - 外部 SDK `https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js` 本地化到 `vendor/s1.hdslb.com/...` 并改写 HTML 引用
   - **剥掉顶层防嵌跳转**：入口 HTML 内置 `if(window.self===window.top){window.location.replace("https://www.bilibili.com/toy/<slug>/index.html")}`，不剥掉直接开 `index.html` 会跳回 bilibili（`_capture.json.strippedRedirects` 记录条数）
4. **验证**：
   - 走 http（`serve-game.mjs`，`/` 或 `_local.html` 或 `/index.html` 都行；`file://` 下 ES module 会被拦）
   - 直接开 `/index.html` 不应跳回 bilibili；无 404；canvas/界面正常；点开始可交互

## 文件

| 文件 | 职责 |
|---|---|
| `capture-game.mjs` | 入口编排：登录检查 → 候选域 → `captureStatic()` |
| `login-check.mjs` | ego 登录态检测 / 开登录空间 handOff / 清理旧登录空间 |
| `origin-resolve.mjs` | 游戏本体候选域探测（bebox → bilibilitoy） |

## 用法

```bash
node scripts/bilibili-toy/capture-game.mjs \
  --url https://www.bilibili.com/toy/<slug>/index.html \
  --out ../../workspace/game-clone/standalone/<slug>
# 首次未登录会开 ego 空间并提示去 ego 浏览器登录（退出码 3），登完重跑同一条命令
# 选项：--skip-login-check（纯静态源码，不需要登录态）  --slug <名字>
```

## 坑

- 入口 HTML 里有「各引擎全局变量探针」（同时提到 unity/godot/pixi/three），引擎识别要避开入口 HTML、只看游戏脚本（`standalone.mjs` 已处理）
- 门户页 iframe 在登录态下也未必能访问（本机 `bilibilitoy.com` 被重置），所以走备用域直接下本体
- 双层外壳：门户页 → iframe 游戏页；不要误把门户页当游戏源码
