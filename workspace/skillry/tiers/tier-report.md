# 抓取分级报告

- 来源: https://skillry.dev/
- URL 总数: **9521**
- 一级路径分组: 29
- 子 sitemap: main

## 三层清单

| 层 | 文件 | 页数 | 说明 |
|---|---|---|---|
| 骨架 | urls-skeleton.txt | 69 | 浅层导航页 + 每栏目 3 个代表页 |
| 主题 | urls-theme.txt | 0 | tags/categories 等列表层 |
| 详情 | urls-detail.txt | 9492 | 内容详情页 |

## 按来源子 sitemap

| 子 sitemap | 页数 |
|---|---|
| main | 9521 |

## 按一级路径（前 20）

| 前缀 | 页数 |
|---|---|
| zh | 952 |
| zh-tw | 952 |
| ja | 952 |
| ko | 952 |
| es | 952 |
| pt-br | 952 |
| de | 952 |
| fr | 952 |
| ar | 952 |
| skills | 889 |
| learn | 37 |
| ai-videos | 6 |
| blog | 4 |
| creators | 2 |
| (root) | 1 |
| mcp | 1 |
| api | 1 |
| grok | 1 |
| motion-skill | 1 |
| dot-avatar-maker | 1 |

## 建议流程

1. 先抓 `urls-skeleton.txt`（通常几十到一两百页）→ 起回放**交给用户验收**；
2. 验收通过后抓 `urls-theme.txt`（站点主体导航层）；
3. `urls-detail.txt` 仅在用户明确要求时抓，先问要哪些前缀/多少页。

> 粗估耗时：浏览器抓取每页 20~50 秒（Cloudflare 站更慢）。用 页数 × 每页耗时 ÷ 并发 估算；>500 页先跟用户确认范围。
