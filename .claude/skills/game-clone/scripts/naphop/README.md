# 来源类型：naphop（Next.js 小游戏门户，从站点归档抽取）

识别特征：游戏页 `https://naphop.online/play/<slug>`（38 个），门户是 Next.js App Router SPA。
**游戏本体不是 iframe / 独立 CDN 域**：全部游戏代码在站点自带 JS bundle（`/_next/static/chunks/*.js`，主包 ~430KB）里，
用 canvas / WebGL（部分 Three.js + glb 模型 + hdr 场景）渲染；资源在 `assets.naphop.online/game-assets/<hash>/…`
（封面 art webp、音频 wav.bin/mp3、模型 glb.bin、场景 hdr.bin、audio worklet js）。

## 前置：站点归档里必须已补齐游戏资源

抓页面只录到封面图（`art/play/*.webp`），运行时才懒加载的模型/场景/音频/worklet 不在归档里。
先把归档里的 159 个 `/game-assets/` 引用补全（缺啥从 `assets.naphop.online` 下载并写 index.json）：

```bash
cd ../../workspace-game/naphop && node download-game-assets.mjs     # 幂等，缺 0 就 0 下载
```

## 抽取（strategy: archive-extract）

```bash
# 全量 38 个（输出 workspace/game-clone/naphop/<slug>/）
node scripts/naphop/extract-from-archive.mjs \
  --archive ../../workspace-game/naphop/archive-naphop \
  --all --out-base ../../workspace/game-clone/naphop

# 单个
node scripts/naphop/extract-from-archive.mjs --archive <archive-naphop> \
  --slug lawn --out ../../workspace/game-clone/naphop/lawn
```

每包落盘内容：

| 内容 | 来源 |
|---|---|
| `index.html` | 归档 `play/<slug>.html`，`https://naphop.localhost`（含 RSC flight 里的 `\u002e` 转义形式）改写为**根相对** |
| `_next/static/chunks` + `media` | 当前构建产物（不拷过期的 `immutable` 目录） |
| `game-assets/` | **全站 159 个资源整包拷贝**（~26MB）——按 slug 名静态切分不可靠（`audio/arcade/*`、模型/场景被多个游戏共用，且首页卡片也引用别的游戏封面），整包拷换来每包独立可移动 |
| `api/**`（`/public/**`） | 归档里录制的 API 响应按 pathname 落成无扩展名静态文件（`/api/auth/session`、`/api/favorites`、`/api/game-likes`、`/api/rankings/<slug>`、`/public/game-opens` 等，`serve-game` 不看 query / method） |
| `a/` | 登录头像；`session.avatar` 的 `=<size>` 后缀与归档文件名（`_<size>.jpg`）不一致，脚本会做映射改写 |
| `_local.html` / `_manifest.json` / `_capture.json` | 启动壳（iframe）/ 文件清单 / 元数据（引擎由 `common/detect.mjs` 判为 three） |

## 验证

```bash
node scripts/common/serve-game.mjs --dir ../../workspace/game-clone/naphop/pig --port 8912 --no-open
# ego 打开 http://127.0.0.1:8912/ ：iframe 内 canvas 1312×950、无游戏资源 404
```

## 坑

- **单包 ~28.5MB × 38 = 1.1GB**：资源是整包拷贝的（见上表），不是每游戏瘦身版
- 页面里导航到别的游戏（`/play/<other>`、首页/栏目页等）在单包里 404 —— 单包只保证当前游戏可玩
- `cdn-cgi/rum`（Cloudflare beacon）404 无害，可忽略；`serve-game` 会打印所有 404
- cookie 弹层会拦截点击：ego 验证先点「拒绝可选项」再点「开始挑战」
- 归档里可能混有两套构建（`static/chunks` 与 `static/immutable/chunks`）——若站点重新部署，先重抓引用旧构建的页面（合并 `--prefer-new`）再抽取，否则单包里 `_next` 目录和 HTML 对不上
