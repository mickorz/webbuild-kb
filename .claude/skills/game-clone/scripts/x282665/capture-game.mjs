#!/usr/bin/env node
// x282665.com 来源适配器：站点自托管的静态单页游戏（/games/<slug>/ 直接就是游戏入口）。
// 处理链：静态源码下载（common/standalone.mjs）→ 剥掉入口 HTML 里的防嵌 frame-guard 脚本 → 写 _capture.json。
//
// 用法：
//   node scripts/x282665/capture-game.mjs --url https://x282665.com/games/<slug>/ --out ../../workspace/game-clone/standalone/<slug>
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { captureStatic } from '../common/standalone.mjs'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const url = val('--url')
if (!url) { console.error('用法: node scripts/x282665/capture-game.mjs --url <游戏页URL> --out <目录> [--title <名字>]'); process.exit(1) }
const out = resolve(val('--out') || './game-local')
console.log(`x282665 静态源码下载：${url} → ${out}`)

await captureStatic({
  entryUrl: url,
  out,
  platform: 'x282665',
  source: url,
  title: val('--title') || undefined,
  extraHosts: ['cdnjs.cloudflare.com'],
  notes: 'x282665 自托管静态单页游戏：静态源码下载 + 剥掉防嵌 frame-guard（_local.html 的 iframe 才能加载）',
})

// 入口 HTML 内嵌 frame-guard：iframe 嵌入时 host 不在白名单会清空页面；本地 _local.html 用 iframe 加载，必须剥掉
const idx = join(out, 'index.html')
let html = readFileSync(idx, 'utf8')
const re = /<script id="frame-guard">[\s\S]*?<\/script>\s*/i
let n = 0
if (re.test(html)) { html = html.replace(re, () => { n++; return '' }); writeFileSync(idx, html) }
const capPath = join(out, '_capture.json')
const cap = JSON.parse(readFileSync(capPath, 'utf8'))
cap.strippedFrameGuard = n
cap.strippedRedirects = (cap.strippedRedirects || 0) + n
writeFileSync(capPath, JSON.stringify(cap, null, 1))
console.log(`剥掉防嵌 frame-guard 脚本: ${n} 个`)
console.log(`完成。本地验证：node scripts/common/serve-game.mjs --dir ${out} --port 8911`)
