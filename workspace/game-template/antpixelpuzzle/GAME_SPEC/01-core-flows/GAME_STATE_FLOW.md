# GAME_STATE_FLOW — 状态转换流程

## 全局状态机（screen）

```mermaid
flowchart TD
    A[boot] --> B[menu]
    B -->|openLevel| C[game]
    B -->|openDaily| C
    C -->|win| D[winBox 结算]
    C -->|lose| E[loseBox 结算]
    D -->|下一关| C
    D -->|菜单| B
    E -->|重试| C
    E -->|菜单| B
```

## 局内子状态

- paused（教学卡/广告确认时 true）
- over（胜/负已定）
- job（RESCUE 搜索运行中）
- rushing（托盘空 RUSH 8x）

## 状态转换源码

screen 切换：openLevel 12919 / openMenu 12920；over 判定 10974/10978；结算 12733/12748。
