# clone-yuzou-workbench —— 宇宙第一工作台网站克隆

克隆自 https://yuzoudiyigongzuotai.cn/ （「宇宙第一工作台」公众号 AI 写作 / 贴图号 / 创作者 Skill 工作台），克隆时间 2026-11-29。

## 目录结构

| 路径 | 内容 |
|------|------|
| `site/` | 静态镜像：`index.html`（SPA shell）+ `static/`（289 个文件，13M：全部 JS/CSS/字体/图片） |
| `pages/` | 41 个路由的**登录态渲染后 HTML 快照**原始产物（save_artifact JSON 包裹格式，8.5M） |
| `replica/` | **可浏览复刻站**：快照解包 + 剥离脚本后的静态页（41 页） |
| `build_replica.py` | 快照 → 复刻站构建脚本（解 JSON 包裹、剥 `<script>`） |
| `serve-clone.py` | 复刻站路由服务器：按路由返回对应页面，`/workbench` 307、`/one-click-image` 404 对齐真站 |
| `routes.txt` | 服务端 sitemap 路由清单 |
| `routes-nav.txt` | 前端导航（routes.js APP_NAV）路由清单 |
| `all-routes.txt` | 两者合并去重（41 项） |
| `api-endpoints.txt` | 从全部 JS 提取的 106 个 `/api/*` 端点及引用次数 |
| `static-urls*.txt` | 静态资源引用清单（抓取中间产物） |
| `cookies.txt` | 登录会话 cookie（**已 gitignore，勿提交勿外传**） |

## 本地查看（复刻站，推荐）

```bash
python3 serve-clone.py 8742
# 打开 http://127.0.0.1:8742/
```

每个子路由返回**登录态渲染完成的快照页**（已剥脚本），子页面内容、导航高亮、热点/超市等数据全部与抓取时一致；
站内链接可正常跳转浏览。冒烟验收：41 路由全部 200，tie-tu / hotspots / market 与真站视觉一致。

若要跑原始壳（JS 活的）：`cd site && python3 -m http.server 8743`——但无后端，会弹登录墙，仅供分析代码。

### 快照格式坑（复现时注意）

1. `save_artifact(kind:html)` 存的是 `Script ran on page and returned:` + ` ```json "<html…>"``` 的 JSON 包裹字符串，需 `json.loads` 解包（build_replica.py 已处理）。
2. SPA 视图面板靠 hidden 属性切换，快照内可见状态已烤入；剥离脚本后不影响展示。
3. 页面内部分内容图片是第三方 CDN 外链，离线时不显示（联网正常）。

## 站点技术形态（重要结论）

- **架构**：无构建产物的原生 JS SPA。单一 `index.html` shell + 约 80 个 `/static/*.js` 模块按路由挂载，CSS 按页面拆分。
- **路由**：服务端所有页面路径都返回同一份 shell；`/workbench` 已 307 → `/wechat-plus`；`/one-click-image` 服务端已 404（前端还留有引用）。
- **认证**：`POST /api/auth/login`（JSON email/password，HttpOnly session cookie `__Secure-better-auth.session_token`，better-auth 形态）；另有 Authing OIDC 手机号登录（`/api/auth/authing/login` → `sbhys5fgna21-demo.authing.cn`）。
- **后端**：FastAPI 风格 JSON API（HEAD 请求 405、`{"detail":"Not found"}` 错误形态），nginx/1.24.0 (Ubuntu)。
- **权限**：普通用户 vs admin（`role` 字段），`/api/admin/*`、`/video-factory`、`/video-remix` 等为 adminOnly（本次账号为 user 角色，抓到的是普通用户视角）。
- **登录门禁**：全站强制登录（未登录 302 → `/login?next=...`），但首页等部分视图未登录也可渲染。

## 页面清单（pages/）

首页 home、tie-tu（贴图号）、ops-tools（一键起号）、hotspots（热点广场）、topic-library（选题灵感库）、benchmark（爆款对标）、lowfans（低粉爆文）、image-board（低粉爆图）、video-board、wechat-accounts（公众号管理）、autopublish（一键爆文）、studio（共创爆文）、wechat-plus（公众号创作 Plus）、mp-format（公众号排版）、remove-ai-flavor（去 AI 味）、article-cover（文章封面生成）、xiaohongshu、viral-remix（爆款贴图复刻）、article-visual（爆文转贴图）、sticker-extract（贴图号内容提取）、xhs-extract（小红书内容提取）、douyin-extract（抖音内容提取）、content-factory（爆款成品库）、market（AI 超市）、bookshelf（AI 书架）、pricing（积分套餐）、ai-skills、ai-writing、diagnose、hit-detector、invite、more、morning-generator、mp-stats、skills、sticker-account、video-factory、video-remix、viral-article、wechat-official-account。

快照为普通登录用户（5 试用积分）视角；会员内容 / admin 功能未包含。

## 抓取方法（复现步骤）

1. `POST /api/auth/login` 拿会话 cookie（curl -c cookies.txt）。
2. 解析 `index.html` 中所有 `/static/*` 引用下载 → 再从 JS/CSS 内递归提取二级引用（字体经 CSS `url()` 引用）→ 三轮收敛至无新增。
3. 浏览器（persistent profile）登录后逐路由 `navigate → 保存渲染后 DOM HTML`。
4. `grep -rhoE "/api/[A-Za-z0-9_/.-]+"` 提取 API 清单。
