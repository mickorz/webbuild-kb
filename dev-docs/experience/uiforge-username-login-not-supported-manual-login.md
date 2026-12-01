# 用户名登录站不存在 / 站点只收短信验证码时，改走人工登录

**日期**：2026-11-30　**站点**：picwish.cn（佐糖）　**关联**：`.claude/skills/uiforge-site-clone`

## 问题现象

用户给出「用户名 user836512 / 密码 ***」，要求复刻 `http://picwish.cn/`。

1. `login-capture.mjs` 报 `30s 内未出现密码输入框`——登录页默认是**短信验证码模式**（手机号 + 验证码），要手动点「密码登录」才有 `account` + `password`。
2. 点过去填 `user836512` 提交，页面提示 `请输入正确的手机号/邮箱`，**一个网络请求都没发出**（纯前端格式校验）。
3. 换成用户给的手机号再提交，才终于发出 `POST https://aw.aoscdn.com/base/passport/v2/login/telephone`，返回 `{"status":11000,"message":"User not exist"}`。

## 排查过程

看登录页 bundle 确认后端只有两种登录方式（`LoginInitiator.*.js`）：

```js
const n = r ? "register" : `login/${"account" in e && Et(e.account) ? "email" : "telephone"}`
```

即 `login/email` 或 `login/telephone`，没有 username/account 路径（直接 curl `login/username`、`login/account` 均返回 `404 passport.aoscdn.com not found`）。

再查账号是否存在（比反复试密码有效得多）：

```bash
curl "https://aw.aoscdn.com/base/passport/v2/validates?product_id=482&language=zh&telephone=1xxxxxxxxxx"
# {"status":200,"message":"success","data":{"state":0}}   state:0 = 未注册
```

用户名本身也直接打接口验证：`POST login/email?product_id=482&language=zh` body `{"email":"user836512",...}` → `User not exist`。

结论：**不是格式问题，是账号在这个站不存在**；佐糖全站（.cn/.com，product_id 都是 482）都不支持用户名登录。

## 根因

- 佐糖只有手机号 / 邮箱两种账号标识，前端会用正则先拦：手机号走 `login/telephone`，其余必须是邮箱才能走 `login/email`，用户名连请求都到不了后端。
- 用户的 `user836512` 是**昵称**（注册后 `passport_user_info.nickname` 就是它），不是登录名。

## 解决方案（已固化进 skill v1.6.0）

1. 探接口确认账号不存在后，**不要再跟用户来回换凭据**，直接转人工登录。
2. `scripts/manual-login.mjs`：有头 persistent context 打开登录页，用户自己填手机号 + 短信验证码完成注册/登录；用户说「登录成功了」后 `echo ok > save-state.txt` 触发保存 `auth.json`（同时导出 `ls-dump.json`）。
3. 登录成功后 `ls-dump.json` 里 `passport_user_info` 直接给出 `api_token` / `user_id` / `nickname`，可据此确认登录态并判断种子注入是 localStorage 型还是 cookie 型（佐糖是 localStorage `passport_user_info` + cookie `TDC_itoken` 双份）。

## 预防/注意事项

- 遇到「用户名登录」先别信，curl 一下后端端点清单 + `validates` 查询，比在 UI 上试错快十倍。
- 短信验证码登录/注册**必然需要用户在场**：不要试图伪造验证码，也不要长时间挂着等——直接开有头窗口让用户填。
- `manual-login.mjs` 的 profile（`./chrome-profile`）已 gitignore，重跑可复用登录态，不必每次重新收码。
