# game-clone 脚本目录（按游戏来源分类）

先判定「游戏页属于哪种来源」，再用对应子目录的脚本——每个来源一套独立的处理方法与文件。

| 来源类型 | 子目录 | 模式 | 识别特征 | 入口脚本 |
|---|---|---|---|---|
| 门户 iframe 游戏（crazygames 等） | `crazygames/` | A 网络录制 | 门户页 + 独立 CDN 域 iframe，资源懒加载 | `crazygames/capture-game.mjs` |
| bilibili Toy | `bilibili-toy/` | B 静态源码下载 + 登录墙处理 | URL 为 `www.bilibili.com/toy/<slug>/index.html`，本体在独立域 | `bilibili-toy/capture-game.mjs` |
| pogglo 门户 | `pogglo/` | 从站点归档抽取 | 游戏自托管在 `pogglo.net/play/<slug>/`，已在 `workspace/pogglo/archive-pogglo` 归档里 | `pogglo/extract-from-archive.mjs` |
| 直链单页游戏 | `standalone/` | B 静态源码下载 | URL 直接就是游戏入口（pages.dev 等） | `standalone/capture-game.mjs` |
| GamePix 门户 | `gamepix/` | B 静态源码下载 | `play.gamepix.com/<slug>/embed`，本体在 `games.builds.gamepix.com/<gid>/<version>/`（API 解析），Unity + Addressables | `gamepix/capture-game.mjs` |
| naphop 门户 | `naphop/` | 从站点归档抽取 | 游戏页 `naphop.online/play/<slug>`，Next.js SPA 自带 JS bundle 渲染 canvas/WebGL，资源在 `assets.naphop.online/game-assets/` | `naphop/extract-from-archive.mjs` |
| x282665 门户式静态单页 | `x282665/` | B 静态源码下载 + 剥防嵌 guard | URL `x282665.com/games/<slug>/`，自托管单页、入口 HTML 顶部有 `#frame-guard` 防嵌脚本 | `x282665/capture-game.mjs` |
| itch.io 直链 H5 游戏 | `itch/` | A 网络录制（直链顶层页） | URL `html-classic.itch.zone/html/<id>/index.html`，无门户 iframe，Unity WebGL | `itch/capture-game.mjs` |

公共层 `common/` 与来源无关：

| 文件 | 职责 |
|---|---|
| `common/capture-core.mjs` | 模式 A 录制核心（门户 iframe → 引擎分派 → 写清单） |
| `common/standalone.mjs` | 模式 B 静态源码下载核心（引用解析递归下载 / 本地化外部引用 / 剥顶层跳转 / SPA 兜底过滤） |
| `common/detect.mjs` | 引擎识别（运行时 + 磁盘复核） |
| `common/engines/` | 模式 A 的引擎专用策略（godot / unity / generic） |
| `common/serve-game.mjs` | 本地静态服务（正确 content-type + 404 打印） |

## 新增一种游戏来源

1. 在 `scripts/<来源>/` 建目录，放 `capture-game.mjs`（+ 该来源特有的 helper 文件，如登录检查/候选域探测）和 `README.md`（写明识别特征、必做处理链、坑）
2. 模式 A 来源：调 `captureGame()`（参考 `crazygames/`）
3. 模式 B 来源：调 `captureStatic()`（参考 `bilibili-toy/`、`standalone/`）
4. 来源特有能力（登录、候选域、外部 SDK 列表）放在该来源目录下的独立文件里，不要塞进 `common/`
5. 更新本文件的分类表与 SKILL.md 的分类指引

详细说明见各子目录 `README.md`。
