# StudioZiver-执行报告（studioziver.com 复刻）

- 执行日期：2026-12-07
- 目标站点：https://studioziver.com/ （「Studio Ziver」日文每日游戏实验场，Astro 静态站）
- 登录墙：**无**（站点公开可玩；`/api/load` 401 仅为云存档功能，不影响游戏与页面）
- 归档位置：`workspace/studioziver/archive-studioziver/`（160MB，gitignored）
- 回放地址：`https://studioziver.localhost/`（portless 已登记）

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | 887 条（886×200 + 1×204） |
| HTML | 75 个 |
| 游戏本体资源（`/embed/`） | 528 条 |
| 页面覆盖 | 首页 + credits + privacy + terms + 5 篇 notes + **31 个游戏详情页** + **31 个 embed 游戏本体** |
| 路由审计 | **缺失 0** |

## 站点结构（探测结论）

```
/                         首页（31 张游戏卡片）
/credits /privacy /terms  静态页
/notes/<slug>/            制作笔记（spec-culture / cloud-save / quiet-save / video-edit-system / template-overhaul）
/games/day-NNN/           游戏详情页：缩略图 + 概念 + 操作说明 + 制作笔记长文
/embed/day-NNN/index.html 游戏本体（独立 HTML + JS + canvas/DOM）
/_shared/cloud.js         云存档客户端（调 /api/save /api/load，需登录，401 invalid_token）
```

**关键发现**：
- `sitemap.xml` 返回 200 但 `<loc>` 为空（0 条）→ 不能靠 sitemap，必须从首页 href 枚举
- 游戏编号 **day-000 ~ day-031，但 day-024 不存在**（31 个游戏，非 32）
- 用 `/games/day-XXX/` 探测存在性：不存在的 day 返回首页 HTML（title=「Studio Ziver」），真实页面 title 为 `Day NNN - <游戏名> | Studio Ziver`
- 游戏详情页本身**不含任何游戏 JS**，只有 `a.game__play` 指向 `/embed/day-NNN/index.html`

## 执行过程

1. **探测**：首页 35KB → 枚举 `/games/day-*` 链接 + 逐日 curl 验 title 确认真实清单（跳过 day-024）。
2. **入口抓取**：`uiforge-archive --explore` → 84 条。
3. **全量抓取**：63 个 URL 分 2 片 `capture-all.mjs` → 合并 818 条 / 65 HTML / 481 embed 资源。
4. **路由闭环**：审计 → 补抓 → 再审计，3 轮后到 0 缺失（补了 `notes/spec-culture`、`privacy`、`terms`、`notes/quiet-save`、`notes/cloud-save`、`notes/video-edit-system`、`embed/day-001/diary.html`、`notes/template-overhaul`）。
5. **资源补抓**：serve v2 的 `unmatched-requests.jsonl` 暴露 15 个未命中（背景音乐 mp3、logo.png，含空格文件名，`--explore` 不触发音频懒加载）→ 并行补抓入库。
6. **serve v2 升级** + portless 登记。

## 修掉的两个归档缺陷

### 1. 多个无扩展名路由共用 `index.html` 互相覆盖（严重）

`/`、`/credits`、`/privacy`、`/terms`、`/embed/day-001/diary.html` 五个条目的 `file` 全被分配成 `studioziver.com/index.html`，后抓的把首页顶掉 → **回放首页 title 变成「図鑑 - 花」**（day-001 的插图页），文本只剩 34 字符。

修复：逐个 `fetch` 真站拿正确 HTML → 落盘到各自独立文件（`credits.html` / `privacy.html` / `terms.html`）→ 改 index.json 的 file 指向。修复后 5 个 URL 的 title 全部正确。

### 2. `/embed/day-NNN/index.html` 未命中（页面链接带 `/index.html`，归档只有目录形式）

详情页的 play 按钮 href 是 `/embed/day-NNN/index.html`，而抓取 `/embed/day-NNN/` 时归档记录的 URL 无 `/index.html` 后缀 → serve 按 pathname 精确匹配失败 → 599 → **点「プレイ」进不去游戏**。

修复：批量给 31 个 embed 条目补 alias 条目（url/key 加 `/index.html`，file 不变）。

## 验证结果

| 检查项 | 结果 |
|---|---|
| 首页 | ✓ title「Studio Ziver」，31 张游戏卡片，文本 2520 字符 |
| 静态页 | ✓ credits / privacy / terms title 均正确 |
| 游戏详情页 | ✓ `Day 001 - Daily Watering Flowers -水やり日記-` 等 title 正确 |
| **游戏本体 31 个** | ✓ **31/31 全部可加载**，0 JS 错误 |
| 游戏本体与真站对照 | ✓ day-001（DOM 游戏）真站/回放同为 0 canvas、80 字符；day-031（canvas 游戏）同为 1 canvas、14 字符 |
| 回放异常响应 | ✓ **0**（修复后） |
| 路由审计 | ✓ 缺失 0 |

## 局限

- **云存档不可用**：`/api/save`、`/api/load` 需登录（401 `invalid_token`），回放为匿名态；游戏本身不依赖存档，正常游玩不受影响。
- **游戏进度不持久**：存档走服务器 API，回放无后端，localStorage 类进度在同一浏览器会话内有效。
- **音频可玩但需用户交互触发**：bgm 已全部归档入库（15 个 mp3），浏览器自动播放策略要求用户先点击。
- 真站持续更新（每天新游戏），本次快照为 2026-12-07 状态（day-031 为止）。

## 经验

- **`sitemap.xml` 存在但为空**是常态，别因为 HTTP 200 就当有清单；改从首页 href 枚举 + 逐条 title 校验存在性。
- **静态站也会踩「多路由共用 index.html 互相覆盖」**：无扩展名路由（`/credits`、`/privacy`）都被映射成 `index.html`，谁后抓谁赢。抓完静态站**必须检查首页 title**（`curl -s localhost:PORT/ | grep -o "<title>[^<]*"`）。
- **页面链接与归档 URL 形式不一致**（`/x/index.html` vs `/x/`）会 599，可用「批量补 alias 条目」低成本修复，不必改 serve。
- serve v2 的 `unmatched-requests.jsonl` 是发现懒加载资源缺失的最快途径（音频/大图/字体）。
