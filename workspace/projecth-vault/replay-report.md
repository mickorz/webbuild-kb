# 回放体检报告 — projecth-vault

- 生成时间：2026-12-30T08:37:59.860Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\projecth-vault\archive-projecth-vault`
- 回放域名：https://projecth-vault.localhost
- 路由数：2（FAIL 0 / WARN 0 / ok 2）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 324 | ok | ok |
| `/catalog.html` | 200 | 1104 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）