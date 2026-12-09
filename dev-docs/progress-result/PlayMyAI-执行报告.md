# PlayMyAI-执行报告（playmyai.com 复刻）

- 执行日期：2026-12-08
- 目标站点：https://playmyai.com/ （PlayMyAI · AI 网页游戏平台，Next.js App Router，简繁双语）
- 登录方式：人工登录（ego 浏览器内，用户 mickorz）
- 归档位置：`workspace/playmyai/archive-playmyai/`（18MB，gitignored）
- 回放地址：`https://playmyai.localhost/`（portless 已登记）

## 交付清单

| 项 | 数值 |
|---|---|
| index.json 条目 | **718 条**（HTML 104 + RSC 510 + API + 静态资源） |
| 页面覆盖 | **104/104**（sitemap 全集：中文 52 + 繁體 52） |
| 归档大小 | 18MB |
| 登录态 | 用户 mickorz（开发者后台可见） |

## 站点结构（sitemap 104 条）

```
/                首页（推荐 feed）
/discover        发现（+ ?c= 分类筛选 20 个）
/rank            排行榜
/creators        创作者
/about /faq /contact /privacy /terms /copyright
/g/<id>          游戏详情（38 个）
/u/<hash>        创作者主页（28 个）
/zh-tw/...       繁體版全套
/dev /me /publish  登录后功能
```

## 关键：地区封锁（451）

- `curl` 直连 → **HTTP 451**「本站目前不对你所在的地区开放」（`x-middleware-rewrite: /blocked`）
- **ego 浏览器走用户系统代理（127.0.0.1:7897）可正常访问** → 抓取全程必须用 `--ego`
- `/api/*` 与静态文件不受封锁（返回 200）

## 验证结果（ego 实测，回放）

| 页面 | title | 卡片数 | Next 错误页 |
|---|---|---|---|
| `/` | PlayMyAI \| 在线玩 AI 游戏… | 31 | 无 |
| `/discover` | 发现游戏 \| PlayMyAI | 43 | 无 |
| `/rank` | AI 小游戏排行榜 \| PlayMyAI | 22 | 无 |
| `/g/pwtpysxm` | 《重生之我在早市卖肠粉》免费在线玩… | 11 | 无 |
| `/u/b1b436c128` | zkkz 的 AI 游戏作品 \| PlayMyAI | 1 | 无 |
| `/zh-tw` | PlayMyAI \| 線上玩 AI 遊戲… | 0 | 无 |

## 本轮修掉的 5 个真实缺陷（都已修进 UIForge fork `dcf103f` 与 skill 脚本）

| # | 缺陷 | 症状 | 修复 |
|---|---|---|---|
| 1 | **304 缓存** | 重访页面时图片/资源返回 304（无 body）→ 归档空条目 → 回放破图 | `ego-capture` 加 `Network.setCacheDisabled(true)` |
| 2 | **ego space 不释放** | 长串行任务后期 space 累积，部分页面 `getResponseBody` 拿不到主文档 | `run()`/`runBatch()` 结束调 `task.finish({keep:false})` |
| 3 | **SPA 拦截连续导航** | 同一 Page 连续 goto 被 Next.js 客户端路由接走，只发 RSC 不发 HTML | 批量模式先 `goto('about:blank')`（freshDocument） |
| 4 | **`norm()` 删 `_rsc`** | RSC 条目与 HTML 条目 **key 冲突互相覆盖** → 客户端把 HTML 当 RSC 解析 → 整页 `#__next_error__` | 写归档与 serve 模板的 `norm` 都保留 `_rsc` |
| 5 | **fast-merge 覆盖** | 未把 `--out` 当输入 + 非 HTML 能覆盖 HTML | 自动载入已存在的 out/index.json；**HTML 条目优先**，其他条目不得覆盖同 key 的 HTML |

## 最终有效的抓取姿势（这类 Next.js 站）

```bash
# 1) 固定一个 ego space 复用（避免 space 累积）
ego-browser nodejs <<'EOF'
const t = await taskSpace("site capture pool"); await t.page("p1").goto("https://site/")
console.log("POOL_SPACE=" + t.spaceId)
EOF

# 2) 逐 URL 抓，每页独立目录 + 间隔 2s（不要用 --urls 批量：该站批量会卡死）
while read u; do
  node uiforge-archive.mjs "$u" --out-dir "./seq-$(printf %03d $i)" --ego --ego-space <POOL_SPACE>
  sleep 2
done < urls.txt

# 3) fast-merge 合并（HTML 优先 + 增量，安全）
node fast-merge.mjs --out ./archive-site ./seq-*
```

## 局限

- **RSC 数据依赖 hash 稳定**：Next.js 客户端路由会带 `?_rsc=<hash>`，归档按精确 URL 命中；同一页面 hash 通常稳定，但刷新站点版本后会变
- **开发者后台/个人中心**（`/dev`、`/me`、`/publish`）未单独抓（sitemap 未含），点击可能 599
- **游戏本体**在 iframe/外链（未展开验证），详情页信息完整
- 登录态为抓取时快照，回放中用户信息（mickorz）为静态展示

## 经验（写进 skill）

- 抓取前**先判断是否地区封锁**：`curl` 451 但 ego 能过 → 说明走代理；`/api/*` 常放行
- **Next.js App Router 站必查**：归档里 `_rsc` 条目是否与 HTML 条目共存（`norm` 不能删 `_rsc`）
- **串行长任务**要固定 space + 间隔，不要每页新建（space 累积会让主文档丢失）
- **合并脚本必须 HTML 优先**，否则 RSC/资源会覆盖页面本体
- 合并后**立刻验证**：`curl` 拿到的 HTML 正常 ≠ 浏览器渲染正常（JS 执行后可能变 `#__next_error__`）
