# Playwright 版本与本机浏览器缓存 build 不匹配（下载 600s 超时）

**日期**：2026-11-29（宇宙第一工作台 UIForge 克隆时发现）

## 问题现象

在 `workspace/common/` 执行 `npm i -D playwright`（装到最新版）后，任何 `chromium.launch()` 都报错：
Executable doesn't exist at `~/Library/Caches/ms-playwright/chromium-1255/...`，需要 `npx playwright install`。
但 `npx playwright install chromium` 下载大体积浏览器，本机网络下 600s 超时被杀，反复失败。

## 排查过程

1. `ls ~/Library/Caches/ms-playwright/` 发现本机已有完整缓存：`chromium-{1208,1223,1248}` 与 `chromium_headless_shell-*`。
2. 用 `node -e "console.log(require('playwright').chromium.executablePath())"` 直接打出**当前版本期望的 build 号**，确认最新版要 1255（未缓存）。
3. 二分试版本，得到版本 → build 映射（实测）：

| playwright | chromium build |
|-----------|----------------|
| 1.55.0 | 1187 |
| 1.56.0 | 1194 |
| 1.57.0 | 1200 |
| 1.58.0 | 1208 |
| 1.60.0 | 1223 |
| 1.62.0 | 1234 |
| 1.64.0 | **1248** ✅ |
| 1.65.x / latest | 1255 |

## 根因

playwright 的 npm 包版本与浏览器 build 号一一对应；装最新包就要求最新 build，而本机缓存停留在旧项目（bishuxiezuo 等）装过的 build。大文件下载慢 + 无断点续传导致 install 超时，其实**缓存里早有可用 build**。

## 解决方案

把依赖**降级锁到命中现有缓存的版本**：`npm i -D playwright@1.64.0`（→ chromium-1248），`chromium.launch()` 立即可用（156.0.8078.4），零下载。

## 预防 / 注意事项

- `workspace/common/package.json` 已锁定 `playwright@1.64.0`，不要随意 `npm update`。
- 判断版本是否可用，先跑 `node -e "console.log(require('playwright').chromium.executablePath())"` 看 build 号是否在缓存目录里，再决定是否 install。
- 其他机器同理：先 `ls` 缓存目录，按映射表挑版本。
