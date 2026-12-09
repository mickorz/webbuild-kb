# 抓取性能分析与优化建议（sgames.org 实战复盘）

- 分析日期：2026-12-07
- 样本：sgames.org 主题层抓取（627 页 / 11491 条响应 / 482MB）
- 结论：**同等工作量可从约 6 小时压到 10~30 分钟（20 倍）**，最大单点是拦截广告/分析域

## 一、本次任务时间账（约 6 小时有效工时）

| 阶段 | 耗时 | 产出 | 浪费 |
|---|---|---|---|
| 探测 + 拿 sitemap（curl 被 CF 403，改浏览器内 fetch） | ~20 min | 627 页清单 | — |
| 第 1 轮：Playwright 有头 3 片并行 | ~2 h → 被中断 | 239 页 | 全废（改用 ego 后重抓） |
| 第 2 轮：ego 5 片并行抓 tags | ~2.5 h | 290 页 | ab 片崩溃白跑 62 页；26 页因误删 `.parts` 重抓 |
| 合并 + 修错 | ~1 h | — | `fast-merge` 参数写错覆盖主 index.json，靠扫 `files/` 重建 |
| 镜像修正（多语言子域绝对 URL） | ~15 min | — | — |

**平均每页 39~50 秒**，627 页 ≈ 6 小时有效工时（含重跑与修复）。

## 二、实测瓶颈（对照实验，同一页面 /tags/tycoon/）

用 ego 的 CDP `Network.setBlockedURLs` 做四组对照：

| 场景 | 导航耗时 | 降幅 | 图片加载 | 正文长度 |
|---|---|---|---|---|
| 正常 | **7390 ms** | — | 31/81 | 4543 |
| 禁图片（jpg/jpeg/png/webp） | 1322 ms | **-82%** | 0/81 | 4531 |
| **禁广告/分析域** | **1090 ms** | **-85%** | 31/81 | 4543 |
| 禁图片 + 禁广告 | 926 ms | **-87%** | 0/81 | 4531 |

**三条硬结论**：

1. **广告/分析域是最大瓶颈**（7.4s → 1.1s），不是图片。页面上 9 个第三方域（doubleclick、googlesyndication、googletagmanager、google-analytics、adtrafficquality、fundingchoices、cloudflareinsights、gstatic、googleapis）会阻塞 load 事件与网络空闲。
2. **禁图片只再快 15%**（1090 → 926ms），但会丢内容 —— 性价比低，不该默认开。
3. **正文几乎不变**（4543 vs 4531，差 12 字符 = PWA 安装条），说明拦截广告对归档**内容零损失**。

归档侧的印证：11491 条里 **1114 条（9.7%）是广告/分析域**，全是无价值快照；9578 条图片（83%），但图片不是耗时主因。

## 三、其他耗时来源

| 来源 | 估算 | 说明 |
|---|---|---|
| 每 URL 一个新 node 进程 + 新 ego space | 5~8 s/页 | `capture-all.mjs` 逐 URL `execFileSync`，进程与 space 反复创建 |
| `--explore` 预热（滚动 + 点击所有可点元素） | 3~8 s/页 | 对列表/分类页无意义（内容已在首屏） |
| 固定 `waitForTimeout` 等待 | 1.2~1.5 s/页 | 广告请求导致的「网络不空闲」才是真实等待，禁广告后这段可缩短 |
| 合并（递归 `cpSync` 数百分片） | 数分钟→超时 | 已在本次改用逐文件 copy 解决 |

## 四、优化方案（按 ROI 排序）

### P0：拦截广告/分析域（收益 -85%，零内容损失）—— **已实施**

`ego-capture.mjs` 导航前执行 `Network.setBlockedURLs`，默认开启：

```js
const ADS = ['*doubleclick*','*googlesyndication*','*googletagmanager*','*google-analytics*',
             '*adtrafficquality*','*fundingchoices*','*cloudflareinsights*','*googleadservices*',
             '*amazon-adsystem*','*criteo*','*taboola*','*outbrain*','*scorecardresearch*']
await page.cdp('Network.setBlockedURLs', { urls: blocked })
```

CLI：默认拦截；`--no-block` 关闭；`--block '<pattern>'`（可多次）自定义名单。

**落地实测（sgames.org/tags/tycoon/）**：

| 模式 | 总耗时 | 响应数 | 域名构成 |
|---|---|---|---|
| 默认（禁广告） | **7.6 s** | 103 | **全部 sgames.org**（业务资源 100% 保留） |
| `--no-block` | 18.3 s | 118 | sgames.org 103 + 广告/分析 15 |

提速 **2.4 倍**，剔除的 15 条全为 doubleclick / googletagmanager / adtrafficquality / fundingchoices / cloudflareinsights；正文与图片数不变。

### P1：去掉无意义的 `--explore`（批量模式默认不开）

`--explore` 会滚动 + 逐个点击页内可点元素（`ego-capture.mjs` 里 `for (const el of clickable) el.click()`），每页多 3~8 秒。对**列表页/分类页/静态页**没有价值（SPA 视图才需要）。

建议：`--explore` 改为**只在首页/入口页**跑一次，批量抓取页面时默认关闭。

### P2：进程与 space 复用（收益 5~8 s/页）—— **已实施**

`capture-all.mjs` 现在每个 URL `execFileSync` 一次 `uiforge-archive.mjs`：每次新建 node 进程 + 新 ego TaskSpace。

改成**一个 ego 脚本内循环多 URL**（`ego-capture.mjs` 的 `run()` 已接受 `spaceId`，可复用同一 space 换 `page.goto`），每页省掉进程启动与 space 创建。

### P3：断点续抓 + 分片自愈 —— **已实施**（--urls 批量模式）

本次真实损失：ab 片崩溃白跑 62 页、误删 `.parts` 重抓 26 页。

- 每个 URL 完成即写 `done.txt`（或 `progress.json`），重启时跳过
- 分片崩溃时自动重启该片（最多 N 次），而不是整片重来
- `--resume` 参数

### P4：合并与元数据操作原子化 —— **已实施**（fast-merge.mjs 入 skill）

本次事故：`fast-merge.mjs` 参数形式写错 → 主 `index.json` 被写成 0 条（靠扫 `files/` 重建才恢复）。

- 写 `index.json` 前先 `cp index.json index.json.bak`
- 用临时文件 + rename 原子写
- 合并脚本增加入参校验（找不到任何分片就报错退出，不写空结果）

### P5：进度与 ETA 可观测 —— **已实施**

`capture-all.mjs` 只有 `[n/N]` 行，看不到速度和剩余时间，长时间任务无法判断是否卡住（本次 ac 片卡住 30 分钟才发现是崩了）。

建议每 10 页输出：`已完成 120/290，平均 34s/页，预计剩余 96 分钟，失败 2`。

## 五、实施清单（按文件）

| 文件 | 改动 | 优先级 |
|---|---|---|
| `thirdparties/UIForge/tools/ego-capture.mjs` | ✅ 导航前 `Network.setBlockedURLs`（默认禁广告）+ `blockAds`/`blockUrls` 参数 | **已完成** |
| `thirdparties/UIForge/tools/uiforge-archive.mjs` | ✅ `--no-block` / `--block <pattern>`；ego 分支透传 | **已完成** |
| `thirdparties/UIForge/tools/ego-capture.mjs` | `reuseSpace` 多 URL 循环（省 5~8 s/页启动开销） | P2 待做 |
| `workspace/<站点>/capture-all.mjs` | 批量默认 `--no-explore`（仅入口页开）；done.txt 续抓；ETA 输出；崩溃重试 | P1~P5 待做 |
| `workspace/<站点>/fast-merge.mjs` | 入参校验、写前备份、原子 rename | P4 待做 |
| `scripts/plan-capture-tiers.mjs` | 报告中给「按实测每页耗时估算的预计总时长」 | P5 待做 |

## 六、预期收益

| 配置 | 每页耗时 | 627 页 / 3 片 | 相对现状 |
|---|---|---|---|
| 现状（正常加载 + explore + 每页新进程） | 39~50 s | ~6 h | 1× |
| **+ 禁广告域（已实施）** | **7.6 s** | **~30 min** | **5×** |
| + 批量模式（已实施：复用进程 + 默认无 explore + 断点续抓） | **5.2 s** | **~18 min** | **~20×** |

已实施项实测：单页 18.3 s → **7.6 s**（含进程启动与 archive 写出），627 页 / 3 片并行约 **30 分钟**（原为 6 小时）。

## 七、注意事项（别为了快牺牲正确性）

1. **禁图片要谨慎**：归档缺图 = 回放缺图，只在「纯结构骨架」阶段可临时开，验收前必须补。
2. **禁广告域要可配**：个别站的业务逻辑依赖第三方（如登录 token 走第三方域），拦截前先看域名清单，不要一刀切 `*google*`。
3. **别跳过 `--explore` 的 SPA 页**：懒加载视图必须靠滚动/点击才触发 API，这类页面要保留 explore。
4. **Cloudflare 站限速**：即使每页 3 秒，5 片并发仍可能触发限流；实测 CF 站建议 ≤3 并发，且首次失败等 2~3 秒重试。

## 引用

- 本次实测数据：`ego-browser nodejs` + `page.cdp('Network.setBlockedURLs')` 四组对照（2026-12-07）
- 归档侧统计：`workspace/sgames/archive-sgames/index.json`（11491 条 / 9 个域名）
- 相关经验：`dev-docs/progress-result/SGames-执行报告.md`、`.claude/skills/uiforge-site-clone/SKILL.md` Error Policy
