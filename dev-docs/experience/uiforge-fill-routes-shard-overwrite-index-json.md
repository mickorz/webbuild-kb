# fill-routes 并行分片在 uiforge-archive 覆盖式 index.json 下大量丢条目

- 首次遇到：2026-12-04（克隆 pogglo.com，sitemap 全集 675 条路由）
- 涉及工具：`.claude/skills/uiforge-site-clone/scripts/fill-routes.mjs` + `thirdparties/UIForge/tools/uiforge-archive.mjs`

## 现象

`fill-routes.mjs --concurrency 6 --sitemap` 对 675 条待补路由跑第 1 轮，约 35 分钟后合并只 `+131 条`，「剩余缺失 692」比待补数还大；进入第 2 轮重复同样模式，永远收敛不到缺失 0。

## 排查过程

1. 日志只有 `合并 +131 条 → 共 229 条`，无错误详情。
2. 手动跑单个游戏页 URL（`uiforge-archive.mjs <url> --out-dir ./archive-test-one`）11 秒成功、83 条响应、退出码 0——单页抓取没问题。
3. 对同一 out-dir 连续跑第二个 URL：index.json entries **83 → 10**，即 uiforge-archive 对已存在的 out-dir 是**覆盖式重写**（不追加）。
4. 读 fill-routes 源码确认：`runCapture` 把一组 URL 串行跑进**同一个分片 out-dir**，每轮 execFile 都覆盖上一轮的 index.json → 合并时每个分片只剩**最后一个 URL** 的 entries（131 条 ≈ 6 分片 × 最后 URL 的 ~20 条响应）。
5. 讽刺的是 `mergeParts` 里有 `cpSync(part/files → archive/files)`——files/ 文件全拷进主归档了，但没有 index.json entry 登记，serve 照样 204。

## 根因

两个工具的前提假设不匹配：

- uiforge-archive 单次运行 = 一个完整归档（覆盖式写 out-dir 的 index.json）
- fill-routes 的分片 = 复用一个 out-dir 串行跑多 URL，假设条目会累积

## 解决方案

大站（几十页以上）放弃 fill-routes 的并行分片模式，改用 **capture-all.mjs 分片并行 + merge-archives.mjs 合并**：

```bash
# 每片一个独立 out-dir，capture-all 内部逐 URL 抓完立即合并 entries（内存 Map 累积）
split -n l/8 urls-all.txt urls-part-
for p in aa ab ac ad ae af ag ah; do
  nohup env NODE_PATH="<common>" node capture-all.mjs --out ./archive-site-part-$p \
    $(sed 's/^/--url /' urls-part-$p | tr '\n' ' ') > part-$p.log 2>&1 &
done
# 全部「合并完成」后并回主归档
node <skill>/scripts/merge-archives.mjs ./archive-site ./archive-site-part-aa ...
```

实战（pogglo.com）：672 URL 分 8 片并行，约 35 分钟完成，合并 +3933 条；游戏 iframe 本体（另一域 211 URL）同法再补 2954 条。

### 坑中坑：参数拼接

`sed 's/^/--url /' urls.txt | tr -d '\n'` 会把换行**删掉**导致 URL 和下一个 `--url` 粘连（实测变成 `https://site/publish/--url` 只抓到 1 个错 URL）。必须用 `tr '\n' ' '`（换行变空格）。

### fill-routes 保留价值

- 缺口少的轮次补抓（每轮待补十几条时它的闭环仍然方便）
- 它的审计函数已修「目录式 index.html 布局」匹配（见 uiforge-portal-crossdomain-iframe-games.md），且支持 `--relogin`（会话 TTL 短的登录站仍首选）

## 预防/注意事项

- 用 fill-routes 跑大站前先看第 1 轮合并数：**合并条数 ≪ 待补数就是踩了这个坑**，别让它跑满 6 轮
- capture-all 的 `[n/N]` 进度计数不可靠（stdio inherit 会冲掉部分行），以日志末尾「合并完成」为准
- Windows 下杀后台链要用 PowerShell 按命令行找 PID（`Get-CimInstance Win32_Process`），git-bash 的 `$!` 是 MSYS 映射 PID，`taskkill //F //PID` 认不得
