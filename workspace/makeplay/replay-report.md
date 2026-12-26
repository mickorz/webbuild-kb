# 回放体检报告 — makeplay

- 生成时间：2026-12-23T10:34:41.840Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\makeplay\archive-makeplay`
- 回放域名：https://makeplay.localhost
- 路由数：22（FAIL 1 / WARN 0 / ok 21）

## 结论
**1 条路由有问题**，见下表 FAIL 行。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 2926 | ok | ok |
| `/acceptable-use` | 200 | 32532 | ok | ok |
| `/blog` | 200 | 3928 | ok | ok |
| `/c/cmxyfn4pg0lb013mo3sqtgbyy` | 200 | 920 | ok | ok |
| `/community` | 200 | 5532 | ok | ok |
| `/creators` | 200 | 3175 | ok | ok |
| `/games/cmxyfn4pg0lb013mo3sqtgbyy/~1797977317982.0ZZUYkPHr7okwb-llByHxGdiqfLFFUilSrF78q7GHLM/index.html?v=1797934117982` | 200 | 0 | ok | ok |
| `/games/cmxyfn4pg0lb013mo3sqtgbyy/~1798060200415.fEu9ZUR9CQsWFrUS715RMTYB0FwSlhsLF5ZhcrL8sxk/index.html?v=1798017000415` | 200 | 0 | ok | ok |
| `/leaderboard` | 200 | 869 | ok | ok |
| `/p/2d8d4stqm5` | 200 | 1246 | ok | ok |
| `/p/2ewzbg7egz` | 200 | 1046 | ok | ok |
| `/p/2nhh37psuj` | 200 | 2779 | ok | ok |
| `/p/2pajbqzdvk` | 200 | 1432 | ok | ok |
| `/pricing` | 200 | 1748 | ok | ok |
| `/privacy` | 200 | 13235 | ok | ok |
| `/run/2d8d4stqm5?src=https%3A%2F%2F2d8d4stqm5.mkplay.zone%2Fv%2F7%2Findex.html&title=%E5%90%88%E5%88%83%E5%A4%A7%E5%B8%88` | 200 | 0 | **FAIL** | thin(0) |
| `/studio` | 200 | 709 | ok | ok |
| `/support` | 200 | 1360 | ok | ok |
| `/terms` | 200 | 22226 | ok | ok |
| `/zh/ai-game-maker` | 200 | 2271 | ok | ok |
| `/zh/arcade` | 200 | 835 | ok | ok |
| `/zh/free-ai-game-maker` | 200 | 2123 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）