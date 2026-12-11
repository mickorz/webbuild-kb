# ANIMATION_SPEC — 动画规格

| 动画 | 驱动 | 参数 |
|------|------|------|
| 蚂蚁行军 | 格数时钟 u | ANT_SPEED=9.5 格/s |
| 出蚁单列 | exitGap | 1.35 体长/ANT_SPEED |
| 入槽 | enter 0→1 | ENTER_T=0.38s ease-out |
| 让位滑动 | slide | SLIDE_T=0.45s |
| 离场 | exitFx | 0.45s 飞向洞口 |
| 粒子 | parts | 重力 220，life 0.3-0.6 |
| 腿部相位 | ph += 18 rad/s | =16 分音符步频 |
