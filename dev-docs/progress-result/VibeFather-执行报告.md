# 站点克隆：vibefather.ai（VibeFather，Vibe Coding 模板站）

- 执行时间：2026-12-18
- 归档：`workspace/vibefather/archive-vibefather/`（2702 条响应 / 300 页 HTML，**登录态**，232MB）
- 回放：`https://vibefather.localhost/`（portless，已登记预览页）
- 登录态：ego profile（`ego-login.mjs` 人工登录），`ls-dump.json` 导出 localStorage `vf_anon` + cookie `vf_src`
- 范围：用户选定「骨架 + 标签层」（详情层 2235 页按约定不抓）

## 一、登录（ego 人工登录，Google 账号）

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --url https://vibefather.ai/
# 用户在 ego 窗口里自己登录 → 回「登录好了」
node ../../.claude/skills/uiforge-site-clone/scripts/ego-login.mjs --finish
```

`--finish` 校验通过，当前页 `/account`。归档里 `GET /api/auth/get-session` 返回带 `user.name / user.email`（better-auth 风格 session）→ 登录态确实进了归档。

## 二、分级与采集

sitemap 索引（`/sitemap.xml`，curl 可直取，未被 Cloudflare 挡）共 5 个子表，合计 **2515 页**：

| 子 sitemap | 页数 |
|---|---|
| sitemap-templates-en | 759 |
| sitemap-templates-zh | 759 |
| sitemap-tags | 524 |
| sitemap-core | 327 |
| sitemap-learn | 146 |

```bash
node <skill>/scripts/plan-capture-tiers.mjs --start https://vibefather.ai/ --out ./tiers --sample 3
# 骨架 38 / 主题 262（全是 /tags）/ 详情 2235
```

- 骨架：`capture-shards.mjs --urls tiers/urls-skeleton.txt --ego --per-url --shards 3`（手工补 `/takedown`、`/account`）
- 主题层（用户选）：`--urls tiers/urls-theme.txt`（262 个 `/tags/*`，34.4 分钟，ok 261 / failed 1，失败页重抓成功）
- 收尾补抓：`/login`、`/ai/github-copilot`（被页面引用 592 / 300 次）

合并后 2702 条 / 300 页 HTML（自动 `localize-origin`）。

## 三、回放与体检

- `reload-replay.mjs --site vibefather --open` → `https://vibefather.localhost/` HTTP 200
- `verify-replay.mjs --archive ./archive-vibefather --wait 2500` → 302 条路由，FAIL 1，WARN 0
  - 唯一 FAIL 是 `/login`：登录态下真站返回 `307 Location: /account`，回放如实重放该跳转 —— 属预期行为，非缺陷
- 路由审计：缺失 1371 条，全部属于未抓的详情层（/templates 759、/zh 1256、/compare 95、/learn 72、/ai 38、/models 16）

## 四、踩坑

- `capture-shards.mjs --per-url` 的临时目录按 `<out-dir>-u<序号>` 命名且不清空；重跑失败 URL 时若旧目录还在，脚本按 `index.json` 存在判「已完成」并直接跳过，结果打印 `ok=N failed=0` 但归档没变（第一次重抓 6 页就是空跑）。重跑前必须先 `rm -rf archive-<site>-u*`；经验见 `dev-docs/experience/uiforge-capture-shards-per-url-stale-temp-dir.md`。

## 五、遗留

- 详情层 2235 页未抓（用户明确只要骨架 + 标签层），需要时按 `tiers/urls-detail.txt` 分组补抓
- 中文 `/zh/*` 1256 页未抓
- `/login` 在登录态下被真站重定向，未采到匿名登录页（如需请用匿名会话另采）
