# 游戏门户站复刻：跨域 iframe 游戏本体漏抓与审计误报三连

- 首次遇到：2026-12-04（克隆 pogglo.com，Astro 静态游戏门户，游戏本体在 pogglo.net 跨域 iframe 里）
- 涉及工具：`uiforge-archive.mjs` / `audit-route-coverage.mjs` / 自建 capture-all.mjs

## 现象一：门户复刻了，但游戏全是空的

抓完门户全域 675 页（缺失路由 0）后回放，游戏页 `/cccrayfish/2048/` 渲染正常，但 iframe 游戏黑屏——归档里 **pogglo.net 条目数为 0**。抓门户页时 Playwright 虽然加载了 iframe，uiforge-archive 没有把跨域 iframe 的响应记进归档。

## 解决：按 iframe src 清单补抓 + 绝对 URL 改写为相对路径

1. **提取清单**：归档里所有门户 HTML grep 出 iframe 的游戏 URL：

   ```bash
   grep -rhoE 'https://pogglo\.net/play/[a-z0-9-]+/' archive/files/<主域>/ | sort -u > urls-net.txt
   ```

2. **补抓**：对游戏域逐 URL 跑 uiforge-archive（单页 ~11 秒，211 URL 分 4 片并行约 25 分钟），merge-archives 并回主归档（+2954 条）。

3. **改写回放入口（关键）**：iframe 的 `src="https://pogglo.net/play/xxx/"` 是绝对 URL，回放时浏览器会打到线上而不是回放服务器。把归档里主域所有 HTML 批量替换：

   ```bash
   grep -rl "pogglo.net" archive/files/<主域>/ | while read f; do sed -i 's|https://pogglo\.net/|/|g' "$f"; done
   ```

   serve 的 byPath 只按 **pathname** 匹配（不分 host），游戏本体条目的 pathname `/play/xxx/` 与改写后的相对路径天然对上。游戏内部相对引用（`js/game_manager.js`）解析到 `/play/xxx/js/...` 同样命中。

4. 验证：游戏 frame 加载 `http://localhost:8787/play/2048/`，游戏 JS/CSS 全部 200，合成 keydown 触发移动+合并（游戏逻辑可玩）。

## 现象二：headless 下 iframe 惰性加载不触发（真站也一样）

门户的 iframe 是惰性加载：HTML 里 `<iframe data-src="…">`，由页面 JS（IntersectionObserver 类逻辑）在合适时机置 `src`。实测**真站在无头 Playwright 里滚动 + 等 11 秒也不触发**（src 仍空）。这不是回放缺陷——验证回放时手动 `setAttribute('src', data-src)` 模拟触发后的状态即可，真实用户浏览器会正常加载。

## 现象三：audit-route-coverage 误报三类（文件名反推 vs entry pathname）

审计脚本原来用 `files/<主域>/` 下的 **.html 文件名**反推已捕获路由，与真实 URL 有三种系统性错位：

| 误报类型 | 例子 | 文件名形态 vs URL |
|---|---|---|
| 目录式布局 | `/publish/` | `publish/index.html` 只生成 `/publish/index` 形式，匹配不上 `/publish/` |
| 非 HTML 入口改名 | `/site.webmanifest` | 落盘为 `site.webmanifest.json`（内容包裹 JSON viewer） |
| 中文 slug 百分号转码 | `/shihaitian97/car-circle-%E5%A4%8D%E5%88%BB/` | 落盘 `car-circle-_E5_A4_8D_E5_88_BB`（%XX → _XX） |

前两类会**永远缺失**（补抓也不消），第三类同理。而 serve 的 byPath 用的是 index.json entry 的 `new URL(e.url).pathname`（编码原样），回放完全正常——误报纯粹在审计侧。

**修复（已进脚本）**：captured 集合改为两路合并——直接读 `index.json` 所有 entry 的 pathname（权威，回放命中就以它为准）+ 原文件名推导（formsOf 增加 `xxx/index.html → /xxx` 与 `/xxx/` 形式兜底）。另排除 `%7B`（JS 模板字符串伪链接）与 `/cdn-cgi/`（Cloudflare 内部路径）。

顺带修了 fill-routes.mjs 同样的目录式布局误报，否则它每轮都会把已抓页面当缺口重抓。

## 现象四（姊妹坑）：非 HTML 入口 URL 的 file 分配错乱覆盖首页

对 `https://pogglo.com/site.webmanifest` 直接跑 uiforge-archive（capture-all 补抓清单里含它），产出条目 `url=site.webmanifest` 但 **file 被分配成 `pogglo.com/index.html`**，capture-all 的 cpSync 把 801 字节的 manifest JSON 包裹页写进主归档 index.html——回放首页变成 manifest 内容。属「301 路由覆盖首页」（uiforge-archive-redirect-overwrites-index-html.md）的姊妹变体：**根因同族（归档条目 file 分配错乱覆盖 index.html），触发源不同（非 HTML 入口 URL 而非重定向路由）**。

修复三步（同原经验）：从真站 curl 回首页覆写 index.html → 修正 index.json 里该 entry 的 file 指向独立文件（site.webmanifest.json 抓取时已正确落盘）→ **重启 serve.mjs**（index.json 启动时一次性载入内存）。

## 预防/注意事项

- 复刻门户/聚合类站点前先看内容载体：**主域页面 + 跨域 iframe 内容**是两个采集面，只抓主域必然漏核心内容
- 补抓清单里混入非页面 URL（webmanifest、纯资源）要小心 file 覆盖；抓完 `grep -o "<title>[^<]*" files/<主域>/index.html` 自查首页是否被顶
- 审计「缺失 > 0」先分清三类：真缺口（补抓能消）、伪链接（`%7B` 模板串，排除）、文件名错位误报（修 captured 判定）

## 补充（2026-12-04 同站二轮）：外部资源域引用改写与全量普查

游戏本体入库后还剩一层：**游戏/门户 HTML 里的第三方资源域引用仍是绝对 URL**（fonts.googleapis/gstatic、unpkg、cdn.jsdelivr、cdnjs、img.pogglo.com 图片 CDN、ghbtns GitHub 徽章），回放时照样远程加载——有网能看能玩，但不离线。而这些资源**大多早已被采集进归档**（各域条目在 index.json 里），只是引用没改写。

**批量改写**（只改归档已收录域，未收录的保持远程——改写了反而从「远程成功」变「本地 204 失败」）：

```bash
# 只对文本文件 sed，二进制不碰；改写形态 https://<域>/<path> → /<path>（serve byPath 不分 host，直接命中）
grep -rl "https://img\.pogglo\.com/" --include="*.html" --include="*.js" --include="*.css" --include="*.json" files/ \
  | while read f; do sed -i 's|https://img\.pogglo\.com/|/|g' "$f"; done
```

改写前先查 **pathname 冲突**：外部域的 pathname 集合与主域路由集合求交集（实测 510 vs 主域路由 0 冲突）；serve byPath 是「后写者赢」的 Map，冲突会互相覆盖 entry。

**全量普查**（回答「所有游戏是否都在本地」）：遍历每个游戏目录 index.html，提取 src/href 引用与归档 pathname 集合比对。普查脚本有三个坑：

1. 改写后的**根路径引用**（`/css2?family=`、`/npm/three@0.128.0/...`）不能拼游戏目录前缀——它们本来就是归档里外部域条目的 pathname
2. JS 模板串引用（`${SPRITES.flag}`）要排除
3. 缺失清单里 **favicon/manifest/apple-touch-icon 类占大头**（纯装饰，原站引用但抓取时浏览器也不会全请求），真正影响运行的是 three.js 库文件、游戏主 bundle 这类

实测 pogglo：93 条初报缺失 → 修正误报后真缺失仅 2 条（一条是原站就 404 的字体，一条 three.js 从 unpkg 补抓）。另有**运行期懒加载资源**静态普查扫不到（如 cat-pizza 的 game.bundle.js 4MB，游戏启动后才 fetch）——实测发现 204 后单独 curl 补抓并登记 index.json entry。

**改写后残留的远程请求属预期**：Unity 云遥测（config.uca/cdp.cloud.unity3d.com，上报类不可静态化）、广告分析（GTM/ahrefs/doubleclick）、个别 JS 运行期动态构造的 URL（block-drop 的 GitHub 徽章，装饰性）。这些请求失败不影响游戏运行。
