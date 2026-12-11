# MOD-009 音频系统

> 状态：Base（基座全量继承，参数可配置）· 来源：REQ-BASE-036 · 源码：SOUND 10393-10722（BGM BEGIN 注释：audio/bgm.js 由 tools/bgm-inline.mjs 内联）

## 1. 背景音乐（Music 模块）

- **Web Audio 实时合成，零音频文件**。
- 时钟：一个 16 分音符 = 一次蚂蚁步（S16=π/18≈0.1745s，85.9 BPM，一小节 2.79s）。
- 音阶：C 大调五声（C D E G A），全部游戏音效（点击 E-A、清格 B-E、胜利 C-E-G-C、灯 A-C-E-G、解锁 F）同调。
- 状态驱动：`probe()` 每 250ms 返回 `{mode:'menu'|'level'|'win'|'lose', ch:章节号, tension:0|1}`，crossfade 切换不硬切。
- 接口：`Music.create(ctx,dest,{volume,probe}) → {play,pause,accent,set}`。
- 构建约束：本段由 tools/bgm-inline.mjs 从 audio/bgm.js 拷入，拷贝过期则构建失败（变体改 BGM 直接改内联段即可）。

## 2. 音效（Sound）

- `Sound.blip(freq, dur, type, vol, delay, decay)` 全程序化合成（正弦/三角/方波）。
- 关键音效映射：取盒 660→880Hz 三角波、清格 990/1320 正弦、胜利上行琶音 [0,4,7,12]、连体 [0,4,7,12] 慢速、失败低鸣 160Hz 方波。
- 开关：Sound.on（音效）与 Sound.music（BGM）独立，cc-music 持久化；trackMusic 统计开关行为。

## 3. 触发条件（局部）

- 取盒：blip(660)+blip(880,延迟 .06)；入槽完成 pop；啃食 crack/chomp；冰壳 crack；胜利琶音；失败低鸣。
- BGM probe：`{mode: over?(left===0?'win':'lose'):'level', ch: floor(li/20)+1, tension: busy>=slots}`。

## 4. 验收条件

- 首次交互唤醒 AudioContext（pointerdown/keydown 捕获，A 级）。
- 开关持久化（cc-music，GTA-5 运行时验证键存在）。

## 5. 源码证据

Music 模块 10393-10620、Sound.blip 10620 起、idle 10700。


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

- **REQ-BASE-036.1** Sound.blip 程序化音效（频率/波形/延迟参数表）（追溯：REQ-BASE-036）
- **REQ-BASE-036.2** 取盒/啃食/胜负/解锁等事件音效映射（追溯：REQ-BASE-036）
- **REQ-BASE-036.3** BGM probe 状态驱动（menu/level/win/lose+章节+tension）（追溯：REQ-BASE-036）

