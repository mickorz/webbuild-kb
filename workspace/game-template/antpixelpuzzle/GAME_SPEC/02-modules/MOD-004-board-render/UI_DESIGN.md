# MOD-004 UI 设计（游戏棋盘）

> 内容承自 MODULE_SPEC 渲染节；全局布局见 04-ui-design/UI_GLOBAL_STANDARDS.md。

- 画布分层：groundCache → picCache → 主画布合成
- HUD：剩余/关名/道具栏/速度（DOM）
- 托盘：4 列 .tcol × 前 3 排 .box
- 状态：菜单/游戏/结算 + 教学卡 paused
- 移动端：375×667 竖屏验证通过（GTA-5）
