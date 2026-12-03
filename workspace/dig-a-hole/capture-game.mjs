// 用带 cookie 的浏览器上下文录制真实游戏会话：抓取游戏 iframe 内所有资源与运行时数据请求，
// 保存到本地目录（保持相对路径结构），生成可离线运行的 index.html
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const req = createRequire(join(process.cwd(), 'package.json'))
const entry = req.resolve('playwright', { paths: [process.cwd(), join(process.cwd(), '..', 'common')] })
const m = await import(pathToFileURL(entry).href)
const chromium = m.chromium ?? m.default.chromium

const OUT = resolve('./game-local')
mkdirSync(OUT, { recursive: true })
const saved = new Set()

const urlFor = u => {
  const x = new URL(u)
  if (x.host.includes('game-files.crazygames.com')) return x.pathname.replace(/^\/dig-a-hole-jav\/\d+/, '')
  return null
}

const b = await chromium.launch({ headless: false })
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } })
const page = await ctx.newPage()

const save = async (r) => {
  try {
    const u = new URL(r.url())
    const rel = urlFor(r.url())
    if (!rel || saved.has(rel)) return
    const body = await r.body().catch(() => null)
    if (!body) return
    saved.add(rel)
    const dest = join(OUT, rel === '/' ? 'index.html' : rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, body)
    console.log('saved', rel, body.length + 'B')
  } catch {}
}
page.on('response', save)
// iframe 里的响应也会冒泡到 page.on(response)，无需单独监听 frames

await page.goto('https://www.crazygames.com/game/dig-a-hole-jav', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(15000)
// 点开始游戏触发更多资源加载
for (const txt of ['Play', 'Start', '开玩', '开始']) {
  try { const f = page.frames().find(f => f.url().includes('game-files')); if (f) { await f.getByText(txt, { exact: false }).first().click({ timeout: 2000 }); break } } catch {}
}
await page.waitForTimeout(15000)
// 模拟游戏内操作触发懒加载
const gameFrame = page.frames().find(f => f.url().includes('game-files'))
if (gameFrame) {
  await gameFrame.mouse.click(640, 400).catch(() => {})
  await page.keyboard.press('KeyW').catch(() => {})
  await page.waitForTimeout(10000)
}
await page.waitForTimeout(5000)

// 生成离线启动页：把游戏 iframe 指向本地 index.html
const shell = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>dig-a-hole-jav（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>`
writeFileSync(join(OUT, '_local.html'), shell)

// 收集请求清单
writeFileSync(join(OUT, '_manifest.json'), JSON.stringify([...saved].sort(), null, 2))
console.log('--- done:', saved.size, 'files ---')
await b.close()
