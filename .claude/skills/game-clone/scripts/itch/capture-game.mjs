#!/usr/bin/env node
// itch.io 直链 H5 游戏（html-classic.itch.zone/html/<id>/index.html）——模式 A 录制
//
// 与 crazygames 的区别：没有门户 iframe，游戏本身就跑在顶层页面里，
// 所以 capture-core 的「找游戏 iframe」会退到 page.mainFrame()（见 core 里的直链兜底）。
// itch 的页面标题/年龄门在 oldbuddygames.itch.io/... 上；真实游戏地址从该页源码里取：
//   https://html-classic.itch.zone/html/<id>/index.html?v=<ts>
//
// 用法（在站点目录下执行）：
//   node <skill>/scripts/itch/capture-game.mjs \
//     --url "https://html-classic.itch.zone/html/<id>/index.html?v=<ts>" \
//     --out ../../workspace/game-clone/itch/<slug> [--wait 40000] [--engine unity]
import { parseArgs, captureGame } from '../common/capture-core.mjs'

const { val, has } = parseArgs(process.argv.slice(2))
const url = val('--url')
if (!url) {
  console.error('用法: --url "https://html-classic.itch.zone/html/<id>/index.html?v=<ts>" --out <目录>')
  process.exit(1)
}
const slug = val('--slug') || (new URL(url).pathname.split('/').filter(Boolean).at(-2) || 'game')

await captureGame({
  url,
  out: val('--out') || './game-local',
  slug,
  platform: 'itch',
  headless: has('--headless'),
  engine: val('--engine') || 'auto',
  cdnHost: 'html-classic.itch.zone',
  cdnHosts: ['html-classic.itch.zone'],
  // itch 的 html 在 /html/<id>/ 下，构建产物是相对路径 Build/*；basePath 会把 /html/<id>/ 当根
  stripVersion: false,
  startTexts: [],
  wait: Number(val('--wait') || 40000),
})

// 后处理：itch 页面底部带 <script defer src="https://static.itch.io/htmlgame.js">，
// 它是反热链守卫——离线打开会把整页替换成 itch.io/embed-hotlink。
// 同时补拉 Unity 大文件（data/wasm 在 sweepResources 里常因体积大拿不到）。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { loadChromium } from '../common/capture-core.mjs'

const OUT = val('--out') || './game-local'
const idxPath = join(OUT, 'index.html')
if (existsSync(idxPath)) {
  const s = readFileSync(idxPath, 'utf8')
  const s2 = s.replace(/<script[^>]*static\.itch\.io\/htmlgame\.js[^>]*><\/script>/g, '')
  if (s2 !== s) { writeFileSync(idxPath, s2); console.log('已剥 itch 反热链脚本 static.itch.io/htmlgame.js') }
}
// 补拉 Unity 构建大文件（index.html 里 dataUrl/frameworkUrl/codeUrl 相对路径）
if (existsSync(idxPath)) {
  const html = readFileSync(idxPath, 'utf8')
  const base = url.replace(/[^/]*$/, '')
  const miss = [...html.matchAll(/(?:dataUrl|frameworkUrl|codeUrl):\s*'([^']+)'/g)].map(m => m[1])
    .map(p => p.replace(/\?.*$/, ''))
    .filter(p => !existsSync(join(OUT, p)) && !existsSync(join(OUT, p + '.gz')) && !existsSync(join(OUT, p.replace(/\.(gz|br)$/, ''))))
  if (miss.length) {
    console.log('补拉缺失构建文件:', miss.join(', '))
    const chromium = await loadChromium()
    const browser = await chromium.launch({ headless: true })
    const ctx = await browser.newContext()
    for (const p of miss) {
      const r = await ctx.request.get(base + p, { headers: { referer: url }, timeout: 300000 })
      if (!r.ok()) { console.log('  失败', p, r.status()); continue }
      const body = await r.body()
      mkdirSync(join(OUT, p).replace(/[^/\\]+$/, ''), { recursive: true })
      writeFileSync(join(OUT, p), body)
      console.log('  补拉', p, body.length + 'B')
    }
    await browser.close()
  }
}
