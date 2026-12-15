# 回放体检报告 — gamestats

- 生成时间：2026-12-11T06:18:49.728Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\gamestats\archive-gamestats`
- 回放域名：https://gamestats.localhost
- 路由数：41（FAIL 0 / WARN 0 / ok 41）

## 结论
全部路由渲染正常。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 12313 | ok | ok |
| `/about` | 200 | 3722 | ok | ok |
| `/developers` | 200 | 4364 | ok | ok |
| `/developers/erika` | 200 | 16457 | ok | ok |
| `/developers/gamepush` | 200 | 20723 | ok | ok |
| `/developers/y8-studio` | 200 | 27362 | ok | ok |
| `/developers/yyggames` | 200 | 21713 | ok | ok |
| `/games` | 200 | 19100 | ok | ok |
| `/games/1-fish-every-second` | 200 | 2538 | ok | ok |
| `/games/arrows` | 200 | 3326 | ok | ok |
| `/games/bouncemasters` | 200 | 3486 | ok | ok |
| `/games/final-drop` | 200 | 2833 | ok | ok |
| `/games/merge-beach` | 200 | 2927 | ok | ok |
| `/games/merge-haven` | 200 | 3096 | ok | ok |
| `/games/nana-to-the-moon` | 200 | 2516 | ok | ok |
| `/games/rift-war-merge-evolve-weapons` | 200 | 2651 | ok | ok |
| `/games/scam-artist` | 200 | 2627 | ok | ok |
| `/games/steal-dino-egg` | 200 | 2600 | ok | ok |
| `/games/unscrambled-deluxe` | 200 | 2933 | ok | ok |
| `/games?sort=featured` | 200 | 21486 | ok | ok |
| `/imprint` | 200 | 1020 | ok | ok |
| `/insights` | 200 | 9443 | ok | ok |
| `/newsletter` | 200 | 1524 | ok | ok |
| `/portals/astrocade` | 200 | 3881 | ok | ok |
| `/portals/coolmathgames` | 200 | 3809 | ok | ok |
| `/portals/crayon` | 200 | 3197 | ok | ok |
| `/portals/crazygames` | 200 | 4534 | ok | ok |
| `/portals/gamejolt` | 200 | 3262 | ok | ok |
| `/portals/gamepix` | 200 | 3686 | ok | ok |
| `/portals/itch` | 200 | 4064 | ok | ok |
| `/portals/mindblown` | 200 | 3563 | ok | ok |
| `/portals/oasis` | 200 | 3126 | ok | ok |
| `/portals/playgama` | 200 | 4317 | ok | ok |
| `/portals/poki` | 200 | 3919 | ok | ok |
| `/portals/spawn` | 200 | 3144 | ok | ok |
| `/portals/wavedash` | 200 | 3144 | ok | ok |
| `/portals/y8` | 200 | 4389 | ok | ok |
| `/privacy` | 200 | 2862 | ok | ok |
| `/publish` | 200 | 18016 | ok | ok |
| `/social` | 200 | 8607 | ok | ok |
| `/trending` | 200 | 6846 | ok | ok |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）