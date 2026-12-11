# GAME_EXCEPTION_FLOW — 异常与中断流程

| 异常 | 处理 | 源码 |
|------|------|------|
| 页面隐藏 | BGM 静音（逻辑不停） | visibilitychange |
| AudioContext 未激活 | 首次 pointerdown/keydown 强制 init | CONTROLS |
| 存档 parse 失败 | 兜底 save={stars:{}} | STATE |
| 广告超时 | 120s 守卫 finish(false) | adBox guard |
| 无广告环境 | 道具不可补/无插播，可玩性完整 | canAd()=false |
| 外联失败 | STAT 门禁静默（非原作域） | LEVEL FLOW |
| 布局变化 | ResizeObserver 重算 geo | layout |
| 求解超时 | 迭代上限 200-400k / REWIND_MS 预算 | fastSim/rewindG |
