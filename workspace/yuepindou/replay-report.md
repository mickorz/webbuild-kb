# 回放体检报告 — yuepindou

- 生成时间：2026-12-29T13:07:26.704Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\yuepindou\archive-yuepindou`
- 回放域名：https://yuepindou.localhost
- 路由数：26（FAIL 0 / WARN 0 / ok 26）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 714 | ok | ok |
| `/?pattern=cat` | 200 | 533 | ok | ok |
| `/about/` | 200 | 604 | ok | ok |
| `/color/` | 200 | 3346 | ok | ok |
| `/color/coco/` | 200 | 4246 | ok | ok |
| `/color/manman/` | 200 | 4160 | ok | ok |
| `/color/mixiaowo/` | 200 | 4060 | ok | ok |
| `/color/panpan/` | 200 | 4044 | ok | ok |
| `/guides/` | 200 | 780 | ok | ok |
| `/guides/bead-tool-editors/` | 200 | 4675 | ok | ok |
| `/guides/bead-tool-exports/` | 200 | 4028 | ok | ok |
| `/guides/bead-tool-features/` | 200 | 3583 | ok | ok |
| `/guides/bead-tool-summary/` | 200 | 3205 | ok | ok |
| `/guides/image/` | 200 | 3310 | ok | ok |
| `/guides/round/` | 200 | 2736 | ok | ok |
| `/guides/shouhui/` | 200 | 2876 | ok | ok |
| `/guides/smart-bead-board/` | 200 | 1438 | ok | ok |
| `/guides/text/` | 200 | 2940 | ok | ok |
| `/history/` | 200 | 336 | ok | ok |
| `/patterns/` | 200 | 1268 | ok | ok |
| `/privacy/` | 200 | 3772 | ok | ok |
| `/qr-to-bead-pattern/` | 200 | 7223 | ok | ok |
| `/round/` | 200 | 1837 | ok | ok |
| `/shouhui/` | 200 | 1792 | ok | ok |
| `/terms/` | 200 | 3214 | ok | ok |
| `/text-to-bead-pattern/` | 200 | 2047 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）