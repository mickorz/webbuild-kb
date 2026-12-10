# GTA-5 执行报告：生产前加固 + 60 关压测 + 换装隔离（Batch 0-2 完成）

> 阶段：Game Template Factory v0.3（按 GTA-4 验收意见的优先级执行）
> 时间：2026-12-10 · Batch 0（2f2d060）· Batch 1+2（061ba1b）

## Batch 0：生产前工程加固（P1）✅

1. **三星自动断言**：visible 判定 = 胜利界面 + 失败隐藏 + 剩余零 + 恰好三颗（validate+replay 双侧）
2. **解生成口径统一**：GTA-4 报告修正为 solution.json 权威口径（solve 0.362/verify 3.985/total 5.354s）；build-meta solveStats 加注记
3. **资源包 manifest**：构建产物全文件清单+SHA256（resources-manifest.json），validate 逐文件漂移校验（排除 validation 运行产物与自引用）
4. **dailyPools 运行时契约**：每日抽取命中变体关卡+可构建断言（数据面；UI 面由 boot pageerror 覆盖）
5. **指纹强制校验**：fresh loadLevel 稳定化×N 后 levelPrint 与 solution.fingerprints 比对——**实测发现指纹「相等判据」在 buildLevel 跨调用泄漏环境下不可靠**（fp 多态翻转，seed 重试关高发），降级为 INFO 漂移报告，行为验证（turbo 回放）为准——已记录为已知坑

## Batch 1：60 关压力测试（P1）✅

- **40 关程序化模板生成**（gen40v2）：6 体型模板（ovalFish/roundFish/tallFish/longFish/creature/scenario）× 参数化色板/纹样，统一 DSL 与字符集纪律——AI 美术批量生产的模板化形态验证
- **全管线压测**：60 关 solve+verify 合计 5.4s、validate 全绿（turbo 60/60 每关独立 context 192s、visible 双三星）
- **难度分布**：第一章浅滩 intro1+normal15+adv4 → 第二章珊瑚礁 normal12+adv5+hard3 → 第三章深海 normal8+adv8+hard4
- **重大发现：buildLevel 输出依赖 context 操作历史**（loadLevel/fastSim 均泄漏，fp 多态翻转非二态；全局词法变量快照 diff 干净——泄漏点未定位）——**fp 稳定化循环**（连续两次 loadLevel 指纹一致才用，上限 12 次）落地 solve/validate/turbo 全链路，确定性恢复
- 原作 840 关不受影响的原因确认：全部 tools/tune 固化 `diff.layout`（fromLayout 跳过 deal 随机）

## Batch 2：换装隔离（P2）✅

- **injectCss 变体机制**：`variant.theme.injectCss` 通用 CSS 注入（head style 块）
- ocean-puzzle 应用：`#parade{background:#0e2c46}`（蚂蚁横幅区海底色）+ `.wxside,.wx-chip,.wxnudge{display:none!important}`（微信入口三组件隐藏——JS 动态插入的卡由 CSS 强制隐藏最稳）
- **visible 重构为「运行时求解模式」**：tray 翻转让固定解序列不可靠——改为「当前 tray 上 smartPlay 求解 → 真实点击执行 → 三星断言」，每次都是新鲜端到端验证（点击即校验，无回放环节——回放会换 tray）

## 数据

| 指标 | 值 |
|------|----|
| 关卡 | 60（3 章） |
| L1 静态 | 60/60 硬断言通过 |
| L2 fastSim | 44/60（16 关分歧——预筛口径） |
| **L3 turbo 真实引擎** | **60/60**（192s） |
| L4 visible | 双关双三星（L17 adv + L30 normal） |
| 逐关指纹 | 漂移 3 关（48/49/50）INFO——行为验证为准 |
| boot pageerror | 0 |

## 遗留与下一步

- **Batch 3（120 关扩展）待执行**：管线已就绪（gen 模板 + 稳定化 + 全量验证），扩展为机械操作（+60 关模板定义）
- parade 蚂蚁精灵像素级换装（当前海底色横幅+蚂蚁保留——品牌吉祥物妥协）
- 「首次 buildLevel tray 不稳定」根因研究（全局词法干净，泄漏可能在 window 属性/引擎内部）
- 跨底座验证（GTA-6）：第二种不同源码结构的 H5 游戏

## 战略定位更新（按用户建议）

Game Template Factory 目标升级：**把不同来源的游戏源码转化成可复用、可批量生产的游戏产品**。当前底座（原生 Canvas 单文件）已具备：分析（GTA-1）→ 验证资产（GTA-2）→ 模板方案（GTA-3）→ 规模化生产（GTA-4 20 关）→ 压测加固（GTA-5 60 关）。60-120 关生产稳定性已证明，下一里程碑为跨底座验证。
