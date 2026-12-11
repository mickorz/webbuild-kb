# MOD-004 游戏棋盘与渲染

> 状态：Base（基座全量继承）· 来源：REQ-BASE-034 · 源码：layout 10475、buildGround 10521 附近、buildPic 10521、drawCell 10529、render 12500、renderParade 12927

## 1. 功能目标与职责

把游戏状态渲染成三层 canvas 合成画面：groundCache（地面+画框+蚁穴，静态缓存）→ picCache（画作离屏，按格重绘）→ 主画布合成（keys/bigs/web/gates/mold/snow/tide/mirror/cracker 等机制层 + 槽位/托盘飞入/蚂蚁/粒子）。

## 2. 渲染管线

1. `layout()`（loadLevel 与 ResizeObserver 触发）：计算 geo（格宽 cs、偏移 ox/oy、画框 fw/fh、洞口、槽位区），set board 尺寸（dpr 缩放），buildGround + buildPic。
2. `buildGround()`：地面（硬编码 11 色 hex 噪声格子）+ 画框（圆角板）+ 蚁穴椭圆。
3. `buildPic()`：整幅像素画绘入 picCache 离屏 canvas；每次 bite/eatCell 只重绘受影响格 drawCell(q,i)。
4. `render(now)`：drawImage(groundCache) → drawImage(picCache) → 机制层（keys/bigs/web/gates/mold/mirror/crackers/snow/tide）→ 槽位虚线与飞入动画 → 连体盒锁链 → 托盘盒 → 蚂蚁 drawAnts → 粒子。

## 3. 关键规则

- `imageSmoothingEnabled=false`（像素锐利）。
- dpr 双精度缩放（1-2）保证高清屏。
- 菜单屏 renderParade：蚂蚁阅兵动画（独立 canvas #parade，84px 高横幅）。

## 4. 边界情况

- 布局随窗口 ResizeObserver 重算（geo 变化 → buildGround/buildPic 重建）。
- 夜晚关 drawNight 罩层、slump 塌方层、潮汐水面层按需叠加。

## 5. 验收条件

- 像素画完整渲染；咬食痕迹逐格更新（A 级截图验证）。
- 变体地面色可替换（GTA-5：11 色 hex 全文替换生效，横幅/棋盘海底蓝）。

## 6. 源码证据

layout 10475-10489、buildGround 10521 段、buildPic 10521、drawCell 10529、render 12500-12603、renderParade 12927。


---

## 文档族（本模块）

- MODULE_SPEC.md（本文档，功能需求）
- SDD.md（源码事实与系统设计）
- ACCEPTANCE.md（验收标准）
- UI_DESIGN.md / RULES.md（适用时）

## 关联

- 全局流程：01-core-flows/GAME_CORE_FLOW.md
- 全局 SDD：03-system-design/SDD_OVERVIEW.md
- 追踪：10-traceability/REQUIREMENT_TRACEABILITY.md（REQ-BASE 分布矩阵）


## §4A 原子需求清单（GTA-6 Batch 2 原子性审计产出）

> 来源：REQ-BASE 母需求拆分；每条 = 一个可独立验收的行为。完整审计见 10-traceability/REQUIREMENT_ATOMICITY_AUDIT.md。

- **REQ-BASE-034.1** groundCache 静态底图（layout 触发重建）（追溯：REQ-BASE-034）
- **REQ-BASE-034.2** picCache 画作离屏（bite 逐格增量重绘）（追溯：REQ-BASE-034）
- **REQ-BASE-034.3** 机制层按需叠加（keys/bigs/web/gates/mold/mirror/tide/snow/cracker）（追溯：REQ-BASE-034）
- **REQ-BASE-034.4** imageSmoothingEnabled=false 像素锐利与 dpr 缩放（追溯：REQ-BASE-034）
- **REQ-BASE-051.1** Silkscreen/ZCOOL/Noto Sans SC 本地化（fonts.css+193 woff2）（追溯：REQ-BASE-051）
- **REQ-BASE-052.1** 蚂蚁 drawAnt 程序化绘制（追溯：REQ-BASE-052）
- **REQ-BASE-052.2** KEY_PX/LOCK_PX 像素行表（可替换）（追溯：REQ-BASE-052）
- **REQ-BASE-052.3** 道具图标 drawBoostArt/svgOf（追溯：REQ-BASE-052）
- **REQ-BASE-053.1** 地面噪声 6 色 + 石子 1 色 + 画框 2 色 + 洞口 3 色（追溯：REQ-BASE-053）

