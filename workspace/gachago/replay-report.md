# 回放体检报告 — gachago

- 生成时间：2026-12-25T07:55:09.481Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\gachago\archive-gachago`
- 回放域名：https://gachago.localhost
- 路由数：24（FAIL 0 / WARN 0 / ok 24）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 792 | ok | ok |
| `/zh-cn` | 200 | 708 | ok | ok |
| `/zh-cn/Advertise` | 200 | 309 | ok | ok |
| `/zh-cn/BarrelGame` | 200 | 373 | ok | ok |
| `/zh-cn/BwaBwei` | 200 | 627 | ok | ok |
| `/zh-cn/Coin` | 200 | 686 | ok | ok |
| `/zh-cn/CrocodileDentist` | 200 | 491 | ok | ok |
| `/zh-cn/Dice` | 200 | 617 | ok | ok |
| `/zh-cn/Duel` | 200 | 567 | ok | ok |
| `/zh-cn/Duel/Chess` | 200 | 706 | ok | ok |
| `/zh-cn/Duel/Xiangqi` | 200 | 733 | ok | ok |
| `/zh-cn/Garagara` | 200 | 447 | ok | ok |
| `/zh-cn/Gashapon` | 200 | 940 | ok | ok |
| `/zh-cn/Gashapon2D` | 200 | 584 | ok | ok |
| `/zh-cn/Ichiban` | 200 | 702 | ok | ok |
| `/zh-cn/LotteryTube` | 200 | 335 | ok | ok |
| `/zh-cn/Lotto` | 200 | 1061 | ok | ok |
| `/zh-cn/MarbleRace` | 200 | 1005 | ok | ok |
| `/zh-cn/QuestionCards` | 200 | 645 | ok | ok |
| `/zh-cn/Roulette` | 200 | 508 | ok | ok |
| `/zh-cn/ScratchCard` | 200 | 1083 | ok | ok |
| `/zh-cn/SlotText` | 200 | 851 | ok | ok |
| `/zh-cn/TermsOfUse` | 200 | 2918 | ok | ok |
| `/zh-cn/Turntable` | 200 | 1062 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）