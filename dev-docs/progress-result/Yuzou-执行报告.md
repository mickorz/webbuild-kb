# Yuzou（宇宙第一工作台）执行报告 —— 站点交互级克隆

**日期**：2026-11-29
**目标站点**：https://yuzoudiyigongzuotai.cn/ （原生 JS SPA + better-auth 登录 + FastAPI 风格 JSON API）
**账号视角**：普通用户 mickorz（role=user，5 试用积分），admin 视角未采集

## 交付清单

| 形态 | 位置 | 说明 |
|------|------|------|
| **UIForge 交互回放站**（YZ-2，本次主线） | `workspace/yuzou-workbench/archive-yuzou/` | skill 流程产出；50 URL 合并采集 **311 条响应**（87 API 载荷 / 63 JS / 40 CSS / 42 字体 / 第三方 CDN 图片）；`node serve.mjs` → http://localhost:8787 |
| 静态复刻站（YZ-1，前期） | `dev-examples/clone-yuzou-workbench/` | site/ 289 文件镜像 + pages/ 41 路由登录态快照 + replica/ 41 页（`python3 serve-clone.py 8742`） |

## 执行过程

1. **登录捕获**：skill 自带 login-capture 三连坑（networkidle 超时 / 蜜罐隐藏按钮 / 密码框判定失效），写站点本地变体 `login-capture-local.mjs` 解决，产出 `auth.json`（session cookie）。→ 经验沉淀 `dev-docs/experience/better-auth-spa-login-automation.md`
2. **playwright 环境**：latest 需 chromium-1255（无缓存、下载超时），实测版本→build 映射后锁定 `playwright@1.64.0`（命中缓存 1248）。→ `dev-docs/experience/playwright-version-chromium-cache-mismatch.md`
3. **全站采集**：`capture-all.mjs` 合并采集 50 URL（33 主路由 + 12 iframe 页 + 5 落地页 + login），每页 100+ 响应；`UIForge` submodule 需先 `git submodule update --init --recursive`。
4. **审计修补**：`api-coverage-audit.mjs` → 82 端点 / 0 回放未命中 / 0 截断；`/api/skill-library` 采集瞬间会话竞态拿到 401，用登录态浏览器 fetch 的真实 200 数据修补归档（改 entry+文件后**重启 serve** 生效）。→ `dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md`
5. **验证**：浏览器实测回放站——首页（登录态完整）、`/ops-tools` 一键起号 iframe 工作台（3 Tab + 助手对话 + 24 按钮）、`/hotspots`（12 平台热榜）、`/market`（AI 超市 1023 条 + 分类计数）、`/tie-tu`（贴图号表单/卡片预览/风格标签）、`/skills`（6 技能 + 分组过滤交互 ✅）。导航隐藏标志 `data-video-board-enabled` 采集瞬间的 0 已批量修为 1。

## 验收结论

回放站与真站在登录普通用户视角下**渲染一致、数据一致、导航/交互可用**；真站自身 404 的 URL（/bookshelf-frame?embed=1、/video-remix-frame?embed=1、/one-click-image）在回放中同样 404，语义保真。

## 遗留问题

见 `dev-docs/progress/执行进度.md`「遗留问题（宇宙第一工作台克隆）」：积分消耗型功能仅表单态、admin 视角 403 未采集、登出态未采集。

## 相关提交

- YZ-1 静态复刻：`8d0ef32`、`da7caa8`（dev-examples/clone-yuzou-workbench）
- YZ-2 UIForge 回放：本次提交（workspace/yuzou-workbench 脚本 + 文档）
