# 03 可变模块识别（antpixelpuzzle）

> 分级：R1 直接复用 / R2 配置化 / R3 资源替换 / R4 增加扩展接口 / R5 需要局部重构（定义见 skill 的 variation-model.md）。
> 五条变化轴：主题 / 美术 / 关卡 / 数值 / 规则。MVP 变体只动前三轴。

## 1. 总表

| 模块 | 变化轴 | 级别 | 源码证据 | 修改范围 | 风险 | 成本 |
|------|-------|------|---------|---------|------|------|
| UI 主题色 | 主题 | **R2** | CSS `:root` 13 个变量（index.html 53-70：--soil/--panel/--amber/--text/--px/--zh...），全部经 var() 消费 | 改 1 处 CSS 变量块 | 极低（纯样式层） | 分钟级 |
| 每关调色板 | 主题+美术 | **R2** | `FOODS[].pal`（71-：字符→hex，如 egg 的 b/w/y/o/k）；构建侧 `keys=Object.keys(F.pal)` 直接映射色号（tryBuild 9506） | 换每关 pal 的 hex 值（**键名字符集需与 build() 画的字符一致**） | 低 | 每关一行 |
| 关卡内容（布局/难度/机制标志） | 关卡+数值 | **R2** | `FOODS[].diff.layout{cols,links,locks,hidden}` / `chunk` / `hidden` / `keys` / `ice` / `tier` 等纯数据字段；tryBuild 消费 | 直接改数据；或整体替换 FOODS 数组 | 低-中（需可解性验证） | 每关一段数据 |
| 关卡像素画 | 美术 | **R4** | 每关 `build()` 是一段代码（mkGrid/paint/outline 调用串），非数据 | 保留程序化范式，**为新主题写新 build() 函数集**；或新增「图片导入」接口（见下） | 中：pal 字符键与 build 输出耦合；画错字符即色错 | 每关 10-30 行代码（有 AI 辅助则近似数据） |
| 章节结构 | 关卡 | **R2** | `CHAPTERS`（12852）纯表：key/from/to | 改表；i18n key 同步 | 低 | 一行/章 |
| 章节名/文案 | 主题 | **R2** | TEXT 节 i18n 表（chapter.N 等，A：L10N_ALL 运行时未注入说明走默认表，源码内置） | 改文案表 | 低 | 文案量级 |
| 菜单缩略图 | 美术 | R1（免改） | 菜单卡缩略图运行时由 `lazyArt→paintArt→drawArt(F)` 从 FOODS 程序化绘制（12864-12879），**不依赖 img/levels/*.png** | 换 FOODS 自动跟随 | 无 | 0 |
| SEO 落地页缩略图 | 美术 | R3 | index.html 头部静态 `<img src="/img/levels/N.png">`（每章 1 张 ×42） | 重新生成 42 张图（可截图自 drawArt） | 无（纯 SEO） | 脚本批量 |
| 蚂蚁/钥匙/锁精灵 | 美术 | **R4** | ANT SPRITE 节 drawAnt 程序化绘制（10132）；KEY_PX/LOCK_PX 像素表（8486-8491，数组式） | KEY_PX/LOCK_PX 是表可当 R2 改；drawAnt 是代码需重写或加皮肤接口 | 中 | 小时级 |
| BGM | 主题 | **R4** | Music 模块 Web Audio 合成（9791-），参数化（mode/ch/tension） | 保留合成器换音阶/波形参数；或整块替换 | 中（构建拷贝约束） | 小时级 |
| 音效 | 主题 | R2 | Sound.blip 频率/波形参数散布在调用点 | 参数级调整 | 低 | 低 |
| 关卡数量与节奏 | 关卡 | **R2** | FOODS 数组长度即关数；总星数 UI 用 `FOODS.length*3` 计算（12879）；deep link 校验 `n<=FOODS.length`（13277） | 增删条目全链路自适应 | 低（SOLVED 需同步补） | 数据级 |
| 每日一关池 | 关卡 | **R2** | DAILY_EASY/DAILY_HARD 是 id 列表（10290-10291），id 换成新 FOODS 的 slug 即换日程 | 改两张池表 | 低（改池会重排 DAILY_FROM 后的所有日程，注释有警告） | 表级 |
| 难度数值 | 数值 | R2 | tier 档位/seed/ARCS 曲线/每关 chunk 盒容 | 改数据；**必须跑求解器回归**（见 04） | 中 | 数据级 |
| 核心规则（拿取/寻路/啃咬/胜负） | 规则 | **R5** | takeBox(10689)/findTarget(10876)/bite(11081)/step(10925)/胜负判定(10974) | 第一轮禁改；要改必须带全套回归 | 高（牵一发动全身，630+ 行耦合机制钩子） | 天级 |
| 机制钩子串 | 规则 | R5 | takeBox/step 末尾 12+ 个 xxxSync 调用（机制内嵌） | 新机制需动这两处；删机制可拔 Sync | 高 | 天级 |
| 统计/广告/微信/门户 | - | **R1（剥离即得）** | STAT 域名门禁（10393）；window.WEBADS/PORTAL/GAME_AD_HOOKS（13046-13100）；WECHAT 节 | 变体域下自动静默；彻底剥离可整块删 | 无（已实测本地无广告可玩） | 删除即得 |
| 求解器/验证器 | - | **R1（必保资产）** | fastSim/smartPlay/fogPlay(9165-9304) + SOLVED + levelPrint | 原样保留，用于变体验证 | 无 | 0 |
| 存档系统 | - | R1（键名注意） | KEY='crumb-colony-v2'（9760） | 变体必须换键名避免与原作互染 | 低（漏改=共用进度） | 一行 |

## 2. 关键耦合点剖析（R4/R5 的根因）

1. **pal 字符键 ↔ build() 画字符**：build() 用 'b','w','y' 等字符画格子，tryBuild 用 `Object.keys(F.pal)` 把字符映射成色号。换主题若沿用字符集只动 hex（真 R2）；换画法则两处联动（升 R4）。
2. **机制标志 ↔ 生成器 ↔ 实时逻辑 ↔ 绘制**：一个机制（如 frost）横跨 4 处插入块（生成/实时/绘制/指纹）。删改机制要 4 处同步；新增关卡数据不动机制时零风险。
3. **FOODS.bogoOff/refundOff/zipOff 等工具开关**：作者自己留了「关掉某机制」的逃生口（A 级旁证：注释 "set by the tools"）——变体可以直接借用这些开关做减法型变体（如全关解锁纯净版）。

## 3. 推荐变体组合（MVP）

**主题 + 调色板 + 关卡内容**（R2 主导 + build() 的新画集）：

- 换 CSS :root 变量 + 全部 FOODS[].pal hex + 新 build() 像素画集 + 换 CHAPTERS/i18n 文案 + 换存档键 + 42 张 SEO 缩略图再生成
- 全部机制、规则、求解器、BGM 合成器原样保留（BGM 改 mode 参数即可换氛围）
- 关卡数可先出 40-120 关（每章 20 关结构不变），SOLVED 由求解器生成（见 04）
- 预估：核心工作量 = 新像素画集（AI 辅助下每关约一个 build() 函数，10-30 行）+ 验证回归；无框架改造

**不建议第一轮触碰**：规则轴（R5）、机制钩子串、fastSim 算法本身。
