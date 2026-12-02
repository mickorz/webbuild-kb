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

## 二·五、MC-2 补采结果（2026-12-02 当天完成）

用 `capture-steps.mjs` 对 `/storehouse`、`/templates`、`/free-canvas`、`/home` 做了补录（等待 + 滚动触发懒加载），归档 624 → **673 条**。

**发现并修复了一个 serve v1 的匹配缺陷**：真站 `/storehouse` 的卡片列表来自 `POST /api/v2/common/models`（body `{page:1,pageSize:30,...}`，响应 8KB 含卡片），而 `/templates` 对同一 URL 发的是**另一个 body**（`{page:1,pageSize:1,condition:[nano-banana-2]}`，响应 170B 只有模型名）。v1 serve 的 byNorm 兜底不看请求体，两条同 URL 条目「后写者赢」——轮到 /storehouse 回放时命中了 170B 的空清单，页面只剩筛选标签。

修复（archive-mochu/serve.mjs，v1 内的局部增强）：byNorm/byPath 同签名多条时**按响应文件实际大小取大者优先**（statSync 启动时一次性读）。修正后：
- `/templates` 558 = 真站 558（"模板暂时加载失败"消失，presetsByModel 正常发出并命中）
- `/storehouse` 1844 = 真站 1844（J17/T26 卡片全部渲染）

最终 15 路由对照验收：**11 全等 + 4 个差 ≤60 字（时间敏感的签到/特惠横幅）**，0 个结构性缺失。注意：`upgrade-replay-serve.mjs`（serve v2，请求体指纹匹配）是这类「同 URL 多请求体」问题的正规解，本次已在归档升级过 v2 但又混用了 v1 增强版——两份行为都已验证可用。

## 三、局限（如实）

- 生成类动作（生图/抠图执行）需要算力点数且走 `/sdapi/`，只覆盖到提交前界面。
- 阿里云验证码 JS 在离线回放不可用（登录流程离线走不通，不影响已登录视图）。

## 四、可复用产物

- `capture-routes.mjs`：逐路由采集 + 增量合并 + LOGIN-REDIRECT 检测，适合会话较短的站；比 capture-all.mjs 多了「每条立即合并」
- **SPA 路由清单提取法**：`grep -oE 'path:"/..."' app.*.js`，比靠链接枚举覆盖面大得多（本次 51 vs 链接可见 ~10），已验证有效
