// pogglo 回放冒烟验证：渲染 + 控制台 + 游戏页 + iframe 游戏 + 交互
// 用法: node verify-replay.mjs（playwright 从 ../common 解析）
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('../common/node_modules/playwright')

const BASE = 'http://localhost:8787'
const errors = []
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 120)))
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 120)) })

// 1. 首页渲染
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(4000)
const title = await page.title()
const bodyLen = (await page.textContent('body'))?.length || 0
const cards = await page.locator('a[href*="/cccrayfish/2048/"]').count()
console.log(`[首页] title="${title}" bodyLen=${bodyLen} 2048卡片=${cards > 0 ? '有' : '无'}`)

// 2. 点击游戏卡片 → 游戏页
await page.click('a[href*="/cccrayfish/2048/"]')
await page.waitForTimeout(4000)
const gameTitle = await page.title()
const gameUrl = page.url()
const iframeCount = await page.locator('iframe#frame, iframe[src*="pogglo.net"]').count()
let iframeLoaded = false, tileCount = 0
if (iframeCount > 0) {
  const frameEl = await page.$('iframe#frame, iframe[src*="pogglo.net"]')
  const frame = await frameEl.contentFrame()
  if (frame) {
    try { await frame.waitForSelector('.tile, .game-container', { timeout: 8000 }); iframeLoaded = true } catch {}
    tileCount = await frame.locator('.tile').count()
  }
}
console.log(`[游戏页] url="${gameUrl}" title="${gameTitle}" iframe=${iframeCount > 0 ? '有' : '无'} 游戏加载=${iframeLoaded ? '是' : '否'} tile数=${tileCount}`)

// 3. 游戏内交互：按方向键 → tile 状态变化
let moved = false
if (iframeLoaded) {
  const frameEl = await page.$('iframe#frame, iframe[src*="pogglo.net"]')
  const frame = await frameEl.contentFrame()
  const before = await frame.locator('.tile').count()
  await frame.press('.game-container, body', 'ArrowDown')
  await page.waitForTimeout(800)
  await frame.press('.game-container, body', 'ArrowLeft')
  await page.waitForTimeout(800)
  const after = await frame.locator('.tile').count()
  const score = await frame.locator('.score-container').textContent().catch(() => '')
  moved = true
  console.log(`[游戏交互] 按方向键后 tile ${before}→${after} score="${(score || '').trim()}"`)
}

// 4. 返回首页点分类导航
await page.goto(BASE + '/c/puzzle/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(3000)
const catLen = (await page.textContent('body'))?.length || 0
console.log(`[分类页] /c/puzzle/ bodyLen=${catLen}`)

const blocking = errors.filter(e => !/net::|Failed to load resource|204|favicon/i.test(e))
console.log(`[控制台] 错误 ${errors.length} 条（阻塞级 ${blocking.length} 条）`)
blocking.slice(0, 5).forEach(e => console.log('  ' + e))
await page.screenshot({ path: 'replay-final.png', fullPage: false })
console.log('截图: replay-final.png')
await browser.close()
