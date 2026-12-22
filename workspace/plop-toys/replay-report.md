# 回放体检报告 — plop-toys

- 生成时间：2026-12-21T11:11:51.680Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\plop-toys\archive-plop-toys`
- 回放域名：https://plop-toys.localhost
- 路由数：1（FAIL 0 / WARN 0 / ok 1）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 68 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）