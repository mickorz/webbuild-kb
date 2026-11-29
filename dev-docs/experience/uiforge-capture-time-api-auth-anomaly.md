# UIForge 采集瞬间的 API 鉴权异常污染归档（401 vs 真站 200）

**日期**：2026-11-29（宇宙第一工作台克隆验收时发现）

## 问题现象

UIForge 全站采集完成、回放验证时，`/skills` 技能页在回放站只显示未授权态。`api-coverage-audit.mjs` 报告异常状态：`GET /api/skill-library → 401`，而同一时刻真站（浏览器登录态）该接口返回 200（技能库 JSON）。归档里其他 86 条 API 状态全部与真站一致。

## 排查过程

1. 用旧 curl cookie 直接请求真站该接口 → 也是 401（`{"detail":"请先登录"}`），一度误判为「真站行为如此」。
2. 在真站登录态的浏览器页面里 `fetch('.../api/skill-library', { credentials: 'include' })` → **200**，1770 字节技能库数据。
3. 结论：采集器启动早期该请求发出时会话尚未生效（better-auth 会话轮换/cookie 写入竞态），**采集瞬间**拿到了未登录响应；旧 curl cookie 是 12:16 的过期会话，同样 401，不能作为真站基准。真站基准必须在**当前登录态浏览器内**取。

## 解决方案

对少数受污染条目做归档修补（不重跑全站采集）：
1. 登录态浏览器 fetch 拿到真实 body；
2. 直接改 `archive-yuzou/files/<host>/api/skill-library.json`（写入真实 JSON）；
3. 改 `archive-yuzou/index.json` 对应 entry 的 `status: 401 → 200`；
4. **重启 serve.mjs**（index.json 在启动时一次性载入内存，改完不重启不生效）；
5. `curl localhost:8787/api/skill-library` 验证 200 + 数据完整。

## 预防 / 注意事项

- 采集前先在浏览器里手动走一遍登录 + 首页加载，确认会话完全生效后再启动批量采集；采集器每个 URL 独立 goto，首个 URL 最容易撞上会话竞态。
- 验收时必跑 `api-coverage-audit.mjs`，异常状态（>=400）逐条与**登录态浏览器 fetch** 的真站结果比对，不要拿 curl+旧 cookie 当基准。
- 归档是「文档化的可编辑产物」：小范围数据污染修补（改 entry + 文件 + 重启 serve）远比重采便宜。
