# 站点克隆：picwish.cn（佐糖）

- 执行时间：2026-11-30
- 归档：`workspace/picwish/archive-picwish/`（最终 8600 条响应 / 367 页 HTML，**登录态**）
- 回放：`https://picwish.localhost/`（portless，pid 已登记），备用 `http://localhost:8788`
- 凭据：`workspace/picwish/credentials.json`（gitignored，账号为现场短信注册）

## 一、登录：用户名登录不存在，改人工登录

用户给的是「用户名 user836512 / 密码」，实际该站**不支持用户名登录**：

| 探测 | 结果 |
|------|------|
| 前端 `密码登录` 表单填 `user836512` | `请输入正确的手机号/邮箱`，**没有任何网络请求发出**（纯前端校验） |
| 登录页 bundle `LoginInitiator.*.js` | 只有 `login/email` 与 `login/telephone` 两个端点 |
| `POST /base/passport/v2/login/username`、`/login/account` | `404 passport.aoscdn.com not found` |
| `POST login/telephone`（用户给的手机号） | `{"status":11000,"message":"User not exist"}` |
| `GET /base/passport/v2/validates?telephone=…` | `{"state":0}` → 未注册 |

结论：账号在该站（product_id 482，.cn/.com 同产品）不存在；`user836512` 最终确认为**昵称**（注册后 `passport_user_info.nickname`）。

处置：改用 skill v1.6.0 新增的 `scripts/manual-login.mjs`（有头浏览器 + 用户自己填手机号与短信验证码），用户注册成功后在 `/create` 页面触发保存，得到 `auth.json`（cookie `TDC_itoken` + localStorage `passport_user_info.api_token`，user_id 74383181）。

## 二、采集

```bash
NODE_PATH=<common> node capture-all.mjs --out ./archive-picwish --state ./auth.json \
  --url https://picwish.cn/ --url https://picwish.cn/create --url https://picwish.cn/remove-background \
  --url https://picwish.cn/photo-enhancer --url https://picwish.cn/my-account
```

- 5 个 URL 分别抓取后合并：540 条响应，其中登录态业务接口 200（`users/74383181/oauth-bindings`、`vip/logs`、`payment/transactions`、`organization/tokens` 等），证明登录态有效
- 域名分布：qncdn.aoscdn.com 476（前端资源）、aw.aoscdn.com 11（API）、其余为埋点

## 三、回放修复（三处，副本留在 `workspace/picwish/serve.mjs`）

1. **登录态种子**：站点把 token 放 localStorage（`passport_user_info`），回放 origin 没有 → 登录按钮常驻。对 5 个入口 HTML 全跑 `inject-auth-seed.mjs`（13 键）。
2. **跨域主机本地化**：HTML/CSS 里 `https://qncdn.aoscdn.com/...` 等归档主机前缀剥成根相对路径；注入脚本把站点 JS 里拼出来的绝对 URL（`fetch`/XHR 到 `aw|gw.aoscdn.com`、`img` 的 src/srcset 到 `qncdn.aoscdn.com`）改写成根相对，500+ 条资源全部走本地归档。
3. **`window.isDevEnv=false`**：站点在 `location.hostname` 含 `localhost` 时把 API 基址切到 `devaw.aoscdn.com`（线上开发环境），回放会打到真实后端；注入后固定用 `aw.aoscdn.com` 并被第 2 条改写成本地路径。

踩坑：`String.raw` 之前，`serve.mjs` 用普通模板串拼接注入脚本，`\/` 被折成 `/` → 生成的 JS 正则以 `//` 开头变注释 → 语法错误、注入整体失效（表现为 `fetchPatched:false`、请求继续外打）。注入脚本一律 `String.raw`。

## 三·五、路由扩面（PW-2，2026-11-30 追加）

首次只抓了 5 个入口页，用户反馈 `https://picwish.localhost/ai-design-create` 等基础功能页**全空白**——serve 只服务清单内文件，未抓路由一律 204。

补采方式（新增 skill 脚本 `collect-site-urls.mjs` 枚举路由 + 分片并行采集 + 合并）：

```bash
node ../../.claude/skills/uiforge-site-clone/scripts/collect-site-urls.mjs   --start https://picwish.cn/ --start https://picwish.cn/create --state ./auth.json --hover 全部工具 --out urls.txt   # 59 个路由
split -n l/4 urls2.txt chunk-    # 已抓的 5 个排除，剩 54 个 + 4 个营销页 = 4 片并行
NODE_PATH=<common> node capture-all.mjs --out ./archive-pw-<片> --state ./auth.json $(sed 's/^/ --url /' chunk-<片> | tr -d '
')
node merge-archives.mjs archive-picwish archive-pw-aa archive-pw-ab archive-pw-ac archive-pw-ad   # +2343 → 2883 条
for f in archive-picwish/files/picwish.cn/*.html; do node ../../.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs --auth ./auth.json --files ./archive-picwish/files --entry $(basename $f); done
# 重启 portless 回放（index.json 启动时载入内存）
```

结果：**59 个路由全部 200 且 HTML >20KB**（脚本逐条 curl 校验无空页）；`/ai-design-create` 渲染出「佐糖AI设计师」工作台（3 模型 / 2K / 灵感库 / 电商套图入口），`/online-photo-editor` 正文 1977 字 58 图 0 破图。

## 三·六、路由补全至 sitemap 全集（本轮最终）

第一轮补采后用户仍反馈「其它链接没复刻」——原因有二，都不是渲染问题：

1. **只补了从两个页面能看到的链接**：登录态下 `/` 会跳 `/create`，营销首页（3000+ 字、上百条站内链接）根本没被浏览，其链接全部漏采；
2. **审计脚本自身有误**：把 `href="/faq/x.html"` 与归档路由 `/faq/x` 当成两个东西，报了 200+ 条假缺口。

修正 + 全量补齐的过程（每轮：抓 → 合并 → 全量重注入种子 → 重启 serve → 审计）：

| 轮次 | 依据 | 结果 |
|------|------|------|
| 1 | 5 个入口页 | 540 条 |
| 2 | 两页 + hover 菜单可见链接 59 个 | 2883 条 |
| 3 | 静态解析 126 个 HTML 的全部 href → 缺 67 | 4342 条 |
| 4 | 同上 → 缺 96 | 5428 条 |
| 5 | sitemap.xml 全集（294 path）→ 缺 178 | 8129 条 |
| 6 | 审计归一化修正（`.html` 与无扩展等价 + 尾斜杠等价）→ 缺 32 | 8464 条 |
| 7 | 4 个 301 路由做别名镜像（FAQ/协议页） | **缺失 0** |

最终：**367 个 HTML 页面 / 734 个可命中路由形态 / 8600 条响应**，`audit-route-coverage.mjs` 报缺失 0；抽查 `/ai-background-generator`（2416 字 / 93 图 0 破图）、`/ai-design-create`、`/online-photo-editor`、`/frequently-asked-questions.html`(301 别名) 全部正常。

过程中还踩到一个必须记录的坑：**重定向路由会把内容写进 `index.html` 覆盖首页**（详见 dev-docs/experience/uiforge-archive-redirect-overwrites-index-html.md），修复方式是剔除伪条目 + 从真站重新取回首页 HTML + 重注入种子。

## 四、验证结果（真实浏览器，portless 域）

| 页面 | 结果 |
|------|------|
| `/create`（工作台） | 登录态正确（无「登录/注册」，`我的团队`/`剩余3张免费试用`）；102 张图 0 破图；点用户头像弹出 `复制 UID / 我的账户 / 退出` |
| `/remove-background` | 正文 3105 字，124 张图 0 破图 |
| `/my-account` | 账户中心侧栏（我的订单/API 控制台/发票/兑换码/设置）渲染正常 |
| `/`（营销首页） | 登录态下站点 JS 自动跳 `/create`（真实站行为一致） |

已知局限：

- 少数模块 `import()` 与第三方脚本（GTM、livechat、Google GSI）仍走真实网络；断网时不影响布局与已归档 API（页面功能降级，不白屏）
- `organization/notice-config` 归档为 400（真站用当前 token 也返回 401 invalid token，未修）
- 抓不到依赖真实上传/生成的编辑器结果态（抠图结果图、AI 生成），只覆盖到提交前界面
- `create` 页的工具列表数据只覆盖抓取时可见的部分；深层子视图用 `capture-steps.mjs --interactive` 补采

## 五、沉淀

- skill v1.6.0：新增 `scripts/manual-login.mjs`（人工登录 → 触发保存 → `ls-dump.json`），SKILL.md 速查 + clone-flow.md 第 2 步 B 分支 + Error Policy 新增「凭据被前端格式校验挡住」条目
- 经验：`dev-docs/experience/uiforge-username-login-not-supported-manual-login.md`
- 经验复用：`uiforge-replay-cross-origin-cdn-and-frozen-clock.md`（跨域主机本地化）、`uiforge-replay-login-localstorage-whitepage.md`（localStorage 种子）

## 六、事后加固：把「抓不全」变成 skill 的默认闭环（2026-11-30 追加）

本轮最大的浪费是同一个缺口被用户提了两次。已把根因固化成工具，而不是文档叮嘱：

- **`scripts/fill-routes.mjs`**（新增）：一条命令跑完「审计所有 HTML 的站内 href（+ `--sitemap` 全集）→ 缺口分片并行补抓 → 合并（自动剔除 301 撞车条目）→ 对全部 HTML 重注入登录态种子 → 再审计」，循环直到缺失 0。已在本归档回归验证：`缺失路由 0`、`sitemap 294 条全部已归档`。
- **`scripts/audit-route-coverage.mjs`**：只看缺口时用；`.html` 与无扩展、尾斜杠两种写法归一化（旧版误报 200+ 缺口就是这个原因）。
- **`scripts/merge-archives.mjs`**：分片归档合并。
- clone-flow.md 新增 **第 3.5 步「路由完整性闭环（必做）」**，写明为什么必做（登录态 `/` 跳工作台导致营销首页没被浏览；204 空 body 的机制），并把它写进完成标准：**缺失路由 0 才算复刻完成**。
- workflow-mermaid.md 主流程图插入 ROUTES 节点（缺失>0 自循环）。
- skill 版本 1.8.0。
