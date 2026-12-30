# 回放体检报告 — art-test

- 生成时间：2026-12-26T10:17:16.447Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\art-test\archive-art-test`
- 回放域名：https://art-test.localhost
- 路由数：23（FAIL 0 / WARN 2 / ok 21）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/art-test/` | 200 | 485 | ok | ok |
| `/art-test/?view=admin-panel` | 200 | 16473 | ok | ok |
| `/art-test/?view=ai_tools` | 200 | 578 | ok | ok |
| `/art-test/?view=asset_hub` | 200 | 375 | ok | ok |
| `/art-test/?view=cost_dashboard` | 200 | 8021 | WARN | warn: `599 /art-test/api/analytics/cost-dashboard?start_date=2025-06-02&end_date=2025-07-01` |
| `/art-test/?view=dinov3` | 200 | 353 | ok | ok |
| `/art-test/?view=explore` | 200 | 286 | ok | ok |
| `/art-test/?view=gallery` | 200 | 286 | ok | ok |
| `/art-test/?view=home` | 200 | 485 | ok | ok |
| `/art-test/?view=leaderboard` | 200 | 2517 | ok | ok |
| `/art-test/?view=model` | 200 | 2517 | ok | ok |
| `/art-test/?view=model_hub` | 200 | 552 | ok | ok |
| `/art-test/?view=monitor_dashboard` | 200 | 604 | WARN | warn: `599 /art-test/api/analytics/cost-dashboard?start_date=2025-07-01&end_date=2025-07-01`<br>`599 /art-test/api/analytics/cost-dashboard?start_date=2025-06-18&end_date=2025-07-01` |
| `/art-test/?view=product` | 200 | 384 | ok | ok |
| `/art-test/?view=ref_gallery` | 200 | 384 | ok | ok |
| `/art-test/?view=ref_gallery_action` | 200 | 384 | ok | ok |
| `/art-test/?view=remove_bg` | 200 | 336 | ok | ok |
| `/art-test/?view=studio` | 200 | 336 | ok | ok |
| `/art-test/?view=task` | 200 | 336 | ok | ok |
| `/art-test/?view=tasks` | 200 | 233 | ok | ok |
| `/art-test/?view=user_eval` | 200 | 4628 | ok | ok |
| `/art-test/?view=video_analysis` | 200 | 319 | ok | ok |
| `/art-test/?view=video_gen` | 200 | 682 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）