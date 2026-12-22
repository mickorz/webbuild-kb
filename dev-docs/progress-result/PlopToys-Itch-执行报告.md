# PlopToys & itch.io 执行报告（新站补漏轮）

- 日期：2026-12-21
- 来源：`dev-docs/design/新的网站.md` 的 7 个待抓 URL，其中 5 个已抓（5iplay / usecrayon / gameskit / naphop / screenbench），本轮补齐剩余 2 个
- 结论：2/2 完成，均可用回放、体检 FAIL 0，已登记 preview

## 一、清单核对

| # | URL | 状态 | 目录 |
|---|---|---|---|
| 1 | https://itch.io/ | **本轮抓** | `workspace-game/itch/`（游戏站规则） |
| 2 | https://plop.toys/ | **本轮抓** | `workspace/plop-toys/` |
| 3 | https://5iplay.cc/ | 已有 | `workspace-game/5iplay/`（35 条） |
| 4 | https://app.usecrayon.ai/ | 已有 | `workspace/usecrayon/`（112 条） |
| 5 | https://gameskit.ai/ | 已有 | `workspace/gameskit/`（112 条） |
| 6 | https://naphop.online | 已有 | `workspace-game/naphop/`（359 条） |
| 7 | https://screenbench.dev/studio/#game | 已有 | `workspace/screenbench/`（530 条） |

## 二、plop.toys

| 项 | 值 |
|---|---|
| 站点画像 | 单页交互玩具站「Plop」：原生 Canvas 渲染（>10 canvas、1351×1351 主 canvas），文本极少（~66 字），无登录 |
| 目录 | `workspace/plop-toys/`（非游戏门户 → workspace） |
| 归档 | `archive-plop-toys`：17 条响应（1 HTML + engine.js/play.js/petal.js/models.js + webp + 字体 + data:image），1 个唯一路由 |
| 路由审计 | 缺失路由 0（单页 SPA，无外链路由） |
| 体检 | verify-replay 1 路由 **FAIL 0 / WARN 0** |
| 回放 | https://plop-toys.localhost/ （HTTP 200，已登记 preview） |
| 渲染验证 | ego 实测：17 个 canvas、主 canvas 1351×1351、正文「Plop / Tap the petals / Jelly / Level 0, Sunny, 0 of 8 petals」正常 |

## 三、itch.io（游戏站规则：只枚举详情页 URL 清单）

| 项 | 值 |
|---|---|
| 站点画像 | 超大游戏门户（631 链接/首页），Cloudflare 挡 curl，全部走 ego 浏览器 |
| 目录 | `workspace-game/itch/`（游戏站目录约定） |
| 入口页归档 | `archive-itch`：97 条响应 → 1 个 HTML 路由；audit 缺失 0 |
| 游戏详情页形态 | 全部为子域名 `<author>.itch.io/<slug>`（如 `https://leafo.itch.io/x-moon`） |
| sitemap | `https://itch.io/sitemap.xml` 为 sitemap index 145 个子文件，其中 **games 类 51 个**（每个 5 万条）→ 全量枚举 |
| game-detail-urls.txt | **2,550,000 条**（`<author>.itch.io/<slug>` 全集），109MB，202 秒枚举完成（ego 浏览器内 fetch，绕 Cloudflare） |
| 体检 | verify-replay 1 路由 FAIL 0 / WARN 0 |
| 回放 | https://itch.localhost/ （HTTP 200，已登记 preview） |
| 未做（按游戏站规则） | 不抓详情页 HTML、不下载游戏本体；`jam_games` sitemap（12 子文件，/jam/.../rate/... 投票页）非游戏详情页，未纳入 |

## 四、遗留

- `game-detail-urls.txt` 109MB 超过 GitHub 单文件 100MB 硬限制，未入库（本地保留）；需决定处理方式（gitignore / 压缩抽样 / 外置）
- itch.io 仅入口页归档 + 详情页清单，若需任意子站/游戏本体用 game-clone 或按清单单独抓
