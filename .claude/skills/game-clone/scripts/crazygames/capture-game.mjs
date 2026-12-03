#!/usr/bin/env node
// crazygames 平台录制入口：只负责「平台差异」，录制逻辑全部在 ../../common/capture-core.mjs
//
// 用法:
//   node scripts/crazygames/capture-game.mjs --url <游戏页URL> [--out ./game-local] [--slug <slug>] [--engine auto|godot|unity|generic] [--wait 15000] [--frame-wait 45000] [--headless]
//
// 平台特征（改这里就能适配新平台，见兄弟目录）:
//   - 游戏托管在  <游戏slug>.game-files.crazygames.com/<slug>/<版本>/
//   - 资源路径需要剥掉「游戏目录 + 版本段」
//   - 游戏内开始按钮文案：PLAY / Play / Start
//   - SDK 单独在 sdk.crazygames.com，游戏引用了它，需要一起落盘
import { parseArgs, captureGame } from '../common/capture-core.mjs'

const { val, has } = parseArgs(process.argv.slice(2))
const url = val('--url')
if (!url) {
  console.error('用法: node scripts/crazygames/capture-game.mjs --url <游戏页URL> [--out ./game-local] [--slug <slug>] [--wait 15000] [--headless]')
  process.exit(1)
}

await captureGame({
  url,
  out: val('--out') || './game-local',
  slug: val('--slug') || undefined,
  wait: Number(val('--wait') || 15000),
  headless: has('--headless'),
  platform: 'crazygames',
  engine: val('--engine') || 'auto',
  frameWait: Number(val('--frame-wait') || 45000),   // auto=先探测；也可强制 godot/unity/generic
  // —— 以下为 crazygames 平台差异 ——
  cdnHost: 'game-files.crazygames.com',
  // Unity 类游戏把构建产物放在 files 域（Build/*.br），html 在 game-files 域
  cdnHosts: ['game-files.crazygames.com', 'files.crazygames.com', 'games.crazygames.com', 'images.crazygames.com', 'fonts.googleapis.com', 'fonts.gstatic.com'],
  startTexts: ['PLAY', 'Play', 'Start', '开玩', '开始'],
  extraAssets: ['https://sdk.crazygames.com/crazygames-sdk-v3.js']
})
