# 05 SOLVED 自动化回归（GTA-2）

> 工具：`.claude/skills/game-template-analysis/scripts/replay-solved.mjs` v1.0
> 日期：2026-12-09 · 原始游戏目录零改动；浏览器为全新独立上下文（不碰真实存档）

## 1. 目标与架构

把原作自带的验证资产（840 关 SOLVED 解序列 + fastSim 求解器 + 确定性引擎）转化为**可复用的自动化回归能力**，为 GTA-3/4 变体生产提供关卡验证流水线。

```mermaid
flowchart TD
    A[静态层 检查 SOLVED 数据] --> B[fast 层 fastSim 规则模拟全量]
    B --> C[turbo 层 真实引擎回放全量]
    C --> D[visible 层 真实点击抽样]
    D --> E[四类对照分类]
    E --> F[回归报告与失败清单]
```

| 层 | 引擎 | 覆盖 | 速度 | 验证的是什么 |
|----|------|------|------|-------------|
| L1 static | 无浏览器 | 全量 | 秒级 | SOLVED 数据完整性（1-840 无缺号、序列仅 0-3、与 FOODS 数量对齐） |
| L2 fast | fastSim（rules-only，无蚂蚁/行走时间） | 全量 | 25s | 规则模型下的解序列可通 |
| L3 turbo | **真实游戏引擎**（advance/step/bite/findTarget 原函数） | 全量 | 562s | 真实蚂蚁时序下的解序列可通 |
| L4 visible | 真实引擎 + 真实 DOM 点击 | 抽样 | 分钟级/关 | 全链路（点击→入槽→行军→胜利界面） |

关键实现：turbo 层镜像游戏自带的回放原语 `playOutG`（源码 12307 行：`loadLevel(lv,true)` + `idleNow()` 节奏门 + `takeBox(col,0)` + `advance(1/60)`），带插桩（拒绝取、停滞、每关状态快照）。

**口径约定（GTA-2 验收时明确）**：L3 turbo 是**真实游戏引擎函数执行**（调用游戏自己的 loadLevel/takeBox/advance，原始逻辑完成全部运行），不是 840 关真实鼠标点击；L4 visible 才通过 DOM 点击验证输入链路。两层不可混为一谈。

## 2. 确定性实证：speed 不改结局（本轮回归的方法论基石）

对 7 个样本关（5/7/8/10/11/13/20）分别以 speed=3（playOutG 的「careful pace」）与 speed=30 回放同一 SOLVED：

| 关 | speed=3 | speed=30 | 结果一致 |
|----|---------|----------|---------|
| 5/7/8/10/11/13/20 | win=true, taps=24-35, it≈5900-8700 | win=true, taps 全等, it÷9 | win/taps/left/槽位指纹**逐位一致** |

结论：游戏确定性基于 TICK（整格时钟），speed 只改每次 advance 消耗的 tick 数。**全量 turbo 采用 speed=30（9 倍速）不损失保真度**。这是源码注释 "The same taps therefore play out the same on every screen" 的运行时实证。

## 3. L1 静态完整性（全过）

- SOLVED 840 条，键 1-840 连续无缺号
- 序列字符集全部合法（仅 0-3 列号，与 4 列盒子布局一致）
- FOODS 数量三口径对齐：静态 build() 口径 840 = 运行时 840 = SOLVED 840

## 4. L2 fastSim 全量：821/840

19 关在规则模拟下失败（失败关：52, 55, 60, 77, 78, 92, 243, 248, 254, 256, 258, 280, 283, 288, 289, 298, 299, 665, 764）。

失败特征（插桩诊断）：

| 簇 | 关 | 机制组合 | 失败形态 |
|----|----|---------|---------|
| 早期（3-5 章） | 52-92 | link+web+belt(+ice/key) | 中途即死：某个记录取盒被模拟判定为非法（options 不含）或槽满，statsLeft 剩 277-722 |
| pop 簇（13-15 章） | 243-299 | pop(+crack/noodle/key/ice) | 两类：4 关前缀耗尽仍剩 7-30 格（模拟的蚂蚁吃不到），其余中途即死剩 11-572 格 |
| bell | 665 | arc+bell | 中途即死，剩 704 格，槽内还有 5 盒 |
| bogo | 764 | arc+bogo | 剩 132 格 |

## 5. L3 turbo 真实引擎全量：**840/840 全过**（562 秒）

全部 840 关的 SOLVED 解在**真实引擎**（含蚂蚁行军时序、idleNow 节奏门、bite 覆盖层、findTarget 寻路缓存）下完整通关。0 拒绝、0 停滞、0 超时。

## 6. 对照分类（L4 机制覆盖的隐式全量版）

| 类别 | 数量 | 关 |
|------|------|----|
| 双通过（fast+真实） | 821 | - |
| **仅模拟失败、真实通过（realOnly）** | **19** | 见上 |
| 仅模拟通过、真实失败（simOnly） | 0 | - |
| 双失败 | 0 | - |

19 个 realOnly 即「模拟器与真实运行的分歧集」，覆盖 web/link/belt/pop/crack/bell/bogo 等机制的组合边界。与源码注释自述一致（"fastSim is not the live game"）——作者用**真机验证**（tools/verify.mjs → SOLVED）做发布门槛，fastSim 只做难度评估与搜索，本回归把这个事实定量化了。

**分歧方向（GTA-2 验收后修正口径）**：本轮实测分歧为单向——19 关全部是「模拟失败、真实通过」（模拟偏保守），0 关反向。但这只是本作 840 关样本上的方向性，不构成普遍规律；变体引入新机制/新时序后需重新抽样确认方向，不能据此假设 fastSim 永远偏保守。

**对 GTA-3/4 的直接结论**：变体关卡验证门槛必须用 turbo 层（真实引擎回放），fastSim 只能当快速预筛（本作样本上模拟偏保守：19 realOnly / 0 simOnly；方向性不外推，新机制需重新抽样）。

## 7. L4 visible 真实点击抽样：8/8 全胜（三星）

样本 = 机制首现关（link/link6/key6/ice7/big9/web11/arc21/belt41/wrap61）+ 组合关，真实 DOM 点击 `.box.front`：

| 关 | 机制 | 点击接受 | 耗时 | 结算 |
|----|------|---------|------|------|
| 5 | link（连体盒首现） | 28/28 | 136s | ★★★ |
| 6 | key（钥匙首现） | 25/25 | 100s | ★★★ |
| 7 | ice（冰块首现） | 35/35 | 146s | ★★★ |
| 9 | key+ice+big | 25/25 | 128s | ★★★ |
| 11 | web（蜘蛛网首现） | 27/27 | 108s | ★★★ |
| 21 | arc（难度曲线） | 40/40 | 169s | ★★★ |
| 41 | arc+belt（传送带首现） | 38/38 | 168s | ★★★ |
| 61 | arc+wrap（包装纸首现） | 65/65 | 462s | ★★★ |

含义：SOLVED 序列在**真实 DOM 点击链路**（`.box.front` onclick → tapBox → takeBox）下逐关复现胜利，含教学卡关闭、RUSH 收尾、胜利结算界面全链路。0 拒绝。

成本实测：每关 1.7-7.7 分钟（墙钟，受关卡规模与 RUSH 时长影响）。**结论：visible 层抽样用；全量保真由 turbo 层（562s/840 关）承担**——两层同源驱动，turbo 已实测与 visible 同结果语义。

诚实记录：visible 首轮判定读了不存在的 `LV.left` 把 8 胜误标 LOSE；以 winShown + 结算截图为权威信号修正（脚本已修，数据已回填）。教训：**胜利判定必须用 UI 权威信号（winShown/loseShown）而非内部变量猜名字**。

## 8. 工具用法

```bash
node .claude/skills/game-template-analysis/scripts/replay-solved.mjs \
  --dir workspace/game-clone/standalone/antpixelpuzzle \
  --mode all            # static|fast|turbo|visible|all
  [--from 1] [--to 840] [--stop-on-fail] [--headed] [--visible 10]
  [--out dev-examples/game-template-analysis/antpixelpuzzle/out]
```

产物：`replay-results.json`（逐关全量记录）/ `failures.json`（失败定位：关号、操作序号、停滞类型、终局状态）/ `replay-report.md`（摘要）/ `screenshots/`。

## 9. 已知局限

- fastSim 的 prefix 步进上限 400：本作解序列最长 118，无碍；变体若产出超长解需注意
- visible 层按真实墙钟推进（speed 3 + RUSH），每关 1-5 分钟：抽样用，全量成本见第 7 节实测
- turbo 层镜像 playOutG 而非直接驱动其 generator：语义逐行对齐（quietFx/replaying/speed 保护、idleNow 门、advance(1/60)），并额外提供插桩；fidelity 证据为 speed 等价实验 + 全量结果与 SOLVED 的作者验证语义一致
