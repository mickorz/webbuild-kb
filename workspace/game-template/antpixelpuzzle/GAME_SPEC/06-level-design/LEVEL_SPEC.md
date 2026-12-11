# 07 关卡与数值配置（Level & Balance Specification）

> 面向变体关卡生产的完整规格。数据源：FOODS 60 关（变体）+ 840 关（原作）实测。

## 1. 关卡定义字段（六要素 + 可选）

| 字段 | 必填 | 说明 |
|------|------|------|
| id | ✅ | slug（每日池引用） |
| name | ✅ | 显示名（中文） |
| diff.tier | ✅ | intro/normal/adv/hard/expert |
| diff.seed | ✅ | 生成种子（重试可换） |
| diff.layout | ✗ | 盒序布局（缺省 deal 自动+自验） |
| pal | ✅ | 字符→hex（字符集 ⊆ build 输出） |
| chunk | ✅ | [min,max] 盒蚂蚁数 |
| hidden | 推荐 | 隐藏比例 0~0.65 |
| build() | ✅ | 程序化像素画 |
| 机制标志 | ✗ | keys/ice/web/...（缺省无机制） |

## 2. 生成算法输入输出

- 输入：li、attempt、diff.seed → `r = rng(9173+(F.sl??li)*7919+attempt*104729+T.seed*7)`。
- 输出：LV（cell/hp/cols/keys/bigs/E）——确定性（同输入同输出，A 级）。
- attempt 0-30 递增（布局/可解性重试）；全败降级 normal 无钥匙。

## 3. 难度规则（TIERS）

| tier | chaos | links | target（sensible 胜率） | 说明 |
|------|-------|-------|------------------------|------|
| intro | 0 | 0 | -（ideal 留一槽验证） | 教学 |
| normal | 3 | 0 | - | 标准 |
| adv | 7 | 2 | 0.5 | 进阶 |
| hard | 12 | 3 | 0.3 | 困难 |
| expert | 16 | 4 | 0.15 | 超难 |

- chaos：盒序漂移强度；links：连体盒对数；target：sensible 玩家 16 局胜率目标。
- 难度曲线（ARCS）：open/mid/end/wave/all 五型——hot 区间集中 hidden/连体。

## 4. 数值参数

- 槽位 5（+1 道具 → 6，ticket +1）；盒蚂蚁数 chunk 范围。
- 蚂蚁速度 ANT_SPEED=9.5 格/s；TICK=1/120；RUSH=8。
- 关卡规模：16×12 至 24×18（变体实测 252-280 格）。
- 解序列长度：原作 9-118 步；变体 9-18 步（60 关实测）。

## 5. 关卡间变化规律（章节曲线）

- 每章 20 关：新机制引入关（intro 标记）+ 难度波浪（ARCS）+ 章末复习关。
- 变体 20 关实测难度分布：intro 1 + normal 14 + adv 4 + hard 1（可复制到 60/120）。

## 6. 解序列与验证

- SOLVED[li] = 逐次取盒的列号序列（字符串 0-3）。
- 生成：smartPlay R=6 搜索 → 真实引擎回放校验 → 通过才入册（GTA-5 管线）。
- 校验：fp 稳定化 + turbo 全量（20/20、60/60 两批实测）。
