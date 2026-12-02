# 站点克隆：mochu.art（魔触AI）

- 执行时间：2026-12-02
- 归档：`workspace/mochu/archive-mochu/`（624 条响应 / 50 个 HTML / 85 个 API 端点 / 67MB，登录态）
- 回放：`https://mochu.localhost/home`（portless），备用 `http://localhost:8791`
- 登录：用户手动登录（manual-login.mjs），账号存 `credentials.json`（本次未提供密码，验证码登录）
- 登录态载体：localStorage `token`（UUID）+ `userInfo`；种子已注入全部 25 个入口 HTML

## 一、抓取

1. `manual-login.mjs` → 用户在 `/login` 完成验证码登录，落 `/home`，保存 `auth.json`（localStorage `token=UUID`，user_id 381561040）
2. 首次 `uiforge-archive /home --explore`：105 条（29 API）
3. `fill-routes.mjs --sitemap`：sitemap 只有 6 条营销页，2 轮后缺失 0（但那是从已抓页面能看到的链接）
4. **SPA 路由清单从 JS bundle 提取**：`app.*.js` 里 `path:"/..."` 共 51 条路由（`/tool/aiCreate/*` 16 个工具视图、`/tool/study/*` 4 个、账户/团队/邀请等），手工整理 48 条写入 `routes.txt`
5. `capture-routes.mjs` 逐条采集 + 增量合并（合并时 HTML 同名改 `__<route>.html`），**0 条 LOGIN-REDIRECT**，最终 624 条

## 二、回放验证（portless 域）

| 路由 | 回放正文 | 说明 |
|------|---------|------|
| /home、/studio、/setting | 1131 字 | 登录态完整（昵称、积分 520、团队） |
| /tool/aiCreate/style-generate 等 16 个工具视图 | 255~611 字 | 表单/参数面板/风格标签全部渲染 |
| /storehouse（我的资产） | 291 字 vs 真站 1844 字 | 见下方局限 |
| /templates | 558 = 真站 558 | 完全一致 |
| /about.html、/guides/* | 静态页 | 正常 |
| 回放期间 204 未命中 | **0** | 清单内请求全部命中 |

## 三、局限（如实）

- **`/storehouse` 内容区比真站短**：风格预设卡片网格（真站 1844 字）在回放里只渲染出筛选标签。API 数据（`stylePresets.json` 等）都在归档里且回放 0 未命中，差异来自真站该视图是**滚动分页**——首屏只有分类标签，卡片由滚动触发的后续请求填充，explore 的滚动预热没有触发到那批请求。补法：`capture-steps.mjs --interactive` 在真站滚到底再录一次。
- 生成类动作（生图/抠图执行）需要算力点数且走 `/sdapi/`，只覆盖到提交前界面。
- 阿里云验证码 JS 在离线回放不可用（登录流程离线走不通，不影响已登录视图）。

## 四、可复用产物

- `capture-routes.mjs`：逐路由采集 + 增量合并 + LOGIN-REDIRECT 检测，适合会话较短的站；比 capture-all.mjs 多了「每条立即合并」
- **SPA 路由清单提取法**：`grep -oE 'path:"/..."' app.*.js`，比靠链接枚举覆盖面大得多（本次 51 vs 链接可见 ~10），已验证有效
