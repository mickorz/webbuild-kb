#!/usr/bin/env node
// 录制一个 H5 游戏（门户站内的 iframe 游戏）的全部资源到本地目录，产出可离线运行的启动壳。
//
// 用法:
//   node scripts/capture-game.mjs --url <游戏页URL> [--out ./game-local] [--cdn game-files] \
//        [--slug <游戏slug>] [--wait 15000] [--headful]
//
// 参数说明:
//   --url     门户站游戏页（如 https://www.crazygames.com/game/<slug>）
//   --out     输出目录，默认 ./game-local
//   --cdn     游戏资源域的关键字，默认 game-files（crazygames 用 *.game-files.crazygames.com）
//   --slug    游戏标识；默认从 --url 末段推断，用于生成启动壳标题
//   --wait    每次等待的毫秒数（初始加载 / 点开始后 / 模拟操作后），默认 15000
//   --headful 有头浏览器（默认即有头；加 --headless 则无头）
//
// 依赖: playwright（解析顺序 cwd → ../common，与仓库 workspace/common 布局兼容）
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

const url = val('--url')
if (!url) {
  console.error('用法: node scripts/capture-game.mjs --url <游戏页URL> [--out ./game-local] [--cdn game-files] [--slug <slug>] [--wait 15000] [--headless]')
  process.exit(1)
}
const OUT = resolve(val('--out') || './game-local')
const CDN = val('--cdn') || 'game-files'
const WAIT = Number(val('--wait') || 15000)
const slug = val('--slug') || (new URL(url).pathname.split('/').filter(Boolean).pop() || 'game')

// playwright 解析：cwd → ../common（仓库 workspace 布局友好）
async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  let entry
  try { entry = req.resolve('playwright', { paths: [process.cwd(), join(process.cwd(), '..', 'common'), join(process.cwd(), '..')] }) }
  catch {
    console.error('找不到 playwright：先在装有它的目录执行（如仓库 workspace/common/）\n  npm i -D playwright && npx playwright install chromium')
    process.exit(3)
  }
  const m = await import(pathToFileURL(entry).href)
  const chromium = m.chromium ?? (m.default && m.default.chromium)
  if (!chromium) { console.error('playwright 模块中取不到 chromium 导出'); process.exit(3) }
  return chromium
}

// 资源路径归一：去掉 CDN 上的「游戏目录/版本目录」前缀，保持其余相对结构
//   https://<slug>.game-files.../<slug>/<版本>/a/b.js  →  /a/b.js
function relativePath(rawUrl) {
  let x
  try { x = new URL(rawUrl) } catch { return null }
  if (!x.host.includes(CDN)) return null
  let p = x.pathname
  // 去掉前两段（游戏目录 + 版本/构建号），版本段通常是纯数字或含数字
  const m = /^\/[^/]+\/[^/]*\d[^/]*\//.exec(p)
  if (m) p = p.slice(m[0].length - 1)
  return p || '/'
}

const chromium = await loadChromium()
mkdirSync(OUT, { recursive: true })
const saved = new Set()

const browser = await chromium.launch({ headless: has('--headless') })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()

// iframe 内的响应也会冒泡到 page.on('response')，无需单独监听 frame
page.on('response', async r => {
  try {
    const rel = relativePath(r.url())
    if (!rel || saved.has(rel)) return
    const body = await r.body().catch(() => null)
    if (!body) return
    saved.add(rel)
    const dest = join(OUT, rel === '/' ? 'index.html' : rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, body)
    console.log('saved', rel, body.length + 'B')
  } catch {}
})

console.log('打开门户页', url)
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(WAIT)

// 在游戏 iframe 内点「开始」，触发首屏之后的资源
const gameFrame = () => page.frames().find(f => f.url().includes(CDN))
for (const txt of ['Play', 'Start', '开玩', '开始', 'PLAY']) {
  const f = gameFrame()
  if (!f) break
  try { await f.getByText(txt, { exact: false }).first().click({ timeout: 2000 }); console.log('点击开始:', txt); break } catch {}
}
await page.waitForTimeout(WAIT)

// 模拟操作，触发懒加载资源（音效/贴图/关卡数据多在首次交互后加载）
const gf = gameFrame()
if (gf) {
  await gf.mouse.click(640, 400).catch(() => {})
  await page.keyboard.press('KeyW').catch(() => {})
  await page.keyboard.press('Space').catch(() => {})
  await page.waitForTimeout(WAIT)
}

// 启动壳：iframe 指向本地 index.html（游戏本体）
const title = slug + '（本地离线版）'
writeFileSync(join(OUT, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>
`)

// 资源清单，便于核对缺漏
writeFileSync(join(OUT, '_manifest.json'), JSON.stringify([...saved].sort(), null, 2))
console.log('--- 完成:', saved.size, '个文件 →', OUT)
await browser.close()
