# 04 系统设计文档（SDD）— 概览与模块架构

> 定位（决策 2）：忠实记录**源码现有架构**与实现约束，不做无依据的设计推断。推断一律标 C 级并进 UNRESOLVED_ISSUES。
> 行号：index.html（主脚本 604-13887）。

## 1. 系统形态

- 单 HTML 文件；主脚本为**顶层 classic script**（非 module/非 IIFE）——顶层 `const/let/function` 为全局词法绑定，`window` 上另挂少量（SOLVED/L10N_ALL/WEBADS/PORTAL/GAME_AD_HOOKS/claude.hot）。
- 双屏 SPA：#menu 与 #game 两个 DOM 分区，`screen` 字符串切换；无路由框架（URL 参数只在 boot 读一次）。
- 渲染：主 canvas（#board）+ 阅兵 canvas（#parade）+ HUD DOM 混合（数值/按钮 DOM、画面 canvas）。

## 2. 脚本分段（构建期拼装的顺序结构）

| 段 | 内容 | 全局特征 |
|----|------|---------|
| ld+json/gtag/ads | SEO 与外联 | 独立 |
| inline-2 | 首屏存档预读 | 读 localStorage |
| inline-3 | window.SOLVED 注入 | 构建期数据 |
| inline-4（主体） | 全部游戏逻辑 | 顶层函数/常量（window 可见） |

## 3. 模块架构（依赖方向）

```mermaid
flowchart TD
    FOODS[FOODS 定义 673-9083] --> GEN[tryBuild/buildLevel 10022-10104]
    GEN --> LV[LV 运行时对象]
    LV --> TRAY[takeBox 11291]
    LV --> PATH[getBFS/findTarget 11428-11512]
    LV --> SIM[advance/step 11522]
    SIM --> BITE[bite 11683]
    BITE --> COUNT[left/ver/tgtVer]
    LV --> RENDER[render 13102]
    STATE[全局状态 grid/slots/ants] --> TRAY
    STATE --> SIM
    STATE --> RENDER
    SOLVED[window.SOLVED] --> RESCUE[RESCUE 12835-13098]
    SIM --> RESCUE
    FAST[fastSim 9767] --> RESCUE
    SOUND[Sound/Music 10393] -.-> TRAY
    SOUND -.-> SIM
    SAVE[save/crumb-colony-v2] --> MENU
    INPUT[CONTROLS 13648] --> TRAY
```

- 数据流单向为主：FOODS →（生成）→ LV →（游玩）→ 全局状态 →（渲染/存档）。
- 反向耦合点：机制 Sync 钩子串（takeBox/step 内联调用）、RESCUE 与 fastSim 共享 SOLVE_RND。
- 详见 SDD-MODULE-ARCHITECTURE.md 的 40 机制四处分布模式与 SDD-DATA-MODEL.md。

## 4. 线程与调度

- 单线程 + rAF；无 Worker（玩家逻辑）。
- 帧内顺序：advance（逻辑）→ render（绘制）；逻辑与渲染分离但同帧执行。
- RESCUE 搜索分帧让路（generator yield），RESCUE 运行时暂停逻辑推进。

## 5. 性能机制

- 离屏画布：picCache（画作，增量重绘）+ groundCache（静态）。
- 类型化数组：cell/under/under2/hp/lay/reserved（Int16/Uint8）。
- 缓存失效版本号：ver（棋盘结构）、tgtVer（可吃性）、bfsCache[si]（每槽）。
- 帧节流：60/30 fps 自适应屏。

## 6. 平台适配

- 移动端：viewport meta、touch 点击、dpr 缩放、audio 首交互解锁。
- 桌面：ResizeObserver 重排。
- 构建变体：网站版（gtag/ads）/小程序版（无）/门户版（PORTAL）——由构建脚本条件注入。
