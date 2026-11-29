# better-auth SPA 登录自动化三坑（networkidle / 蜜罐按钮 / 密码框判定失效）

**日期**：2026-11-29（宇宙第一工作台 login-capture 时发现，站点为原生 JS SPA + better-auth）

## 问题现象

用 uiforge-site-clone skill 自带的 `login-capture.mjs` 登录 https://yuzoudiyigongzuotai.cn/login ，三个问题接连出现：
1. `goto(..., { waitUntil: 'networkidle' })` 直接 TimeoutError；
2. 换 domcontentloaded 后填表点击「登录」，页面毫无反应，密码框仍在；
3. 改判定逻辑为「密码框消失才算成功」后，明明已登录跳回首页，脚本却报登录失败。

## 排查过程与根因

1. **networkidle 永不满足**：该 SPA 常驻行为上报/签到轮询，network 请求间隔始终 <500ms。→ 改用 `domcontentloaded` + `waitForSelector('input[type="password"]')`。
2. **点错按钮**：`page.evaluate` 枚举全部 button 发现可见的登录相关按钮有「登录」「注册」，另有大量**隐藏**按钮（「登录后签到」等，藏在壳内未激活视图里）；`getByRole('button', { name: /登录/ }).first()` 按 DOM 顺序取第一个，点中了隐藏元素 → 无效点击。表单结构：`#auth-form` 内 email 输入框 + password（占位「至少 8 位」）+ 蜜罐 `input[name="hp"]` + 唯一提交按钮。→ 精确定位 `#auth-form button[type="submit"]`。
3. **密码框判定失效**：登录成功跳转首页后，壳 DOM 里仍常驻 3 个 password input（其他视图的隐藏表单），`locator(PWD_SEL).count()` 永远 >0。→ 改用**会话 cookie 出现**（`context.cookies()` 含 `__Secure-better-auth.session_token`）或 URL 离开 /login 作为成功判据。

## 解决方案

站点本地变体 `workspace/yuzou-workbench/login-capture-local.mjs`：
- `goto domcontentloaded` + `waitForSelector(password)`；
- 填 `input[type=email]` 第一个 + `input[type=password]` 第一个，点 `#auth-form button[type="submit"]`；
- 成功判据 = session cookie 存在且 URL 非 /login；产出与技能脚本同格式的 `auth.json`（storageState）。

## 预防 / 注意事项

- 对常驻轮询的 SPA，一律别用 `networkidle`，改「等关键选择器出现」。
- 点按钮前先用 evaluate 枚举可见性（`getBoundingClientRect` + computed style），**选可见的语义目标**（submit 按钮 / 表单 id），别 `getByRole(...).first()` 裸点。
- 「某元素消失」类登录成功判定要先验证壳 DOM 是否常驻该元素；有 better-auth 会话 cookie 时以 cookie 为准。
