# ScreenBench（screenbench.dev）详情层规模统计

- 时间：2026-12-21
- 目标 URL：https://screenbench.dev/studio/#game
- 站点类型：公开 UI 工作台（无需登录），`#game` 为 hash 视图路由，非游戏门户站
- sitemap 全集：361 页；已归档 HTML：37 页（框架层 + 样本）
- 数据来源：`audit-route-coverage` 第二轮审计（audit2.log）+ sitemap 全集比对

## 缺口分布（全部为同模板详情页）

| 栏目 | 缺口页数 | 已抓样本 | 清单 |
|---|---|---|---|
| 中文 styles 详情页（设计系统） | 81（共 85） | game-ui / calm / douyin-astral-oracle | urls-missing-all.txt 过滤 `dev/styles/` |
| 中文 motions 详情页（微动效） | 80（共 83） | dynamic-island-morph / ai-thought-pill | urls-missing-all.txt 过滤 `dev/motions/` |
| en/styles（英文镜像） | 14 | en/styles/game-ui | 同上过滤 `en/styles/` |
| en/motions（英文镜像） | 37 | en/motions/dynamic-island-morph | 同上过滤 `en/motions/` |
| **合计** | **212** | | |

## 耗时估算（实测 ego 3 片 ~4s/页）

| 方案 | 页数 | 预估耗时 |
|---|---|---|
| ① 只抓框架层（当前状态） | 0 | 0 分钟 |
| ② 补中文详情层 | 161 | 约 4 分钟 |
| ③ 全量（含英文镜像） | 212 | 约 5 分钟 |

## 已完成框架层清单（37 页 HTML）

- 主站框架：/、/studio/（#game 入口）、/styles/、/motions/、/notes/、/about、/changelog、/terms、/privacy、/refund
- guides 7 篇（中文）+ en/guides 8 篇（英文）
- notes 文章 4 篇
- 样本：styles ×4（含 game-ui）、motions ×3、en 首页 + en 样本 ×2

## 用户选择

**中文详情层 161 页**（2026-12-21）：styles 81 + motions 80；英文镜像（51 页）跳过。
