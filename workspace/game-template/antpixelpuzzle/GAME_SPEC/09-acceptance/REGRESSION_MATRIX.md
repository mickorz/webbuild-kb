# REGRESSION_MATRIX — 回归矩阵

| 层 | 覆盖 | 工具 | 通过判据 |
|----|------|------|---------|
| L1 静态 | 全量 | 硬断言 | SOLVED==FOODS 双口径 |
| L2 fastSim | 全量 | 预筛 | （偏乐观/保守分歧列 INFO） |
| L3 turbo | 全量 | **发布门槛** | 60/60（每关独立 context + fp 稳定化） |
| L4 visible | 抽样 ≥2 | 真实点击 | winShown+!loseShown+left==0+★★★ |

实测（GTA-5）：L1 60/60、L3 60/60（101s）、L4 双三星、fastSim 44/60（16 分歧 realOnly）。
