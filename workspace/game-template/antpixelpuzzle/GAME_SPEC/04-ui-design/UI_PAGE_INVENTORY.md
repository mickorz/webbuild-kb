# 05 UI — 页面清单与规格

> 双屏 SPA + 4 类浮层。DOM 清单（源码直读）+ 交互规格。变体可替换性标注。

## 1. 页面清单

| 屏 | DOM 根 | 进入条件 |
|----|--------|---------|
| 菜单 | #menu | boot 默认 / openMenu |
| 游戏 | #game | openLevel/openDaily |
| 浮层 | #introBox（教学/道具卡）、#winBox、#loseBox、#dailyBox（每日结果）、#adBox（广告确认）、#coach（新手指引层） | 各触发器 |

## 2. 菜单屏（UI-MENU）

- 品牌：h1b（英文像素字）+ h1t（中文标题）+ sub（描述）；变体已验证替换（OCEAN PUZZLE/海洋拼画）。
- 每日卡：缩略图 canvas + 期数/关名/状态/开始按钮。
- 章节标题 + 关卡卡网格（卡片：缩略图 canvas + NO.XX + 星星/LOCKED + 关名 + 难度 tag + arc 标）。
- 头部：音乐开关、totalStars（0/180）。
- 角标入口：wxside（微信，变体隐藏）。
- 交互：卡片点击 → openLevel；音乐按钮 → toggle；滚动懒加载缩略图。

## 3. 游戏屏（UI-GAME）

- HUD：返回钮、关卡名（第 N 关 + tier 色）、剩余格数、提示钮（角标剩余）、加槽（+1）、随手拿、机枪、飞碟、音效/音乐钮、速度钮（1×/2×/3×/RUSH）。
- 画布：#board（主）、#arcCv（难度曲线 HUD，hidden 默认）。
- 托盘：4 列 .tcol，前排 .box.front 可点（后排 handMode 点亮 .pickable）。
- 浮层顺序：教学卡 > 广告确认 > 结算。

## 4. 结算屏（UI-RESULT）

- #winBox：PLATE CLEAN + 「{name} 吃光了」+ 星数（★★★）+ 统计行（n 块/用时/道具）+ 菜单/再来一次/下一道。
- #loseBox：失败原因文案 + 救援按钮（加槽/随手拿/时间回溯）+ 重试/菜单。
- 星数规则：3-usedBoost（clamp 1-3）。

## 5. 交互行为与状态

- 教学卡：paused=true 冻结；知道了 → 关卡继续。
- 速度按钮：1→2→3→1 循环（RUSH 时显示 ⏩）。
- 提示：tapHint 高亮 ideal 下一步（HINTS_PER_LEVEL=2）。
- 移动端：375×667 竖屏验证可玩（GTA-5 移动端检查）。

## 6. 变体可替换性

- 文案：zh-CN 表 + 静态 DOM（短语级替换已验证 66 处）。
- 配色：:root 变量（已替换）。
- 结构/交互：保留（基座继承）。
