# API 覆盖率审计报告

- 归档: /Users/michaelchang/Desktop/WorkProjects/webbuild-kb/workspace/yuzou-workbench/archive-yuzou
- 时间: 2026-11-29T05:39:44.601Z
- 总条目 311，API 条目 87，去重 API 端点 82
- API 状态分布: {"200":84,"204":1,"401":1,"403":1}

## 端点清单（API）

| 方法 | 路径 | 状态 | 条目数 |
|------|------|------|--------|
| GET | /api/article-visual/tasks/recent | 200 | 1 |
| GET | /api/auth/config | 200 | 1 |
| GET | /api/auth/me | 200 | 1 |
| POST | /api/behavior | 204 | 1 |
| GET | /api/benchmark-accounts | 200 | 1 |
| GET | /api/checkin | 200 | 1 |
| GET | /api/content-factory/admin/products | 403 | 1 |
| GET | /api/content-factory/products | 200 | 1 |
| GET | /api/content-factory/products/0c11b83930234bb7bd106899c3717b6d/preview-image | 200 | 1 |
| GET | /api/content-factory/products/1308b76a724d45d884f05409782e40c7/preview-image | 200 | 1 |
| GET | /api/content-factory/products/1afbf372aac94f35bfe467ad8efc8d2f/preview-image | 200 | 1 |
| GET | /api/content-factory/products/1ccee81eaaa54c7eb5c487aac9f5633b/preview-image | 200 | 1 |
| GET | /api/content-factory/products/2000cf6c636046509ed0c97f67b0c617/preview-image | 200 | 1 |
| GET | /api/content-factory/products/27ec0f6f41f34a4d80991a537a978ab2/preview-image | 200 | 1 |
| GET | /api/content-factory/products/2e6da6c9238d4f78862296bd76c2e0c5/preview-image | 200 | 1 |
| GET | /api/content-factory/products/303e300cad974cb9bcf5e8d41c98c764/preview-image | 200 | 1 |
| GET | /api/content-factory/products/360a578ef1ed4d939d33a64e518f3140/preview-image | 200 | 1 |
| GET | /api/content-factory/products/390b0e3a3733484ab13cc293c638774e/preview-image | 200 | 1 |
| GET | /api/content-factory/products/4511fd7463e84102aad3f6b44ea94aea/preview-image | 200 | 1 |
| GET | /api/content-factory/products/48f5d3c8b9454eb2a403b827764ac438/preview-image | 200 | 1 |
| GET | /api/content-factory/products/4a4c8e64379e430fb3e238b8c82707e8/preview-image | 200 | 1 |
| GET | /api/content-factory/products/4b1ba1e0cd884ca687e7ce37b263a3a9/preview-image | 200 | 1 |
| GET | /api/content-factory/products/50e2d01041d74d9dac14523ece65f5d4/preview-image | 200 | 1 |
| GET | /api/content-factory/products/5430b9d808ca49f588f6982c86604331/preview-image | 200 | 1 |
| GET | /api/content-factory/products/561e30604db54f208e6d5df2e48f6a19/preview-image | 200 | 1 |
| GET | /api/content-factory/products/57569c6d753649769bb23e0fb9c1dc35/preview-image | 200 | 1 |
| GET | /api/content-factory/products/5775079d6143435f857c0f19b77445f6/preview-image | 200 | 1 |
| GET | /api/content-factory/products/59ff2590f53440b189870499e71da7e6/preview-image | 200 | 1 |
| GET | /api/content-factory/products/62c7ede7b3704fccb94355c4ed18885e/preview-image | 200 | 1 |
| GET | /api/content-factory/products/6d0097ac544b4f82a21ae693b6689dc8/preview-image | 200 | 1 |
| GET | /api/content-factory/products/71d1d81bf913467ba44cfeaa35510fbd/preview-image | 200 | 1 |
| GET | /api/content-factory/products/76288b7d4dfb42f3b3d034c34bb0362d/preview-image | 200 | 1 |
| GET | /api/content-factory/products/76968ef10b574d1f9a99729d5a5b3ee1/preview-image | 200 | 1 |
| GET | /api/content-factory/products/7b1412d486a547b1bd1531037111977c/preview-image | 200 | 1 |
| GET | /api/content-factory/products/922509d350024156b160586a7e3afb65/preview-image | 200 | 1 |
| GET | /api/content-factory/products/9b469166dd7d48fa8fedefb919e5b3c4/preview-image | 200 | 1 |
| GET | /api/content-factory/products/9ebb82d428e544deb66a71e1473e869a/preview-image | 200 | 1 |
| GET | /api/content-factory/products/a62f9750505243a7a213628f5ae6b744/preview-image | 200 | 1 |
| GET | /api/content-factory/products/aca3212dca314ad28b731371b5d9b2fa/preview-image | 200 | 1 |
| GET | /api/content-factory/products/b5fb570b189044958d2b3b46241406d3/preview-image | 200 | 1 |
| GET | /api/content-factory/products/ba9786be8772447f97025cd796f6d73a/preview-image | 200 | 1 |
| GET | /api/content-factory/products/be628402bc2b4c61b38280b9e2e99057/preview-image | 200 | 1 |
| GET | /api/content-factory/products/bf219414f74b4f5bae709a906de954cc/preview-image | 200 | 1 |
| GET | /api/content-factory/products/c5eb5ded0f174360b8a630d70b538f3c/preview-image | 200 | 1 |
| GET | /api/content-factory/products/d4b62680cebd41dc8d5ef1636d87a08a/preview-image | 200 | 1 |
| GET | /api/content-factory/products/db471f3a17f445afbd4c78c195227dcb/preview-image | 200 | 1 |
| GET | /api/content-factory/products/dd0ad9b229674447b57e8451eb85ce93/preview-image | 200 | 1 |
| GET | /api/content-factory/products/e0f6628779724dfb8c13e86ff0b906da/preview-image | 200 | 1 |
| GET | /api/content-factory/products/e29c76c56035481da9d5fae58eaa19b0/preview-image | 200 | 1 |
| GET | /api/content-factory/products/e6bb00543f424881a39d4a49b118c0f8/preview-image | 200 | 1 |
| GET | /api/content-factory/products/e6fede65aa8544d8a25af9540105c468/preview-image | 200 | 1 |
| GET | /api/content-factory/products/e747e19042284471869584e58a5f0f8e/preview-image | 200 | 1 |
| GET | /api/content-factory/products/ee4749d5845a4a8c82a9debc814ac9a2/preview-image | 200 | 1 |
| GET | /api/content-factory/products/f13172fdaea6419e976c3348c8f10711/preview-image | 200 | 1 |
| GET | /api/content-factory/products/f28c25f1c2a846d094c4e1a15fe4a2e7/preview-image | 200 | 1 |
| GET | /api/content-factory/products/f6efa223caf44ec4a353b2dbc4175ad2/preview-image | 200 | 1 |
| GET | /api/content-factory/products/f789c5b4cf03439299c55a86100636f4/preview-image | 200 | 1 |
| GET | /api/content-factory/products/f8989830d6f643ec8d7626c70013bfdd/preview-image | 200 | 1 |
| GET | /api/content-factory/products/fb467e0867664ee9b43d667b99fab67a/preview-image | 200 | 1 |
| GET | /api/content-factory/products/fce1e74cdb57404d920cc44b71d34308/preview-image | 200 | 1 |
| GET | /api/hotspots | 200 | 1 |
| GET | /api/image-board | 200 | 1 |
| GET | /api/image-board/preview-cover | 200 | 5 |
| GET | /api/lowfans | 200 | 1 |
| GET | /api/market/meta | 200 | 1 |
| GET | /api/market/skills | 200 | 2 |
| GET | /api/ops-tools/quota | 200 | 1 |
| GET | /api/skill-library | 401 | 1 |
| GET | /api/studio/autopublish/config | 200 | 1 |
| GET | /api/studio/autopublish/photos | 200 | 1 |
| GET | /api/studio/autopublish/wechat-check | 200 | 1 |
| GET | /api/studio/personas | 200 | 1 |
| GET | /api/studio/wechat-account | 200 | 1 |
| GET | /api/topic-library | 200 | 1 |
| GET | /api/topic-library/categories | 200 | 1 |
| GET | /api/video-board | 200 | 1 |
| GET | /api/video-board/meta | 200 | 1 |
| GET | /api/video-factory/config | 200 | 1 |
| GET | /api/viral-insights/membership | 200 | 1 |
| GET | /api/wallet | 200 | 1 |
| GET | /api/wechat-plus/sessions | 200 | 1 |
| GET | /api/wechat/accounts | 200 | 1 |

## 异常状态（>=400）

| 方法 | 路径 | 状态 | key |
|------|------|------|-----|
| GET | /api/skill-library | 401 | GET https://yuzoudiyigongzuotai.cn/api/skill-library |
| GET | /api/content-factory/admin/products | 403 | GET https://yuzoudiyigongzuotai.cn/api/content-factory/admin/products |

## 变体冲突（同端点多条目）

> 修复前采集的数据可能已被覆盖，条目数不代表历史全部变体；修复后按 key（含请求体指纹）区分。

| 方法 | 路径 | 条目数 | key 列表 |
|------|------|--------|----------|
| GET | /api/image-board/preview-cover | 5 | GET https://yuzoudiyigongzuotai.cn/api/image-board/preview-cover?index=4<br>GET https://yuzoudiyigongzuotai.cn/api/image-board/preview-cover?index=2<br>GET https://yuzoudiyigongzuotai.cn/api/image-board/preview-cover?index=5<br>GET https://yuzoudiyigongzuotai.cn/api/image-board/preview-cover?index=3<br>GET https://yuzoudiyigongzuotai.cn/api/image-board/preview-cover?index=1 |
| GET | /api/market/skills | 2 | GET https://yuzoudiyigongzuotai.cn/api/market/skills?q=&category=&sort=stars&page=1&page_size=24<br>GET https://yuzoudiyigongzuotai.cn/api/market/skills?featured=true |

## POST 缺请求体记录

> 这些 POST 录制于 reqBody 字段引入之前（或本就无请求体），回放只能按 URL 匹配，无法区分请求体变体。

| 方法 | 路径 | key |
|------|------|-----|
| POST | /api/behavior | POST https://yuzoudiyigongzuotai.cn/api/behavior |

## 同签名多响应版本（FIFO）

无

## 请求体截断（reqBodyTruncated）

无

## 归档文件缺失

无

## 采集丢弃记录

无 capture-failures.jsonl（本归档采集时未产生丢弃记录，或采集于该机制引入之前）

## 回放未命中记录（serve v2）

无（未运行过 serve v2 回放，或回放全命中）

## 补采对比缺失（--extra）

未提供 --extra，跳过（补采后传入补采归档的 index.json 即可对比）
