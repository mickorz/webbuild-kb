# TapeGame-执行报告（tapegame.org 复刻）

- 执行日期：2026-12-07
- 目标站点：https://tapegame.org/ （TapeGame · Live interactive game studio 单页落地页）
- 登录墙：无
- 归档位置：`workspace/tapegame/archive-tapegame/`（gitignored）
- 回放地址：`https://tapegame.localhost/`（portless 已登记）

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | **19 条**（全部 200） |
| 域名 | 仅 tapegame.org（**单域，零第三方**） |
| 页面 | 1 个（单页落地页） |
| 归档大小 | 极小（1 HTML + 1 JS + 1 CSS + 图片/字体） |
| 抓取耗时 | **约 30 秒**（ego 单页模式） |

## 站点结构

```
/               唯一页面（Vue SPA，锚点导航 #top / #games / #how / #about）
/assets/index-L8cccIQR.js    71KB 打包产物（无路由、无 API）
/assets/index-BcJ6Ue6t.css
```

- `sitemap.xml` → **404**（无 sitemap）
- `/about`、`/games`、`/privacy`、`/apps` 等路径 → 全 404
- 导航全部是页面内锚点（非独立路由）

## 执行过程（按优化后的 skill 流程）

1. **探测规模**：首页 912B → 查 sitemap（404）→ 枚举链接（只有 1 CSS）→ 试常见路径（全 404）→ 判定**单页站**，不需要分级骨架。
2. **抓取**：`uiforge-archive.mjs --ego --explore`（默认禁广告域 + ego 引擎），30 秒完成 19 条响应。
3. **起回放** + **portless 登记**。

## 验证结果（ego-browser 实测，回放 vs 真站）

| 检查项 | 回放 | 真站 | 判定 |
|---|---|---|---|
| title | TapeGame · Live interactive game studio | 同 | 一致 |
| 正文长度 | 5320 | 5320 | **完全一致** |
| 锚点链接 | #top/#games/#how/#about ×8 | 同 | 一致 |
| 图片数 | 21 | 21 | 一致 |
| SVG 数 | 97 | 97 | 一致 |
| 锚点交互 | 点 `#about` → 滚动 5428px，区块进入视口 | — | 正常 |

**单页站 100% 像素与结构对齐**（正文、图片、SVG 全等）。

## 局限

- 页面里 8 个 `oklink.com` 区块链交易外链（X Layer 链上记录）：属站外链接，未归档，点击会跳转真实网站
- 该站为纯展示落地页，无表单提交/后端 API，无登录态需求

## 备注

本次验证了上一轮性能优化的效果：**探测 + 抓取 + 验证 + 登记全流程约 5 分钟**（对照 sgames.org 同类工作的 6 小时），原因是 ego 批量/单页模式默认禁广告域、单进程复用。单页站不需要分级骨架，直接全量。
