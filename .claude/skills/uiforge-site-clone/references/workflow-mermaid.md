# workflow-mermaid — uiforge-site-clone v1.7 全流程图

生成于 2026-11-29（yuzou-workbench 实战后定稿）。节点编号对应 references/clone-flow.md 的步骤。两张图：主流程（含审计修补回路）、登录捕获判定细节。

## 1. 主流程

```mermaid
flowchart TD
    U["用户：复刻 / 克隆 / 镜像 / 抓取某网站"] --> SKILL["必须走 uiforge-site-clone skill<br>（.claude/skills/ 下，skill_search 搜不到也直接读 SKILL.md 执行）"]
    SKILL --> INPUT["确认输入：目标 URL、站点目录名<br>workspace/站点名/、凭据（登录站必填）"]
    INPUT --> ENV{"workspace/common<br>playwright 环境就绪？"}
    ENV -- "否（首次）" --> ENV0["第 0 步 环境准备<br>ls 缓存 build → 按映射锁版本 npm i playwright@x<br>git submodule update --init --recursive thirdparties/UIForge"]
    ENV0 --> GATE
    ENV -- "是" --> GATE{"第 1 步：探测登录墙<br>（curl grep / 匿名试抓）"}
    GATE -- "有登录墙" --> ASK["硬性停下：向用户索要账号密码<br>（旧凭据也需确认沿用）→ credentials.json"]
    ASK --> LOGIN
    GATE -- "公开站（跳过登录）" --> CAP
    LOGIN["第 2 步 login-capture.mjs v1.4<br>domcontentloaded + 等密码框选择器<br>填可见框 → 点表单 submit<br>生效判据任一：session cookie / URL 离开 / 密码框消失"]
    LOGIN -- "成功 → auth.json" --> CAP
    LOGIN -- "失败（SPA 特殊表单）" --> LOCAL["写站点本地变体脚本<br>（login-capture-local.mjs 模式）<br>人工核对表单结构"]
    LOCAL --> LOGIN
    CAP["第 3 步 抓取 Archive<br>NODE_PATH 指向 workspace/common"]
    CAP --> SPA{"站点形态"}
    SPA -- "单入口 / 公开站" --> CAP1["uiforge-archive.mjs --explore<br>--storage-state ./auth.json"]
    SPA -- "SPA 多路由站" --> CAP2["capture-all.mjs 多 URL 合并抓取<br>urls.txt 含 *-frame?embed=1 iframe 路由<br>nohup 后台，每 URL 约 1 分钟"]
    CAP1 --> ROUTES
    CAP2 --> ROUTES
    ROUTES["第 3.5 步 fill-routes.mjs（必做）<br>审计所有 HTML 的站内 href + sitemap 全集<br>缺口→并行补抓→合并（剔 301 撞车）→重注入种子→再审计"]
    ROUTES -- "缺失路由大于 0" --> ROUTES
    ROUTES -- "缺失路由 0" --> SERVE
    SERVE["第 4 步 node serve.mjs<br>http://localhost:8787<br>立即用默认浏览器打开给用户"]
    SERVE --> VERIFY["第 5 步 渲染验证<br>root 非空 / 非登录页 / 无阻塞报错<br>等懒加载 iframe 几秒再断言"]
    VERIFY -- "白屏 + GET /login.html 失败" --> SEED["第 6 步 inject-auth-seed.mjs<br>注入 localStorage 登录态种子（幂等）<br>（cookie 会话站不需要）"]
    SEED --> VERIFY
    VERIFY -- "渲染通过" --> AUDIT
    AUDIT["api-coverage-audit.mjs<br>端点 / 异常状态 / 变体冲突<br>POST 缺请求体 / 回放未命中"]
    AUDIT --> JUDGE{"报告判读"}
    JUDGE -- "异常状态 ≥400" --> CMP["登录态浏览器 fetch 真站比对<br>（禁止 curl+旧 cookie 当基准）"]
    CMP -- "真站也异常 → 语义保真" --> OK
    CMP -- "采集污染（真站 200 归档 401）" --> PATCH["修补：登录态取真实 body<br>覆写 files/ 文件 + index.json status<br>重启 serve.mjs（index.json 启动时载入内存）"]
    PATCH --> VERIFY
    JUDGE -- "覆盖不足 / 多步视图缺失" --> STEPS["capture-steps.mjs --interactive<br>人工操作补录 → 合并归档 → 重审计"]
    STEPS --> AUDIT
    JUDGE -- "data-* 特性开关烤入" --> FLAG["grep files/ 入口 html 的 data- 标志<br>与真站比对批量修正（serve 读最新文件）"]
    FLAG --> VERIFY
    AUDIT -- "干净" --> INTERACT
    OK --> INTERACT
    INTERACT["第 7 步 交互验证<br>真实点击 ≥1 个页内交互<br>（选项卡 / 过滤 / 弹层）"]
    INTERACT --> REPORT["汇报：归档路径 / 响应数 / 验证结果 / 局限<br>敏感数据确认 gitignore 后提交"]
```

## 2. 登录捕获判定细节（第 2 步展开）

```mermaid
flowchart TD
    S["goto 登录入口页<br>waitUntil domcontentloaded（SPA 常驻轮询，禁用 networkidle）"] --> W["waitForSelector 密码框（30s）"]
    W -- "超时" --> F1["退出码 2：可能不是登录页<br>人工确认 / 本地变体脚本"]
    W -- "出现" --> H["等 2s 挂载 → 只填【可见】的邮箱/密码框<br>（蜜罐隐藏表单不碰）"]
    H --> C1{"密码框所属 form<br>有可见 submit 按钮？"}
    C1 -- "有" --> K1["点 form submit"]
    C1 -- "无" --> K2["点可见的同名文本按钮<br>（绝不能裸点 getByRole.first()——会点中壳内隐藏按钮）"]
    K1 --> WAIT["等 6s（重定向 + 会话写入）"]
    K2 --> WAIT
    WAIT --> D{"生效判据（任一即成功）"}
    D -- "① 会话 cookie（名字含 session/token/auth）" --> SAVE
    D -- "② URL 离开登录路径" --> SAVE
    D -- "③ 密码框全部消失（壳常驻隐藏表单时此判据永远不满足，属正常）" --> SAVE
    D -- "全不满足" --> F2["退出码 2：核对凭据 / --button-text<br>仍败 → 本地变体脚本"]
    SAVE["保存 storageState → auth.json（退出码 0）"]
```

## 3. 审计判读速查

| 报告项 | 含义 | 处理 |
|---|---|---|
| 异常状态 ≥400 | 归档里存了非 2xx | 登录态浏览器 fetch 真站比对：一致=语义保真；污染=修补+重启 serve |
| 变体冲突 | 同端点多条目（如 ?index=1..5） | 通常合法变体，勿合并 |
| POST 缺请求体 | 旧格式归档无 reqBody | key 无指纹，回放可能歧义；重要接口用 capture-steps 重采 |
| 回放未命中 | 回放期请求没匹配到条目 | unmatched-requests.jsonl 找缺口 → 补采 |
| 文件缺失 / 丢弃 | 归档完整性问题 | 重抓对应 URL |

## 4. 错误分支速查

| 症状 | 去处 |
|---|---|
| `Cannot find module .../UIForge/tools/...` | submodule 未 init：`git submodule update --init --recursive` |
| chromium build 不存在 / install 超时 | 别硬下载，按映射锁缓存命中的 playwright 版本 |
| `Playwright not found` | NODE_PATH / cwd/../common 解析（git-bash 用 cygpath -w） |
| 回放白屏 + /login.html 404 | localStorage 种子注入（inject-auth-seed.mjs） |
| 抓取响应数明显偏少 | token 过期，重跑 login-capture 刷新 auth.json |
| 端口 8787 被占 | 按 PID 单独处理（禁杀全部 node） |

版本历史：v1.4（2026-11-29）触发条件硬性化 + login-capture v1.4 + 采集污染修补流程；此前见 SKILL.md frontmatter。
