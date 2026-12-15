# ego-lite 并发的真实上限与 UIForge 批量模式卡死（skillry 实战）

日期：2026-12-10　站点：skillry.dev（Next.js + Cloudflare，公开站）

## 现象

1. `uiforge-archive.mjs --urls urls.txt --ego`（批量模式）抓 **2 个以上 URL 时整个进程卡死**，`timeout` 掐断后只看到 `ego-browser batch capture failed (exit 143)`；同一份清单只抓 1 个 URL 却 26~38s 正常完成。
2. 同时起 5 个 `--ego` 单 URL 进程时，部分进程 **2~3 秒就失败退出**（远快于正常 25~38s/页）。
3. 中途 Ctrl-C / timeout 掐断批量抓取后，ego 里堆积了 **11 个页面**（5 个在跑 + 6 个残留），机器 CPU 被打满。
4. 页面数堆到上限后，新建的 space 会被降级/复用，表现为「抓下来的页面只剩资源、没有 HTML 本体」。

## 排查过程

| 验证 | 结果 |
|---|---|
| `ego-browser nodejs -e 'console.log(1+1)'` | 正常 → ego 服务活着 |
| 单 URL 手动 `goto` + `title` | 正常 → 导航本身没问题 |
| `--urls` 1 条 | 正常 26~38s |
| `--urls` 2 条（任意两个页面） | 卡死，无任何进度输出 |
| 2 个 `--ego` 单 URL 进程并发 | 两个都成功 |
| 5 个 `--ego` 单 URL 进程并发 | 部分 2~3s 失败 |
| `listTaskSpaces()` 清点 | 中断后残留多个 `uiforge-capture/batch` space |

## 根因

- **批量模式**：`ego-capture.mjs` 的 `runBatch` 在同一 Page 上循环，第二轮起 `freshDocument` 先 `goto about:blank` 再导航；在这个站点（Next.js + Cloudflare）上第二次 `page.goto` 的等待不与 CDP 事件收尾对齐，进程永不返回。属于 ego 运行时 + 该站点的组合问题，不是网络慢。
- **并发上限**：ego 运行时对同时存活的 space/Page 有预算。实测本机（Windows，ego lite 0.6.4）**3 路并发稳定、5 路并发会快速失败**。被掐断的进程不会执行 `finish()`，space 就留在后台 → 越累越多 → 撞预算 → 后续抓取静默降级。

## 解决方案

1. **配置文件**：`.claude/skills/uiforge-site-clone/config.json`

   ```json
   { "maxConcurrentEgoPages": 5, "cleanupEgoSpacesAfterCapture": true }
   ```

   `scripts/lib/ego-config.mjs` 读取，env `UIFORGE_MAX_EGO_PAGES` 可覆盖。

2. **并发闸门**：`scripts/capture-shards.mjs`
   - 开工前 `listAgentSpaces()` 清场，把上次残留的 agent space 全关掉；
   - 每 10 页校一次「ego 已开页面总数」，超出 `maxConcurrentEgoPages` 就按 id 从旧到新关残留（新开的 space 是自己在跑的，不能动）；
   - 进程级锁 `/tmp/uiforge-capture-shards.lock`，防止两个脚本各自按上限开页面（总数翻倍）。

3. **绕开批量模式**：`capture-shards.mjs --per-url --shards 3`
   - 一进程一 URL（各自新建并 `finish()` 自己的 space），代价是多 ~8s/页 的进程启动开销；
   - `--shards 3` 而不是 5：ego 实测并发能力只有 3，5 路会快速失败。

4. **收尾必清**：`scripts/ego-cleanup.mjs`（`fill-routes.mjs` 结束时也会自动调）。

## 预防 / 注意事项

- 抓取脚本**不要**用 `timeout` 硬掐批量进程；要掐就之后立刻跑 `ego-cleanup.mjs`，否则 space 泄漏会连着毁掉后面所有抓取。
- 清点页面数用 `listTaskSpaces()` 的 `recentTabTitles.length` 作代理（一次抓取一个 space 只有一个 Page，代理准确）。
- skillry 实测成本：`--per-url --shards 3` 约 **13s/页**（96 页 13 分钟）；单进程批量如果能用是 5~8s/页，但这个站不能用。
- 判断「是不是 ego 撞上限」的最快信号：单 URL 正常、并发就 2~3s 秒退、日志里偶尔出现「只有资源没有 HTML」。
