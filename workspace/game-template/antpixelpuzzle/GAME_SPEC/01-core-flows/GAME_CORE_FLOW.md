# 02 核心流程（Game Core Flow）

> 全流程：启动 → 菜单 → 进关 → 局内循环 → 胜负 → 结算 → 切换。状态机与各分支的源码证据。

## 2.1 状态机（screen 双屏模型）

```mermaid
flowchart TD
    A[页面加载 boot] --> B{URL 参数?}
    B -->|?daily 或 #daily| C[openDaily 每日关]
    B -->|#level-N 深链| D[openLevel N]
    B -->|无| E[menu 菜单屏]
    C --> F[game 屏]
    D --> F
    E -->|点击关卡卡 openLevel| F
    F -->|backBtn| E
    F -->|left==0 且全静| G[win 胜利结算]
    F -->|无可行动| H[lose 失败结算]
    G -->|winNext| F
    G -->|winMenu| E
    H -->|loseRetry| F
    H -->|loseMenu| E
```

- **A 级**：screen 变量 menu/game 运行时切换实测（GTA-1/5）。
- 源码：boot（13871）、openLevel（12919）、openMenu（12920）、frame 主循环（13261）。

## 2.2 启动流程

1. 页面加载 → inline 小脚本（存档预读/统计/gtag/ads，均失败静默）→ window.SOLVED 注入 → 主脚本顶层执行（STATE 读存档、常量表）。
2. `boot(data)`：pickLang → applyText → initParade/renderMenu → URL 分流 → `requestAnimationFrame(frame)`。
3. **A 级**：boot 后页面可用（FOODS/boot 全局可见，GTA-1 运行时验证）。

## 2.3 进关流程（openLevel → 可玩）

```mermaid
flowchart TD
    A[openLevel i] --> B[screen=game 且 loadLevel i]
    B --> C[buildLevel i 生成 LV]
    C --> D[初始化棋盘 TypedArray 与槽位]
    D --> E[layout 几何计算 并 buildGround 与 buildPic]
    E --> F[renderTray 与 updateHud]
    F --> G[maybeIntro 教学卡]
    G -->|有新机制或道具卡| H[模态卡 paused=true]
    H -->|点击知道了 introOk| I[paused=false 教学标记持久化]
    G -->|无| I
    I --> J[进入局内循环 frame 与 advance]
```

- quiet 参数（loadLevel(i,true)）跳过统计/教学/HUD——求解器与回放使用。
- 源码：openLevel 12919、loadLevel 10435、maybeIntro 13116。

## 2.4 局内循环（每帧）

```mermaid
flowchart TD
    A[frame rAF 60fps] --> B{screen==game 且 LV?}
    B -->|否| C[renderParade 菜单阅兵]
    B -->|是| D{job 回溯运行中?}
    D -->|是| E[runJob 静默搜索]
    D -->|否| F[advance 固定步长推进]
    F --> G[render 渲染主画布]
    G --> H[drawKeys 与 rescueTick 与 scaleDraw]
```

- frame 节流：游戏 60fps、菜单 30fps（`now-lastT < 1000/60-4` 跳帧）。
- advance（10920）：`accT += dt*sp`，按 TICK=1/120 消耗执行 step，单帧上限 160 步。

## 2.5 胜负与结算流程

- **胜**：step 末尾 `left===0 && ants.length===0 && keyFlying===0 && !gunFx && !ufoFx && !webS.esc` → `over=true` → 500ms 后 showWin（星数 = 3-usedBoost，上限 3 下限 1；SOLVED 回放路径 st 由道具与回溯决定）。
- **负**：`!over && ants.length===0 && ...` 且 `!canBite && !canTake && !pairsOnly` → showLose（道具救援按钮 + 时间回溯入口 startRewind）。
- 源码：10974/10978-10988、showWin 12733、showLose 12748。

## 2.6 关卡切换流程

- winNext → `winBreakThen('next', () => loadLevel(li+1))`（广告插入位：window.WEBADS 存在时先 brk）。
- loseRetry → loadLevel(li)（同关重开，attNo 尝试计数）。
- 跨关状态重置：loadLevel 内全量重建 LV/grid/slots/ants/parts、over=false、bfsCache=[]、runSeq=[]。

## 2.7 异常与中断流程

- 页面隐藏：visibilitychange → Sound.idle(document.hidden)（BGM 静音，逻辑不停）。
- 广告中断：GAME_AD_HOOKS.pause/resume/drop（paused 保护 + 120s 守卫超时 finish(false)）。
- 存档异常：JSON.parse try/catch 兜底 `save={stars:{}}`。
- AudioContext 未激活：首次 pointerdown/keydown 强制 Sound.init。
