# serve 冻结时钟 vs dashboard 的日期区间查询：599 未命中的真正原因

- 首次遇到：2026-12-07（克隆 aimeter.xk-devops.com，LLM Gateway Ops Console）
- 现象：回放 `/my/usage` 页面数据区空白，network 里 `GET /api/v1/my/usage?...` 返回 **599**（或旧版 204）

## 现象

归档里明明有 `GET /api/v1/my/usage?from=2026-12-01&to=2026-12-07&group_by=day&key_type=all` 三个变体（day/hour/model），回放却全部未命中。

把回放实际请求的 URL 打出来对比才发现问题：

```
回放请求:  /api/v1/my/usage?from=2025-06-25+00:00&to=2025-07-01+23:59&group_by=day
归档记录:  /api/v1/my/usage?from=2026-12-01+00:00&to=2026-12-07+23:59&group_by=day
```

**回放请求的是 2025 年 6 月底的区间**，而抓取时是 2026 年 12 月。

## 根因

`serve.mjs` 的注入脚本把浏览器时钟冻结成一个**硬编码常量**（为了回放稳定，防止相对时间漂移）：

```js
Date = class extends _d { constructor(){ super(1751328000000) } static now(){ return 1751328000000 } }
```

`1751328000000` = **2025-07-01**。

对这种 dashboard 站：
- SPA 用 `Date.now()` 算默认日期区间（「本周」「近 7 天」「本月」）
- 冻结在 2025-07-01 → 算出 `2025-06-25 ~ 2025-07-01`
- 与归档记录的查询区间完全不同 → 多个候选全不匹配 → 599 / 歧义拒绝

同样的坑会影响任何「用客户端时间构造查询参数」的页面：报表、账单、日志、趋势图。

## 解决方案

把 serve 注入的冻结时钟改成**抓取当天**（不是改数据，是让 SPA 算出与归档一致的区间）：

```bash
# 1751328000000 = 2025-07-01（默认值），替换成抓取时刻
sed -i 's/1751328000000/1796644800000/g' archive-<站点>/serve.mjs   # 1796644800000 = 2026-12-07T12:00Z
```

改完必须**重启 portless 的 serve 实例**（portless 自己起了一个，只重启自己手动起的端口无效）：

```bash
# 找 PID
powershell -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { \$_.CommandLine -match '<站点>.*node serve.mjs' } | Select-Object ProcessId"
taskkill //F //PID <pid> //T
node preview/register.mjs --site <站点> --start
```

修复后：请求 query 变回 `from=2026-12-01&to=2026-12-07`，未命中 0，文本 686 → 712（真站 708）。

## 更通用的做法（下次抓这类站先做）

1. **抓取前/后核对**：抓完 dashboard 站，把归档里所有含 `from=&to=` 的 API query 列出来，看区间是否就是「今天」。若回放时有 599，先比对 query 而不是先怀疑数据缺失。
2. **抓取时就固定时钟**：如果能在抓取侧也注入同样的冻结时刻（uiforge-archive 不直接支持），或用环境变量让 serve 读抓取时间戳，就不会出现这个 gap。目前最省事的是抓完立刻 `sed` 成抓取日。
3. **别把冻结时钟当无辜**：serve v1/v2 的 inject 里那行 `Date` 覆盖是**会影响业务逻辑的**，不止是显示时间。凡是 UI 里有日期选择器/时间范围筛选的表单页，都要检查。

## 相关

- 同轮另一个坑：`POST /auth/refresh` 抓取时未触发（token 新鲜），回放时 SPA 主动刷新 → 未命中。手动 `curl` 拿真实响应 + 计算 `#sha256(body).slice(0,12)` 作为 key 补登记即可（bodyHash 必须与回放请求体逐字节一致，实测 `#4bc63ca466e5` 与 unmatched-requests.jsonl 记录完全吻合）。
- 冻结时钟的正面作用：避免相对时间（「3 分钟前」）在回放里乱跳；对不依赖日期的展示页是有益的，不要无脑删。
