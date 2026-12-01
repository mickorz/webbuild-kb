# 会话 TTL 很短的登录站：必须「每个 URL 前重新登录」，且验证要算 iframe

- 首次遇到：2026-12-01（宇宙第一工作台 yuzoudiyigongzuotai.cn 全站重采）
- 涉及：`uiforge-archive.mjs` + 站点本地 `recapture-all.mjs`

## 现象

批量采集（`fill-routes --sitemap --concurrency 4`，45 条路由）看起来“成功”，但每轮只新增个位数条目；归档里 `/login` 条目反复出现，回放时 `/ops-tools`、`/bookshelf`、`/studio` 等页面只剩导航条。

同时另一个误判：用父页 `document.body.innerText.length` 判断“页面空白”，把 iframe 视图（`/ops-tools` → `/ops-tools-frame?embed=1`）全部判成空。

## 排查过程

1. 直接看 capture 结果：一条 108 条响应的记录里 `/login` 出现 3~10 次 → SPA 在抓取过程中跳了登录页。
2. 验证 auth.json 是否还有效（同 context 连续访问 3 个路由）：刚登录时 1419 / 3117 字（正常渲染）；**20 分钟后同一 auth.json 只有 637 字**，URL 变成 `/login?next=/xxx`。
3. 排除并发因素：新开 4 个 context 共享同一 token，只要在有效期内全部正常；cookie 值在多次请求间不轮换。
4. 结论：`__Secure-better-auth.session_token` 的**绝对有效期很短（约 15~25 分钟）**，不随请求续期。

## 根因

better-auth 的会话 TTL 由服务端配置决定，短 TTL 站点上“登录一次 → 批量抓几十个 URL”必然中途失效；而 SPA 在会话失效时不会报错，只是静默重定向到登录页，于是归档里塞满登录页 HTML，API 数据全缺。

## 解决方案

站点本地 `recapture-all.mjs`（模板见 `workspace/yuzou-workbench/recapture-all.mjs`）：

```js
for (const url of urls) {
  spawnSync('node', ['login-capture-local.mjs'])            // 每个 URL 前重新登录，覆盖 auth.json
  spawnSync('node', [TOOL, url, '--out-dir', part, '--explore', '--storage-state', './auth.json'],
            { env: { ...process.env, NODE_PATH: common } })  // NODE_PATH 必须指向 workspace/common
  mergeInto(mainArchive, part)                               // 同 key 覆盖，文件复制
}
```

- 50 条 URL ≈ 25 分钟（每条约 25~30 秒），得到 315 条响应 / 83 API 端点
- `fill-routes.mjs` 也补了 `--relogin "<cmd>"` + `--batch N`（每轮 N 条 + 每轮前重登），用于“按缺口补抓”的场景

## 验证的正确姿势（iframe）

```js
let total = 0
for (const f of page.frames()) { try { total += (await f.innerText('body')).length } catch {} }
```

`/ops-tools` 父页只有 185 字（导航），内容在 iframe 里；父页 + frames 合计 406 字，与真站完全一致。**只看父页 innerText 会把 iframe 视图误判为空白页**。

## 预防/注意事项

1. 抓登录站前先测一次会话寿命：登录 → 记 token → 每隔 5 分钟访问一个业务路由，看正文是否掉到登录壳的短文本。
2. 站点会话短就不要用“一次登录抓全部”：改成每 URL/每 N 条重登（`--batch` 配合 `--relogin`）。
3. 看到归档里 `/login` 条目反复出现，先怀疑会话过期，而不是选择器或工具问题。
4. 回放验收要按 frames 合计字数与真站对比，尤其是“一键起号 / 工作台”这类 iframe 视图。
