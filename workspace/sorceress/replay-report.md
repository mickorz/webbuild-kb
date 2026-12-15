# 回放体检报告 — sorceress

- 生成时间：2026-12-11T05:41:59.177Z
- 归档：`E:\WorkProjects\webbuild-kb\workspace\sorceress\archive-sorceress`
- 回放域名：https://sorceress.localhost
- 路由数：144（FAIL 21 / WARN 117 / ok 6）

## 结论
**21 条路由有问题**，见下表 FAIL 行。

## 明细

| 路由 | HTTP | 正文字数 | 结果 | 说明 |
|---|---|---|---|---|
| `/` | 200 | 12367 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fauto-sprite-v2-workflow-pixelart.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2F3d-studio%2Fpipeline-1-gen-to-rig.webp&w=1080&q=75`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/3d-studio` | 200 | 1044 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/3d-to-2d` | 200 | 326 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/account/api-keys` | 200 | 17031 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/admin/wish`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/affiliate` | 200 | 1309 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/agents` | 200 | 1643 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/api-docs` | 200 | 8395 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/api-tools/arcade_copy_drive` | 200 | 1135 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/arcade_publish` | 200 | 2258 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/arcade_update` | 200 | 2202 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/arcade_upload` | 200 | 1219 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/marketplace_create` | 200 | 2142 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/api-tools/marketplace_delete` | 200 | 961 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/marketplace_get` | 200 | 997 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/api-tools/marketplace_list` | 200 | 1201 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/api-tools/marketplace_update` | 200 | 2308 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/api-tools/marketplace_upload` | 200 | 1298 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/autosprite-v2` | 200 | 961 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/battlecraft` | 200 | 4306 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/bg-remover` | 200 | 404 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/blog` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/free-game-development-software-for-beginners` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/games-that-feel-like-game-of-thrones` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/how-hard-is-it-to-become-a-game-developer` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/how-to-make-a-map-for-a-video-game` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/how-to-make-a-video-game-console-for-free` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/how-to-make-a-video-game-in-unreal-engine-5` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/one-page-game-design-document` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/vr-real-feel-fishing-game` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/why-does-life-feel-like-a-game` | 200 | 70 | **FAIL** | thin(70) |
| `/blog/why-does-my-game-feel-choppy-with-high-fps` | 200 | 70 | **FAIL** | thin(70) |
| `/canvas` | 200 | 834 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/chat` | 200 | 1003 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` |
| `/cold-cruel-universe` | 200 | 3604 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/contact` | 200 | 939 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/corridor-chroma` | 200 | 601 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/expander` | 200 | 684 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/free-3d-animations` | 200 | 707 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/free-3d-models` | 200 | 324 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/free-game-assets` | 200 | 949 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/generate` | 200 | 951 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models` | 200 | 4226 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/flux-2-pro-ai-image-generator` | 200 | 5237 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/gpt-image-1-5-ai-image-generator` | 200 | 5681 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/gpt-image-2-ai-image-generator` | 200 | 5446 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/grok-imagine-ai-image-generator` | 200 | 5578 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/nano-banana-2-ai-image-generator` | 200 | 5553 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/image-models/nano-banana-ai-image-generator` | 200 | 5224 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/image-models/nano-banana-pro-ai-image-generator` | 200 | 5520 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/image-models/seedream-4-5-ai-image-generator` | 200 | 5456 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/image-models/seedream-5-lite-ai-image-generator` | 200 | 5444 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/image-models/z-image-ai-image-generator` | 200 | 5195 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/magic-arena` | 200 | 4220 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/marketplace` | 200 | 1220 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/marketplace/185a7743-3c3b-4dbd-8c0d-0f1d925d8937` | 200 | 70 | **FAIL** | thin(70) |
| `/marketplace/72e0ae57-3862-447b-98fe-e430cc2b85ce` | 200 | 70 | **FAIL** | thin(70) |
| `/marketplace/84173f9e-a9e7-4f01-bf35-a65c02c02657` | 200 | 70 | **FAIL** | thin(70) |
| `/marketplace/cd93d76e-0395-4776-abf0-5aff2ebb95be` | 200 | 70 | **FAIL** | thin(70) |
| `/material-forge` | 200 | 635 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/models` | 200 | 17075 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/admin/wish` (+2) |
| `/models/gpt-image-1-5-image-api` | 200 | 1092 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/models/gpt-image-2-5-flare-image-api` | 200 | 1179 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/models/gpt-image-2-5-sunburst-image-api` | 200 | 1201 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/models/gpt-image-2-image-api` | 200 | 1167 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/models/grok-imagine-2-image-api` | 200 | 1101 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/models/grok-imagine-image-api` | 200 | 1044 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/models/nano-banana-2-1-image-api` | 200 | 1119 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/models/nano-banana-2-image-api` | 200 | 1080 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/models/nano-banana-2-lite-image-api` | 200 | 1067 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/models/nano-banana-pro-image-api` | 200 | 1078 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/music-gen` | 200 | 838 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/my-games` | 200 | 492 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/pages/3d-studio` | 200 | 6870 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2F3d-studio%2Fpipeline-1-gen-to-rig.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2F3d-studio%2Fpipeline-2-animate-export.webp&w=1080&q=75`<br>`599 /api/funnels/link` (+2) |
| `/pages/3d-to-2d` | 200 | 4385 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2F3d-to-2d-workflow-v2.webp&w=1080&q=75`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/pages/ai-image-gen` | 200 | 4616 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fai-image-gen-workflow.webp&w=1080&q=75`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/pages/ai-video-gen` | 200 | 7785 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fvideo-gen-workflow-v3.webp&w=1080&q=75`<br>`599 /home-v2/generated/ai-video-gen-kling-hover.mp4`<br>`599 /api/funnels/link` (+2) |
| `/pages/auto-sprite` | 200 | 4660 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fauto-sprite-v2-workflow-pixelart.webp&w=1080&q=75`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/pages/material-forge` | 200 | 4680 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fmaterial-forge-workflow-v2.webp&w=1080&q=75`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/pages/pixel-snap` | 200 | 4605 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fpixel-snap-workflow.webp&w=1080&q=75`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/pages/procedural-walk` | 200 | 4612 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2F3d-studio%2Fprocedural-walk.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fprocedural-walk-step1-import-v2.webp&w=1080&q=75`<br>`599 /api/funnels/link` (+2) |
| `/pages/sound-studio` | 200 | 3947 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fsound-studio-workflow-v2.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fsound-studio-step1-music.webp&w=1080&q=75`<br>`599 /api/funnels/link` (+2) |
| `/pages/storyboards` | 200 | 4817 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fstoryboards-workflow-v3.webp&w=1080&q=75`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/pages/tileset-forge` | 200 | 4378 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftileset-forge-workflow-v3.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftileset-forge-step1-detect-v2.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftileset-forge-step2-clean.webp&w=1080&q=75` (+2) |
| `/pages/true-pixel` | 200 | 4269 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftrue-pixel-workflow-v2.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftrue-pixel-step1-sorceress-source.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Ftrue-pixel-step2-sorceress-cleanup.webp&w=1080&q=75` (+2) |
| `/pages/voxel-studio` | 200 | 5048 | WARN | warn: `599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fvoxel-studio-workflow-character.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fvoxel-studio-step1-inputs.webp&w=1080&q=75`<br>`599 /_next/image?url=%2Fhome-v2%2Fgenerated%2Fvoxel-studio-step2-edit-rig.webp&w=1080&q=75` (+2) |
| `/pixel-art` | 200 | 622 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/plans` | 200 | 4548 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/play-games` | 200 | 37376 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/privacy` | 200 | 7457 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/quick-sprites` | 200 | 1152 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/rigging` | 200 | 809 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/rigging-multileg` | 200 | 288 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/sfx-editor` | 200 | 1106 | **FAIL** | error-ui |
| `/sfx-gen` | 200 | 699 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/slicer` | 200 | 863 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/software` | 200 | 2507 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/software/aidj` | - | 2277 | **FAIL** | redirected(/projects) |
| `/software/aividmaker` | - | 4832 | **FAIL** | redirected(/software/xorn) |
| `/software/cpu-limit` | - | 3655 | ok | ok |
| `/software/desktop-buddy` | - | 4128 | ok | ok |
| `/software/doggos` | - | 7897 | ok | ok |
| `/software/golem-browser` | - | 7469 | ok | ok |
| `/software/quickshorts` | - | 4232 | ok | ok |
| `/software/siren` | - | 2277 | **FAIL** | redirected(/projects) |
| `/software/vocrec` | - | 4261 | ok | ok |
| `/sound-creator` | 200 | 175 | **FAIL** | thin(175) |
| `/speech-gen` | 200 | 869 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/spritely` | 200 | 875 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/spritesheet-analyzer` | 200 | 582 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/storyboards` | 200 | 3895 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/studio` | 200 | 2911 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /rest/v1/profiles?select=subscription_status%2Csubscription_expires_at%2Csubscription_plan_type%2Cpro_override&id=eq.875` (+2) |
| `/studio/developer-diary` | 200 | 2405 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` |
| `/studio/games` | 200 | 764 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` |
| `/studio/projects` | 200 | 1559 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` |
| `/studio/projects/feathers` | 200 | 8618 | WARN | warn: `599 /studio/trailers/feathers.mp4`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+1) |
| `/studio/projects/feathers/field-notes` | 200 | 9461 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` |
| `/studio/projects/feathers/field-notes/added-aurelia-with-refined-distance-coat` | 200 | 1721 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` |
| `/studio/projects/feathers/field-notes/dragonfly-camera-follows-body-pitch` | 200 | 1559 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` |
| `/studio/projects/feathers/field-notes/new-creature-hotkey-cycles` | 200 | 1552 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` |
| `/studio/projects/feathers/field-notes/staged-dragonfly-takeoff-and-pitched-flight` | 200 | 1718 | WARN | warn: `599 /studio/feathers/video/staged-dragonfly-takeoff-and-pitched-flight.mp4`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+1) |
| `/studio/prototypes` | 200 | 1726 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` |
| `/terms` | 200 | 2993 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/tileset-forge-v2` | 200 | 1083 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/tileset-generator` | 200 | 1047 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/tools-guide` | 200 | 8645 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/tools/audio-suite` | 200 | 676 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/top-up` | 200 | 550 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/tutorials` | 404 | 33 | **FAIL** | thin(33) |
| `/video` | 200 | 995 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/voxelgen` | 200 | 601 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/wiki` | 200 | 16475 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress` | 200 | 10628 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress/ai-video-gen` | 200 | 19555 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress/auto-sprite-v2` | 200 | 22840 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/wiki/sorceress/quick-sprites` | 200 | 15524 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress/seamless-tile-gen` | 200 | 16568 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/wiki/sorceress/slicer` | 200 | 15206 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress/sorceress-code` | 200 | 18503 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/wiki/sorceress/tileset-forge` | 200 | 20528 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/wiki/sorceress/true-pixel` | 200 | 18009 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/wiki/wizard-genie` | 200 | 5148 | WARN | warn: `599 /api/funnels/link`<br>`599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23` (+2) |
| `/wizard-genie` | 200 | 4153 | WARN | warn: `599 /api/funnels/link`<br>`599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link` (+2) |
| `/wizard-genie/app` | 200 | 649 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |
| `/wizardgenie` | 200 | 7610 | WARN | warn: `599 /signals/config/1096800318056838?v=2.9.445&r=stable&domain=sorceress.localhost&hme=cbe7cb90d14413a5ea42d5ead2d4fe3200a23`<br>`599 /api/funnels/link`<br>`599 /api/funnels/link` (+2) |

## 判据说明

- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）
- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON
- `error-ui`：页面错误态（Something went wrong / couldn't load / Page not found …）
- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）
- `redirected`：实际落点不是请求的路由（登录态/重定向异常）
- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）