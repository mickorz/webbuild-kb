# Pogglo-执行报告（pogglo.com 全站复刻）

- 执行日期：2026-12-04
- 目标站点：https://pogglo.com/（AI 制作浏览器游戏门户，Astro 静态站，公开访问无登录墙；游戏本体在跨域 iframe pogglo.net）
- 归档位置：`workspace/pogglo/archive-pogglo/`（665MB，gitignored）
- 回放地址：`http://localhost:8787/`（`cd workspace/pogglo/archive-pogglo && node serve.mjs`）；portless 已登记 `https://pogglo.localhost/`

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 响应条目 | **7266 条**（游戏本体补抓 405 条 + 首轮 6861 条） |
| 门户 HTML（pogglo.com） | 685 个 / 2598 唯一路由（含 /login/、21 分类页、8 语言博客、261+ 游戏页） |
| 游戏本体条目（pogglo.net /play/*） | 3218 条（211 个游戏） |
| 外部资源域本地化 | 10 个域（img.pogglo.com 622 / fonts.gstatic 43 / unpkg 16 / jsdelivr 9 / ghbtns 等）引用批量改写为相对路径，618 个文件；改写后 pathname 冲突检查 0 |
| 路由审计 | **缺失 0**（`audit-route-coverage.mjs` 退出码 0） |
| 登录态种子 | 不需要（公开站） |

## 执行过程

1. **探测**：首页 400KB HTML 直出、sitemap.xml 673 条 `<loc>`（261 游戏页 + 8 语言博客 + 分类/静态页）；游戏页 iframe 指向 `https://pogglo.net/play/<slug>/`。判定公开站，跳过登录捕获。
2. **入口抓取**：`uiforge-archive.mjs https://pogglo.com/ --explore`，98 条响应。
3. **fill-routes 首试失败**：`--sitemap --concurrency 6` 第 1 轮 675 条待补只合并 +131 条且永不收敛。定位根因为 uiforge-archive 对已存在 out-dir 覆盖式重写 index.json，fill-routes 分片串行复用同一目录导致每片只剩最后一个 URL 的条目（详见 dev-docs/experience/uiforge-fill-routes-shard-overwrite-index-json.md）。
4. **改用 capture-all 分片并行**：672 URL 分 8 片 × 8 进程并行（~35 分钟）+ merge-archives 合并 → +3933 条 / 4162 条。
5. **缺口收敛**：audit 690（审计脚本目录式布局误报）→ 修脚本 → 20 → 补抓 /login/、/made-with/ 家族、/ai-made-games/（301 到 /en/ 版已覆盖）、中文 slug 游戏页 → 16 → 补抓 8 语言版 /made-with/gemini/ → **缺失 0**。
6. **游戏本体补抓**：归档 grep 出 211 个 `pogglo.net/play/` URL，4 片并行抓取合并（+2954 条）；门户 HTML 批量 sed 把 `https://pogglo.net/` 改写为相对路径 `/`，serve 按 pathname 命中游戏条目。
7. **首页被覆盖修复**：补抓清单里的 site.webmanifest 把 801 字节 JSON 包裹页写进了 `files/pogglo.com/index.html`（file 分配错乱，姊妹坑）。从真站 curl 回首页（401KB）覆写、index.json 里该 entry 改指 `site.webmanifest.json`、重启 serve。详见 dev-docs/experience/uiforge-portal-crossdomain-iframe-games.md 现象四。
8. **外部资源域本地化（用户回访提问后二轮加固）**：实测发现字体/CDN 模块/门户图片 CDN（img.pogglo.com）虽已入库但引用是绝对 URL → 回放时远程加载。批量改写 10 个已收录域（618 文件），pathname 冲突检查 0；全量普查 208 个游戏入口 HTML 引用 → 修正误报后真缺失仅 2 条（three.js 从 unpkg 补抓，另一条原站就 404）；cat-pizza 运行期懒加载的 4MB game.bundle.js 实测 204 后单独补抓。复测：首页 84 请求全本地；void-collapse/cat-pizza/2048 串测 31 请求全本地、0 缺失、0 非遥测外部。

## 验证结果（真实浏览器 + Playwright 冒烟）

| 检查项 | 结果 |
|---|---|
| 首页渲染 | ✓ `GET /` 402KB，title「Pogglo — Play free AI-made browser games」，正文 94.5K 字符，游戏卡片在 |
| 分类页 /c/puzzle/ | ✓ 200，15.9K 字符 |
| 登录页 /login/、中文博客 /zh/blog/、webmanifest | ✓ 均 200 |
| 游戏页 /cccrayfish/2048/ | ✓ title 正确，iframe 从回放加载 `localhost:8787/play/2048/`，游戏 JS/CSS 全 200 |
| 游戏 2048 逻辑 | ✓ frame 内合成 keydown 触发移动 + 合并（tile 3→2）；无头 CDP 键盘路由不进 iframe 为自动化环境行为（真站 headless 同样如此），真人浏览器点击游戏区后方向键可玩 |
| 主题切换 | ✓ `#themeBtn` 点击 data-theme light → dark（含持久化逻辑） |
| 随机游戏按钮 | ✓ `#randomBtn` 点击跳转 /coder/saltline/（随机选择 + 站内导航 + 目标页渲染） |
| 控制台错误 | ✓ 0 条阻塞级错误 |
| 本地化复测（二轮） | ✓ 首页 84 请求全本地；8 游戏抽样 + 全量普查（208 游戏 / 96 条静态引用）：204 缺失 0；残留远程仅 Unity 云遥测、广告分析、block-drop 运行期构造的 GitHub 徽章（装饰性，失败无碍） |
| git | ✓ archive-*/ 被 .gitignore 覆盖，凭据无（公开站） |

## 工具改动（进 skill）

- `audit-route-coverage.mjs`：captured 判定改为「index.json entry pathname（权威）+ 文件名推导（补目录式 index.html 形式）」；排除 `%7B` 模板串与 `/cdn-cgi/`
- `fill-routes.mjs`：审计同步修目录式布局匹配

## 经验索引

- dev-docs/experience/uiforge-fill-routes-shard-overwrite-index-json.md — fill-routes 大站失效根因与 capture-all 分片替代方案（含 `tr '\n' ' '` 参数拼接坑）
- dev-docs/experience/uiforge-portal-crossdomain-iframe-games.md — 门户站跨域 iframe 游戏本体漏抓/补抓/相对路径改写、audit 误报三连、webmanifest 覆盖首页姊妹坑
- dev-docs/experience/uiforge-archive-redirect-overwrites-index-html.md — 已追加非 HTML 入口 URL 变体

## 局限与遗留

- 游戏 iframe 惰性加载在无头/自动化环境下不触发（真站一致）；回放数据完整，真人浏览器正常。若某游戏点击「Play」类按钮才能出帧，属站点交互设计，回放一致。
- 广告相关条目（doubleclick/recaptcha/adtrafficquality）在归档内为采集瞬间快照，回放仅静态重放；断网时广告位空白但游戏与门户功能不受影响。
- 部分 pogglo.net 游戏若运行期请求清单外资源会 204（本次 211 游戏为入口页级抓取，`--explore` 已预热滚动与页内控件；深度交互如多关卡/存档读写未逐一触发）。
- 多语言页面按 sitemap 全集抓取（685 HTML 已含 8 语言博客与分类），未单独验证每语言渲染。
