# ego 模式交互补采：多步点击要逐步收割响应体

## 问题现象
用 UIForge `--ego` 抓取 `?view=asset_hub`，加交互步骤（点缩略图开弹窗、点操作按钮）后，归档里只有最后一两步的请求（如 `tasks/35357`），前面的 `tasks/35358`、`locate-by-task` 全缺失，也没有报错。

## 排查过程
- 步骤都执行了（没有「未找到元素」日志），最终页面状态也对；
- `captureOne` 在 `settle()` 后才统一 `Network.getResponseBody` 取响应体，早先步骤的请求早已被后续 `goto` 挤掉 → Chrome 返回 "No resource with given identifier"，被 `catch {}` 静默跳过；
- 只在步骤循环里 `drain()` 事件也不够：响应体缓冲区不随事件队列保留。

## 根因
Chrome 的 Network 响应体缓冲区有限，多步交互（多次导航）后旧响应体被释放，只能在步骤进行中边点边取。

## 解决方案
1. `thirdparties/UIForge/tools/ego-capture.mjs`：`captureOne` 里新增 `harvest()`（`drain()` + 对已完成未收割条目立即 `Network.getResponseBody`，记 `r.harvested` 防重复），步骤循环每步后调用，收尾再调一次；
2. 新增 `--steps <steps.json>` 参数（`uiforge-archive.mjs` 透传 `P.steps`）：
   - `{ "wait": ms }` 等待
   - `{ "goto": "url", "after": ms }` 跳转
   - `{ "selector": "img[src*=thumb_]" , "after": ms }` CSS 选择器点击（取元素中心做 `page.mouse.click`）
   - `{ "click": "抠图", "scope": "dialog", "after": ms }` 按按钮文本前缀点击，`scope: dialog` 限定 `[role=dialog]` 内
   - `{ "key": "Escape" }` 按键
   固定点：文本点击和 CSS 选择器分开写（一开始靠首字符猜选择器，`img[src...]` 被当成文本，全部点空）。

实战（art-test 资产中心）：`workspace/art-test/ops-steps.json` 抓全了弹窗与 9 个操作按钮（下载/跳转至对话/重新生图/抠图/局部修改/智能修改/超分放大/高清修复/去除背景/遮罩抠图）的请求，归档从 72 → 122 条。

## 注意事项
- 每步 `after` 给够（2.5~4s），否则链接/接口还没返回就被下一步 `goto` 打断；
- 补采归档写到临时目录再 `fast-merge.mjs --prefer-new`，不要直接写主归档（单 URL 模式会重建 index.json）；
- 合并后重注入登录态种子时，**要从真站重新导出最新 localStorage**（`ego-login.mjs --finish` 或页面读取），否则缺 `artflow_composer_draft_v1` / `artflow_home_composer_prefs` 会让「重新生图」跳首页时白屏（React 报 `Cannot read properties of undefined (reading 'includes')`）；
- 不要触发真正提交任务的按钮（抠图“完成”、ai_tools“开始处理”等），会真实产生计费任务；本次只覆盖“打开到对应工具面板”。
