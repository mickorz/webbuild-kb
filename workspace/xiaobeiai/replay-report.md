# 回放体检报告 — xiaobeiai

- 生成时间：2026-12-30T05:41:06.368Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\xiaobeiai\archive-xiaobeiai`
- 回放域名：https://xiaobeiai.localhost
- 路由数：15（FAIL 9 / WARN 0 / ok 6）

## 结论
**9 条路由有问题**，见下表 FAIL 行。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 1173 | ok | ok |
| `/doc/muse` | 200 | 2737 | ok | ok |
| `/user/authentication/emailForget` | 200 | 62 | **FAIL** | thin(62) |
| `/user/authentication/login` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/login?goto=%2Fuser%2Fdashboard%2Findex` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/login?goto=%2Fuser%2Fpersonal%2FpurchaseRecord` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/login?goto=%2Fuser%2Frecharge%2Findex` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/login?goto=%2Fuser%2Fsecurity%2Fpersonal` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/logout` | 200 | 71 | **FAIL** | thin(71) |
| `/user/authentication/register` | 200 | 55 | **FAIL** | thin(55) |
| `/user/dashboard/index` | 200 | 545 | ok | ok |
| `/user/index/query` | 200 | 65 | **FAIL** | thin(65) |
| `/user/personal/purchaseRecord` | 200 | 396 | ok | ok |
| `/user/recharge/index` | 200 | 909 | ok | ok |
| `/user/security/personal` | 200 | 557 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）