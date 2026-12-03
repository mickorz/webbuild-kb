# 引擎判据表与实测经验

配套脚本：`scripts/check-engine.mjs`（代码里的 `SIGNATURES` 表与本文件保持一致）。
新增判据时**两处都要改**，并在下面「实测案例」里补一条证据。

## 一、判据表

| 引擎 | 文件证据 | 文本/代码证据 | 说明 |
|------|----------|----------------|------|
| Godot | `*.pck` | `GODOT_CONFIG`、`GodotAudio`、`godot.audio` | `index.html` 里的 `GODOT_CONFIG.fileSizes` 就是完整文件清单 |
| Unity WebGL | `*.unityweb`、`build/` | `createUnityInstance`、`UnityLoader`、`unityFramework` | |
| Construct 3 | `c3runtime.js`、`offline.json` | `cr.createInstance` | |
| GameMaker HTML5 | `html5game/`、`*.html5` | — | |
| Cocos Creator | `cocos2d-js`、`cocos.js` | `cc.director`、`CocosEngine` | |
| PlayCanvas | `playcanvas*` | `playcanvas` | |
| Phaser | `phaser[-.]*` | `Phaser.AUTO`、`new Phaser.` | |
| PixiJS | `pixi[-.]*` | `PIXI.Application`、`new PIXI.` | |
| Babylon.js | `babylon[-.]*` | `BABYLON.`、`babylon.js` | |
| Three.js | `three[-.]*`、`three.module` | `THREE.[A-Z]`、`WebGLRenderer` | **压缩后两者常不相邻，必须分开判** |
| 原生 Canvas（无框架） | ≥2 个 `*.mjs` | `<canvas>`/`getContext`/`requestAnimationFrame` | 手写游戏的典型形态 |
| 未知（WASM 引擎） | `*.wasm` | — | 有 wasm 但认不出 |
| 未知（Canvas/WebGL） | — | `<canvas>` | 只有 canvas |

判定顺序即上表顺序（强特征在前）；命中即返回，不做多标签。

## 二、实测案例（都是真站跑出来的）

| 游戏 | 结论 | 关键证据 | 备注 |
|------|------|----------|------|
| `fidget-spinner-idle-mtd`（crazygames） | Godot | `index.pck` + `GODOT_CONFIG` | 23 MB `index.wasm`；音频 worklet 只在音频初始化时请求 |
| `dig-a-hole-jav`（crazygames） | Three.js | `THREE.MathUtils`、`WebGLRenderer`（同一文件内但**不相邻**） | 第一版判据写成 `THREE.WebGLRenderer` 连写 → 误判为「未知」 |
| `橘砖冲浪 TILE TIDE`（potebo） | 原生 Canvas | 5 个 `*.mjs`（game/course/kart/motion/steering）+ canvas | 无任何框架，手写实现 |

## 三、踩过的坑

1. **单次探测必然误判**。门户站是懒加载 iframe，引擎标识也是引擎脚本注入后才出现。同一站点实测：6s → `unknown`（iframe 都还没出现）、9s → `canvas`（配置未注入）、12s → `godot`。
   → 做法：弱结论（`unknown`/`canvas`）**轮询重试**，强结论立即返回，总上限约 12~15s。
2. **压缩包里的库名不相邻**。`THREE.MathUtils` 与 `WebGLRenderer` 在同一 bundle 里但被代码隔开，连写正则匹配不到。
   → 做法：用命名空间使用（`THREE.[A-Z]`）或单点特征（`WebGLRenderer`）任一命中即可。
3. **别把不存在的文件当候选**。Godot 的 `index.worker.js` 只在导出配置 `threads:true` 时存在；不读配置就探，线上 404 后回退会挂住一分钟。
   → 做法：先读 `GODOT_CONFIG.threads`，再决定是否探 worker。
4. **运行时探测要跑在游戏 iframe 内**。在门户页顶层 fetch 是跨域，会被 CORS 拦；`performance.getEntriesByType('resource')` 也读不到 iframe 内的请求。
   → 做法：`page.frames().find(f => f.url().includes(cdn))` 再 `frame.evaluate(...)`。
5. **静态 HTML 里没有引擎标识 ≠ 没有引擎**。Godot 的 `GODOT_CONFIG` 常由引擎脚本注入；只看首屏 HTML 会漏。
   → 做法：探测窗口内反复读 DOM，而不是一次性快照。

## 四、两种使用方式

```bash
# 离线（已有文件/归档）：秒级，无网络
node scripts/check-engine.mjs --dir <游戏目录>
node scripts/check-engine.mjs --archive <UIForge 归档目录>
node scripts/check-engine.mjs --scan <game-clone 根>

# 在线（只知道门户页 URL）：需 playwright，门户站是懒加载所以要给窗口
node scripts/check-engine.mjs --url "https://www.crazygames.com/game/<slug>" --cdn game-files.crazygames.com
```

`--json` 输出机器可读结果；默认会把结论写入目标目录的 `_capture.json`（`--no-write` 关闭）。

## 五、为什么先识别再采集

引擎决定「哪些文件是必需的、什么时候才请求」：

- **Godot**：`GODOT_CONFIG.fileSizes` 直接给出清单，照单取即可；通用录制器只能靠等和点，还会漏掉音频 worklet。
- **Unity**：需要 `Build/` 下的 `.unityweb/.data/.framework.js`，同样不在首屏请求里。
- **Three.js/Phaser/Pixi/原生 Canvas**：资源随玩法按需加载，通用录制器（监听 + 点开始 + 模拟操作）才合适。

所以正确流程是：**先 `check-engine` 判定 → 再选对应采集策略**，而不是一把梭。
