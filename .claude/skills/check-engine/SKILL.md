---
name: check-engine
version: 1.0.0
display_name: 游戏引擎识别
display_name_en: Game Engine Check
description: >
  Identify which engine an H5/WebGL game uses (Godot, Unity WebGL, Construct,
  GameMaker, Cocos, PlayCanvas, Phaser, PixiJS, Babylon, Three.js, hand-written
  canvas, or unknown) from files on disk, a UIForge archive, or a live portal
  page, and record the verdict into _capture.json. Use when capturing or
  debugging an offline web-game copy, when deciding which capture strategy a
  game needs, or when a cloned game renders blank and you need to know what
  runtime it expects.
description_zh: >-
  识别网页游戏使用的引擎（Godot / Unity WebGL / Construct / GameMaker / Cocos /
  PlayCanvas / Phaser / PixiJS / Babylon / Three.js / 原生 Canvas / 未知），支持离线读目录、
  读 UIForge 归档、或在线探测门户页 iframe，并把结论写入 _capture.json。适用场景：抓取或排查
  离线网页游戏、判断该用哪种采集策略、克隆出的游戏白屏需要确认运行时。
description_en: >-
  Identify the engine behind a web game from local files, a UIForge archive, or a
  live portal page, and record the result to _capture.json. Use when capturing a
  web game, choosing a capture strategy, or debugging a blank offline copy.
---

# 游戏引擎识别（check-engine）

判断一个网页游戏用的是哪个引擎，并给出**证据**（文件名 / 代码特征），不做猜测。

判据表与实测经验见 [references/signatures.md](references/signatures.md)——**新增引擎经验请更新那个文件，同时同步脚本里的 `SIGNATURES`**。

## 何时使用

- 要采集某个网页游戏，先想知道它是什么引擎（决定用哪条采集路径）
- 已有离线游戏副本白屏 / 缺文件，想确认它依赖什么运行时
- 给游戏产物补元信息（回填 `_capture.json`）

## 用法

```bash
# 离线：秒级，无网络（优先用这些）
node scripts/check-engine.mjs --dir <游戏目录>
node scripts/check-engine.mjs --archive <UIForge 归档目录>
node scripts/check-engine.mjs --scan <game-clone 根>

# 在线：只知道门户页 URL 时（需要 playwright；门户站懒加载，要给探测窗口）
node scripts/check-engine.mjs --url "https://www.crazygames.com/game/<slug>" --cdn game-files.crazygames.com
```

| 参数 | 说明 |
|------|------|
| `--dir` | 游戏目录（优先读 `_manifest.json` 的文件清单，没有就遍历目录） |
| `--archive` | UIForge 归档目录（按 `index.json` 条目取文件与内容） |
| `--scan` | 按 `<root>/<平台>/<游戏>/` 约定递归扫描 |
| `--url` + `--cdn` | 在线探测：等游戏 iframe 出现后在 iframe 内读 DOM 与资源列表 |
| `--wait` | 在线探测上限毫秒（默认 15000） |
| `--json` | 机器可读输出 |
| `--no-write` | 不写 `_capture.json`（默认会写） |

## 输出

```json
{
  "engine": { "id": "godot", "name": "Godot", "evidence": ["file:\\.pck$", "code:GODOT_CONFIG"] },
  "engineDetectedAt": "2026-12-03T09:10:00.000Z",
  "engineSource": "check-engine"
}
```

写入位置：目标目录的 `_capture.json`（与已有字段合并，不覆盖 `source`/`bytes` 等采集信息）。

## 关键做法（为什么这么写）

1. **弱结论要重试**：门户站 iframe 懒加载，引擎标识常由引擎脚本注入。同一站点实测 6s `unknown` / 9s `canvas` / 12s `godot`——单次探测必然误判，所以 `unknown`/`canvas` 会轮询，强特征立即返回。
2. **压缩包里库名不相邻**：`THREE.MathUtils` 与 `WebGLRenderer` 可能隔着代码，所以判据用「命名空间使用」或「单点特征」任一命中，而不是要求连写。
3. **探测必须在游戏 iframe 内**：门户页顶层 fetch 是跨域（CORS 拦），`performance.getEntriesByType('resource')` 也读不到 iframe 请求。
4. **别把不存在的文件当候选**：Godot 的 `index.worker.js` 仅在配置 `threads:true` 时存在。

## 与 game-clone skill 的关系

- `game-clone` 采集时必须先判定引擎再选策略；它内部有一份等价的判据实现（`.claude/skills/game-clone/scripts/common/detect.mjs`），保证采集自身自包含。
- **本 skill 是判据的权威文档**：新增/修正识别规则时，先更新这里（`SIGNATURES` + `references/signatures.md`），再同步 game-clone 那份。
- 回填历史产物：`check-engine --scan/--archive` 写 `_capture.json` → `node preview/register.mjs --games` 刷新预览页标签。
