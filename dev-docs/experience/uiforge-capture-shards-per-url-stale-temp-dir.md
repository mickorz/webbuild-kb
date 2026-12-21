# capture-shards --per-url 重跑会空跑：临时目录未清导致 URL 被误判已完成

## 问题现象

用 `capture-shards.mjs --urls urls.txt --per-url --out-dir ./archive-site` 抓站，6 个 URL 失败（FAIL）。把失败 URL 单独写进 `retry.txt` 再跑一次：

```bash
node <skill>/scripts/capture-shards.mjs --urls ./retry.txt --out-dir ./archive-vibefather --ego --per-url --shards 2
# 输出：分片完成：ok=6 failed=0 用时 0.0 分钟
# 但归档里这 6 个页面依然 MISSING（index.json 条目不增）
```

脚本报 6/6 成功，用时 0.0 分钟，合并也正常打印，但目标路由在归档里查不到。

## 排查过程

- `--per-url` 模式给每个 URL 分配独立临时目录 `<out-dir>-u<序号>`（capture-shards.mjs 第 75 行 `dir: \`${outDir}-u${i + 1}\``），序号按**当次清单的下标**，不是按 URL。
- 上一轮遗留了 `archive-vibefather-u1 … u38`（失败的那几个是空目录，成功的带 index.json）。
- 重跑 6 个 URL 时又落到 `u1 … u6` —— 里面是**上一轮前 6 个 URL** 的归档（有 `index.json`），工作循环里 `if (existsSync(join(p.dir,'index.json'))) { okCount++; continue }` 直接当成「断点续抓已完成」跳过。
- 于是「成功」记在 retry 清单上，实际抓的是旧 URL；合并进主归档的也是旧条目（主归档条目数不变）。

## 根因

`--per-url` 的续抓判据（目录里有 index.json）与临时目录命名（按下标而非按 URL）错位：临时目录按序号复用，换清单后序号对应的 URL 全变了。

## 解决方案

重跑前清掉临时目录：

```bash
rm -rf archive-<site>-u*
node <skill>/scripts/capture-shards.mjs --urls ./retry.txt --out-dir ./archive-<site> --ego --per-url --shards 2
```

（临时目录已经合并进主归档，删掉不丢数据。）

补抓后核对三个数字再收工：`index.json` 条目数是否增加、目标路径在 HTML 条目里是否有命中、`audit-route-coverage.mjs` 的缺失数是否下降。

## 预防/注意事项

- 带 `--out-dir` 的 `--per-url` 跑法一律「先 `rm -rf archive-<site>-u*` 再跑」，尤其是只补几个失败 URL 时。
- 出现「ok 全过但用时接近 0 分钟」就是命中了这个陷阱（正常 ~8-15s/页）。
- 建议后续给 capture-shards 加「临时目录名带 URL 哈希/只补失败项时清零」的修复（属 skill 脚本改进项，未做，见下）。

## 实测案例 2：screenbench.dev（2026-12-21）——没先清理，新清单静默撞名

骨架层 27 页跑完后，另起一轮 9 页补抓（不同清单，同一个 `--out-dir ./archive-screenbench`）：

- 忘了先 `rm -rf archive-screenbench-u*`，第二轮 9 页落到 `u1…u9`（与第一轮前 9 页同名）。
- 这次的表象与案例 1 略不同：**ok=9 failed=0、用时 0.6 分钟看似正常**（不是 0.0 分钟），但合并后主归档条目数不变（172→172），`refund.html` 等新 URL 查不到。
- 直接用 UIForge 单 URL 模式抓到新目录验证正常，确认为同一根因：临时目录按下标复用 + 目录已有 index.json 即跳过。
- 修法同上：换新前缀 `--out-dir ./archive-screenbench-x` 重跑 9 页（`ok=9 用时 0.6 分钟`这次是真的），fast-merge 后条目 172→181。
- 教训强化：**判断是否真抓到，唯一可靠的是「主归档条目数是否增加 / 目标 URL 是否出现在 index.json」**，ok 计数与用时都不可信。
