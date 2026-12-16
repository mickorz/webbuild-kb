#!/usr/bin/env node
// 通用 standalone 适配器：直链 H5 游戏页（静态构建 SPA，例如 xxx.pages.dev / 独立站单页游戏）。
// 游戏本体就是入口 HTML 本身（不是门户 iframe），直接静态下载源码，不走网络录制。
//
// 用法：
//   node scripts/standalone/capture-game.mjs --url https://game.example/ --out ../../workspace/game-clone/standalone/<slug>
// 选项：
//   --extra-assets <URL>（可多次）  需要一起下载并本地化的外部资源
//   --extra-hosts <host>（可多次）  需要一起下载并本地化的外部域（如 fonts.googleapis.com）
//   --title <名字>                  启动壳标题
import { captureStatic } from '../common/standalone.mjs'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const vals = n => argv.reduce((acc, a, i) => (a === n && argv[i + 1] ? [...acc, argv[i + 1]] : acc), [])
const url = val('--url')
if (!url) {
  console.error('用法: node scripts/standalone/capture-game.mjs --url <游戏页URL> --out <目录>')
  process.exit(1)
}
const out = val('--out') || './game-local'
console.log(`standalone 静态源码下载：${url} → ${out}`)
await captureStatic({
  entryUrl: url,
  out,
  platform: 'standalone',
  source: url,
  title: val('--title') || undefined,
  extraAssets: vals('--extra-assets'),
  extraHosts: vals('--extra-hosts'),
  notes: '直链单页游戏：静态源码下载（入口 HTML + 同域资源递归落盘 + 外部引用本地化改写），未抓门户页',
})
console.log(`完成。本地验证：node scripts/common/serve-game.mjs --dir ${out} --port 8911`)
