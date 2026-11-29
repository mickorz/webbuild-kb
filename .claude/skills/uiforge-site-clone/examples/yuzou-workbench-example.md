# yuzou-workbench-example — 多 URL 合并抓取 + iframe 路由站实战

**日期**：2026-11-29 · 站点：https://yuzoudiyigongzuotai.cn/ （宇宙第一工作台）
**形态**：原生 JS SPA（无构建），单一 shell + ~80 个 /static/*.js 路由级模块；better-auth cookie 会话；FastAPI 风格 JSON API；部分视图是 iframe（`*-frame?embed=1` 独立路由）
**结果**：50 URL 合并采集 **311 条响应**（87 条 API 载荷），审计 82 端点 0 回放未命中，登录普通用户视角渲染/数据/交互全部验证通过

## 参数与命令（在 workspace/yuzou-workbench/ 下）

```bash
# 1. 登录捕获（better-auth SPA，skill 脚本三连坑后改用站点本地变体；v1.4 脚本已内置修复）
node ../../.claude/skills/uiforge-site-clone/scripts/login-capture-local.mjs \
  --url https://yuzoudiyigongzuotai.cn/   # → auth.json（session cookie）

# 2. 多 URL 合并抓取：urls.txt 每行一个（33 主路由 + 12 个 *-frame?embed=1 + 5 落地页 + login）
cp ../bishuxiezuo/capture-all.mjs .       # 模板
nohup env NODE_PATH="/abs/workspace/common" node capture-all.mjs \
  --out ./archive-yuzou --state ./auth.json \
  $(sed 's/^/ --url /' urls.txt | tr -d '\n') > capture.log 2>&1 &
tail -f capture.log                        # 每 URL 约 1 分钟，看 [n/N] 进度

# 3. 回放
cd archive-yuzou && node serve.mjs         # http://localhost:8787
```

## 站点特性与对策

| 特性 | 对策 |
|------|------|
| iframe 承载视图（ops-tools-frame?embed=1 等） | iframe 目标 URL 是独立路由，必须**逐个列入 urls.txt**；/bookshelf-frame、/video-remix-frame 真站本身 404（该视图不用这个 URL），404 属正常 |
| 常驻轮询 SPA | login/goto 全部别用 networkidle；验证 iframe 内容前等几秒（懒加载） |
| better-auth cookie 会话 | 回放靠 API 响应重放保持登录态，**无需** localStorage 种子注入（第 6 步不适用） |
| shell 上的 data-* 特性开关 | 采集瞬间的瞬时值会烤进快照（data-video-board-enabled="0" 隐藏视频看板导航）：grep files/ 入口 html 逐一比对真站修正 |
| 审计异常状态 | /api/skill-library 采集瞬间 401（会话竞态）：登录态浏览器 fetch 取真实 body → 覆写 files/ + index.json status → **重启 serve.mjs** |

## 验证记录（全部通过）

- 首页：登录态完整（积分 5、导航、快点我）
- /ops-tools：iframe 一键起号工作台（3 Tab + 起号助手 + 24 按钮）——首次查太早误判空，网络里 frame 请求实际 200
- /hotspots 12 平台热榜；/market 1023 条 + 分类计数；/tie-tu 表单/卡片预览/风格标签
- /skills：6 技能 + 点「视觉生成」分组 → 精确过滤 3 个（交互 ✅）
- 403 与真站一致（非管理员视角）；真站 404 的 URL 回放同 404（语义保真）

## 局限

消耗积分的真实生成功能（视频/爆文改写）只回放到提交前表单态；admin 视角路由（/agent、/owner-dashboard、/bill、/api/admin/*）403 未采集；登出态未采集。

完整报告：dev-docs/progress-result/Yuzou-执行报告.md；静态快照复刻形态见 dev-examples/clone-yuzou-workbench/README.md
