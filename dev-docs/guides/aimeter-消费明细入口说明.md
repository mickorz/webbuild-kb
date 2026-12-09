# 消费明细在哪：aimeter 的两个「明细」入口

## 结论速查

| 入口 | 路径 | 回放可用性 |
|---|---|---|
| **普通用户消费明细** | `/my/usage` → 「用量明细」tab | ✅ 可用，已补抓 page 1-10（共 8545 条 / 171 页） |
| **API Key 行的「消费明细」按钮** | `/keys` → 点按钮 → `/admin/usage-cost?key_id=<id>` | ❌ 跳 `/403`（管理后台能力，当前账号无权限）**真站完全一致** |

## 两种情况分别是什么

### 1. `/my/usage` → 「用量明细」（这是你要找的消费明细）

`/my/usage` 页面上有两个 tab：「用量概览」和「用量明细」。

- 用量概览：本月预算、模型消耗分布、优化建议
- **用量明细**：逐条消费记录表格（时间、模型、token、调用方 IP、费用），带日期区间/分页筛选

数据 API：`GET /api/v1/my/usage/logs?from=<起>&to=<止>&key_type=all&page=<n>&page_size=50`

回放实测：共 **8545 条 / 171 页**，第 1 页完整；本次已补抓 **page 1-10** 的响应入库，翻页内容各不相同（13662 → 12492 字符），0 异常响应。

**限制**：171 页只抓了 10 页，翻到 11 页以后会回退显示第 10 页内容（serve v2 的 `query-variant-fallback`，会记 unmatched 但不报错）。如需更多页，重跑补采脚本改页数即可。

### 2. `/keys` 页面每行的「消费明细」按钮（管理后台功能）

源码里这个按钮的 handler 是**路由跳转**而不是打开弹窗：

```js
function h(o){ O.push({ path: "/admin/usage-cost", query: { key_id: o.id } }) }
```

即：点它 → 跳到 `/admin/usage-cost?key_id=<keyID>`。

`/admin/usage-cost` 属于管理后台（`/admin/*` 下 36 条路由之一），普通成员账号被路由守卫拦到 `/403`：

> 403 没有访问该页面的权限
> 该页面属于管理后台能力，当前账号无权访问。预算管理、平台配置等后台模块目前只对平台管理员开放；如需调整，请联系平台管理员。

**已验证真站行为完全相同**：直接访问 `https://aimeter.xk-devops.com/admin/usage-cost` 也跳 `/403`，文案逐字一致。所以回放不是缺陷，是账号权限。

## 附：回放与真站的一个数据差异（正常现象）

回放 `/keys` 显示 1 个 Key（`apikey1 sk-****1931`）并带「消费明细」按钮；真站现在显示「暂无数据」——因为那个 Key 在抓取后被删除了。回放展示的是**抓取时刻快照**。

## 如果要看真正的管理员消费明细

需要管理员账号（`is_admin` 或平台管理员角色）。流程：用管理员账号重新跑人工登录 → 重抓 `/admin/usage-cost` 等 admin 路由（36 条）→ API 403 会变成 200 并带上真实数据。

## 相关文档

- dev-docs/experience/uiforge-frozen-clock-breaks-date-range-queries.md — 日期区间查询与冻结时钟的冲突（`/my/usage` 曾经全部 599 的根因）
- dev-docs/progress-result/Aimeter-执行报告.md — 本次复刻完整记录
