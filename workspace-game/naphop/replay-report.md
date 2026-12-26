# 回放体检报告 — naphop

- 生成时间：2026-12-21T11:27:56.648Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace-game\naphop\archive-naphop`
- 回放域名：https://naphop.localhost
- 路由数：62（FAIL 0 / WARN 0 / ok 62）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 1492 | ok | ok |
| `/about` | 200 | 594 | ok | ok |
| `/app/jadecoil/privacy` | 200 | 5135 | ok | ok |
| `/app/jadecoil/terms` | 200 | 4151 | ok | ok |
| `/app/jadecoil/zh/privacy` | 200 | 1807 | ok | ok |
| `/app/jadecoil/zh/terms` | 200 | 1458 | ok | ok |
| `/blog` | 200 | 721 | ok | ok |
| `/blog/a-tea-break` | 200 | 512 | ok | ok |
| `/blog/before-the-first-splash` | 200 | 420 | ok | ok |
| `/blog/four-seasons` | 200 | 479 | ok | ok |
| `/blog/giant-mud-bath` | 200 | 511 | ok | ok |
| `/blog/one-muddy-pig` | 200 | 471 | ok | ok |
| `/blog/quiet-pasture` | 200 | 469 | ok | ok |
| `/blog/same-bend` | 200 | 525 | ok | ok |
| `/collections` | 200 | 320 | ok | ok |
| `/games-to-play-when-bored` | 200 | 617 | ok | ok |
| `/index` | 200 | 1492 | ok | ok |
| `/mobile-games` | 200 | 607 | ok | ok |
| `/one-button-games` | 200 | 444 | ok | ok |
| `/play/balloons` | 200 | 588 | ok | ok |
| `/play/bellfall` | 200 | 560 | ok | ok |
| `/play/bento` | 200 | 618 | ok | ok |
| `/play/carrots` | 200 | 609 | ok | ok |
| `/play/chick` | 200 | 643 | ok | ok |
| `/play/clouds` | 200 | 558 | ok | ok |
| `/play/cosmic-snack` | 200 | 575 | ok | ok |
| `/play/duck` | 200 | 581 | ok | ok |
| `/play/fireflies` | 200 | 589 | ok | ok |
| `/play/frogs` | 200 | 613 | ok | ok |
| `/play/jelly` | 200 | 573 | ok | ok |
| `/play/keys` | 200 | 614 | ok | ok |
| `/play/kiteway` | 200 | 602 | ok | ok |
| `/play/lawn` | 200 | 593 | ok | ok |
| `/play/mail-run` | 200 | 557 | ok | ok |
| `/play/merge-chain` | 200 | 638 | ok | ok |
| `/play/mesa-rally` | 200 | 819 | ok | ok |
| `/play/moon-hop` | 200 | 560 | ok | ok |
| `/play/mushrooms` | 200 | 611 | ok | ok |
| `/play/nectar` | 200 | 588 | ok | ok |
| `/play/orchard` | 200 | 608 | ok | ok |
| `/play/pebbles` | 200 | 563 | ok | ok |
| `/play/pig` | 200 | 639 | ok | ok |
| `/play/pig-dash` | 200 | 790 | ok | ok |
| `/play/pig-farm` | 200 | 1213 | ok | ok |
| `/play/plants` | 200 | 584 | ok | ok |
| `/play/pop` | 200 | 587 | ok | ok |
| `/play/quilt` | 200 | 592 | ok | ok |
| `/play/records` | 200 | 555 | ok | ok |
| `/play/reef` | 200 | 588 | ok | ok |
| `/play/sky-mail` | 200 | 1195 | ok | ok |
| `/play/soap` | 200 | 583 | ok | ok |
| `/play/stars` | 200 | 619 | ok | ok |
| `/play/surf` | 200 | 676 | ok | ok |
| `/play/sushi` | 200 | 579 | ok | ok |
| `/play/tide-pairs` | 200 | 590 | ok | ok |
| `/play/toast` | 200 | 548 | ok | ok |
| `/play/yarn` | 200 | 593 | ok | ok |
| `/privacy` | 200 | 10956 | ok | ok |
| `/quick-games` | 200 | 610 | ok | ok |
| `/relaxing-games` | 200 | 604 | ok | ok |
| `/terms` | 200 | 7636 | ok | ok |
| `/updates` | 200 | 1462 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）