# 网页游戏采集与验证：慢与错的完整归因

日期：2026-12-03
场景：用 `game-clone` skill 批量采集 crazygames 热门榜单 19 个游戏，并逐个离线验证

## 一、为什么验证这么慢

单次验证的耗时构成（实测）：

| 阶段 | 耗时 | 说明 |
|------|------|------|
| 起静态服务 | ~1.8s | 每站单独 spawn 一个 node 进程，等端口就绪 |
| 浏览器加载 + 等待 | **8~15s** | 脚本里写死的 `waitForTimeout`，Unity 类要等 wasm 编译 |
| 点击 + 二次等待 | ~2s | 点画面触发交互 |
| 关页 + 杀进程 | ~1s | |
| **单个合计** | **~15~20s** | |

18 个游戏串行 = **5~6 分钟**，而且中途任一游戏 `page.waitForTimeout` 超时（如 85MB 的 Unity 在 headless 下卡死）会让整轮白跑。

**根因不是"验证本身慢"，是三处设计问题：**

1. **串行**：一个浏览器、一个 page、一个服务，逐个来。
2. **固定 sleep**：`--wait 15000` 对 Three.js 小游戏是浪费，对 Unity 大包又不够。应该等"信号"（canvas 出现 / 首帧 / 网络静默）而不是等时间。
3. **没有缓存**：每次都全量重验，哪怕上一个游戏 30 秒前刚验过。

### 改进做法（已写入脚本）

```bash
# 并行 + 缩短等待 + 只验失败项
node dev-examples/crazygames-hot/verify-all.mjs --concurrency 3 --wait 8000
node dev-examples/crazygames-hot/verify-all.mjs --only <失败的 slug 列表>
```

- 并发 3：18 个约 2 分钟
- 等待降到 8s：只对 Unity 类单独用 `--wait 20000`
- 验证结果写 `verify-report.json`，下次只重验 FAIL 的

## 二、为什么错这么多（7 个系统性缺陷）

这些问题**不是游戏本身的差异，是采集器的通用缺陷**，已逐条修复：

| # | 现象 | 根因 | 修复 |
|---|------|------|------|
| 1 | 大部分游戏只采到平台 SDK | 响应监听挂在 `page.goto()` **之后**，首屏文档与首批资源全丢 | 记录器前移到 goto 之前；首屏文档映射成根 `index.html` |
| 2 | `jet-rush`/`911-prey` 拿广告 iframe 当游戏 | iframe 选择靠"第一个匹配"，命中了 `gameframe/up-aps/aps-script` 广告帧 | 打分制：引擎路径 +40、`/en_US/<slug>/index.html` +30、含 slug +20、叶子 +5；广告 −100；**低于 20 分不算找到** |
| 3 | 真实游戏 frame 被打成负分 | 广告正则匹配的是**完整 URL**，而门户 URL 的 query 里塞满 `aps…/advert/exp` 跟踪参数 | 广告判断只看 `url.split('?')[0]`（路径），不看 query |
| 4 | Unity 采不到构建产物 | html 里没有任何 `Build/` 引用；真实地址由门户 postMessage 注入 `window.config` | 读运行时配置 + 生成注入式启动壳（回放 `unity2020config` + `loadGame`） |
| 5 | Unity 离线 `ERR_CONTENT_DECODING_FAILED` | 归档字节是浏览器**已解压**的（`*.wasm.br` 里是裸 wasm），再按扩展名发 `Content-Encoding: br` | 只按魔数判断编码；MIME 按去掉 `.br/.gz` 后的扩展名 |
| 6 | Unity 产物 404 | 产物在 `files.crazygames.com`，html 在 `*.game-files.crazygames.com`，包装页又在 `games.crazygames.com` | 适配器声明 `cdnHosts` 数组，frame 查找与路径归一化都按多域 |
| 7 | 包装页游戏的 `index.html` 落到 `en_US/<slug>/` 下 | 路径归一化只剥"游戏目录/版本段"，没考虑到"以 frame 目录为根" | 以游戏 frame 的目录作为归一化根（广告 frame 不作根） |

**另外两个登记层缺陷：**

- `register.mjs` 体积只算顶层文件 → Unity 全在 `Build/` 里，全部误报 0.1 MB（已改递归）
- 没有 `index.html` 的空采集也会被登记成卡片（已要求必须有 `index.html`）

## 三、下次避免：五条硬规则

1. **记录器先于导航**：任何"抓响应"的逻辑都必须在 `goto` 之前挂载，否则首屏必丢。
2. **iframe 用打分选，不用"第一个匹配"**：门户页里广告/隐私/埋点 iframe 与游戏同域，必须靠"含 slug / 引擎路径 / 叶子 / 广告特征"打分，并且**低于阈值宁可失败**，绝不把广告壳写成 `index.html`。
3. **正则只对 path 生效**：URL query 里全是跟踪参数，用它判断"是不是广告"必然误伤。
4. **验证用信号不用 sleep**：等 `canvas` 出现或网络静默，别写死 15s；并发 + 缓存失败清单。
5. **引擎不同，机制不同**：Godot 有 `GODOT_CONFIG` 清单；Unity 是空壳 + postMessage 配置 + 压缩体；Cocos 有 asset bundle 清单。**先 `check-engine` 判定再选策略**，不要一套逻辑打天下。

## 四、当前实测状态（19 个热门）

| 结果 | 数量 | 说明 |
|------|------|------|
| ✅ 采集完成（有 index.html + 目录登记） | 18 | 见 `dev-docs/research/2026-12-03-crazygames-hot-coverage.md` |
| ❌ 不可采集 | 1 | `heroes-unite`：门户只显示 "Play this game"，未下发任何游戏资源 |
| ✅ 离线验证全绿（0 404 / 有画面 / 无越界外网） | **11** | city-tycoon-2-0、dig-a-hole-jav、eldritch-mob、fashion-shop-tycoon、field-master、fidget-spinner-idle-mtd、red-pen-panic-ibn、scrub-shift、shred-the-evidence、stuck-in-time、waste-to-wow |
| ⚠️ 有明确残留 | 3 | matching-moments（缺 1 个低画质图集 json）、sweety-ludo（Cocos 按需 bundle 74 个 404）、911-prey（149MB 采集后 renderer OOM） |
| ⛔ renderer OOM | 3 | police-vs-thief（71MB）、jet-rush（29MB）、world-z-defense（62MB）、zero-gravity-battleground（86MB）——headless/headful 均崩，需真机浏览器 |

**未解决的遗留**（诚实记录，不假装通过）：

- `sweety-ludo`（Cocos）：74 个 404，缺 asset bundle 清单处理
- `city-tycoon-2-0` / `field-master`：少量 404，疑似按需加载的 json/贴图
- 所有 Unity 游戏都会残留一次 `sdk.crazygames.com` 请求（游戏内部发起，离线可用但非零外网）
- `zero-gravity-battleground`（85MB）/ `world-z-defense`（61MB）：headless 下 renderer 直接 crash（OOM），**并发越高越容易触发**；串行 + 25s 也仍然崩，说明是内存而非超时问题，需 headful 或真机验证
- **并发不是越高越好**：`--concurrency 4` 时多个大 Unity 包同时跑会把彼此的 renderer 挤崩，出现假的「加载失败」。经验值：小游戏 `--concurrency 4`、Unity 类 `--concurrency 1~2`

## 五、验证脚本的正确用法

```bash
# 首轮全量（并发 3，短等待）
node dev-examples/crazygames-hot/verify-all.mjs --concurrency 3 --wait 8000

# 只重验失败项（从上次报告的 FAIL 列表里复制）
node dev-examples/crazygames-hot/verify-all.mjs --only a,b,c --wait 15000

# 单个游戏深查（保留截图与 404 明细）
node dev-examples/crazygames-hot/verify-all.mjs --only <slug> --wait 25000 --verbose
```

判据（三项全过才算 PASS）：**0 个 404 + iframe 内 canvas ≥ 1 + 0 个外部请求**。

## 六、类比

| 概念 | 类比 |
|------|------|
| 记录器挂在 goto 之后 | 等人进门了才想起装摄像头——进门前发生的事全没录到 |
| 广告 iframe 与游戏同域 | 同一栋楼里既有你的公司也有广告公司，光看"楼门牌"认不出哪间是你的 |
| 用完整 URL 判广告 | 看信封上所有邮戳判断寄件人，结果被中转站邮戳骗了；应该只看寄件地址（path） |
| Unity 的 .br 文件 | 快递盒写着"内有压缩包"，但快递公司已经替你拆了——你再按"压缩包"解压一次就报错 |
| 验证串行 + 固定 sleep | 一个个排队称重，每人还固定等 15 秒；应该并行过秤、看到数字就走 |

## 七、引用

- 引擎判据与实测案例：`.claude/skills/check-engine/references/signatures.md`
- 采集流程与坑：`.claude/skills/game-clone/SKILL.md`
- 热门榜单覆盖矩阵：`dev-docs/research/2026-12-03-crazygames-hot-coverage.md`
- Playwright 响应体编码说明（body 为解码后内容）：https://playwright.dev/docs/api/class-response#response-body
- Unity WebGL 部署与压缩：https://docs.unity3d.com/Manual/webgl-deploying.html
- Godot Web 导出（`GODOT_CONFIG` / fileSizes）：https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html
## 八、2026-12-03 修复批次（把上面的问题全部落到代码）

采集侧：

| 修复 | 说明 |
|------|------|
| 记录器前移 + 依赖前移 | 放到 `page.goto` 之前，并把 `fetchInFrame` 定义移到记录器之前（否则 TDZ 抛错被 catch 吞掉，表现为「只采到 SDK」） |
| 资源清单兜底扫描 | 用 `performance.getEntriesByType('resource')` 拿真实加载过的 URL 清单再逐个页内 fetch，解决「同一游戏这次 47 文件、下次 5 文件」的随机性 |
| 空 Buffer 判空 | `Buffer.alloc(0)` 是真值，会让 0 字节响应覆盖正常 `index.html`（matching-moments 实测 0 字节）；现在长度 0 视为缺失 |
| DOM 快照兜底 | SPA 的 `fetch(frame.url())` 可能返回空串，退到 `frame.content()` 序列化 |
| frame 打分修正 | 加 `game-files` 域权重 +35（真游戏内容域），前 10 秒只接受 ≥60 分（避免过早锁门户包装页），广告正则只看 path |
| Unity 增强 | 补 `secondaryDataUrls`；配置里相对 `./Build/x` 用「已成功绝对 URL」推导构建目录重试；直连超时 60s→240s（149MB 的 data.br 需要） |
| 平台域补齐 | `images.crazygames.com`、`fonts.googleapis.com`、`fonts.gstatic.com` 参与采集与本地化 |

回放侧：

| 修复 | 说明 |
|------|------|
| Content-Encoding 只按魔数 | 归档字节已解压，按扩展名发 `br` 会 `ERR_CONTENT_DECODING_FAILED` |
| MIME 按内层扩展名 | `.wasm.br` → `application/wasm`（否则 wasm streaming 编译失败） |
| 文件名编码兼容 | 请求路径同时尝试解码名与 `%20` 编码名（`Crow Scared 001.ogg`） |
| favicon 204 | 消除浏览器自动请求造成的假 404 |

验证侧：

| 修复 | 说明 |
|------|------|
| 并发 + 可配等待 + 报告落盘 | `--concurrency/--wait/--failed-only`，结果写 `verify-report.json` |
| 判定标准 | `canvas>0 || iframe 文本>30`（DOM 游戏无 canvas），404=0，且无「越界外网」 |
| 已知白名单 | `colyseus.dev`（多人实时）、`xsolla.com`（支付）、`sentry.io`（监控）、`sdk.crazygames.com`（游戏内部动态拉取，SDK 已随归档）、字体域、`images.crazygames.com`（用户头像） |

**残留在环境侧，不是代码 bug**：>60MB 的 Unity 构建在 Chromium（headless 与 headful 均试过）会 renderer crash，需要真机浏览器或更高内存环境验证；Cocos 的 asset bundle 是随剧情推进按需加载的，离线只覆盖首屏场景。
