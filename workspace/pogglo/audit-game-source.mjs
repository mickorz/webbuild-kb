// 游戏回放来源审计：打开游戏页，触发 iframe 加载，统计每个请求的实际去向
// 分类：本地命中(200) / 本地204清单外(缺资源) / 外部域名(远程加载) / 其它
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('../common/node_modules/playwright')

const games = process.argv.slice(2)
if (!games.length) { console.error('用法: node audit-game-source.mjs <slug1> <slug2> ...'); process.exit(1) }

const browser = await chromium.launch()
const page = await browser.newPage()

for (const slug of games) {
  const reqs = new Map() // url → {type, status, host}
  const page2 = await browser.newPage()
  page2.on('response', async r => {
    try {
      const u = new URL(r.url())
      const e = { status: r.status(), host: u.hostname, type: r.request().resourceType() }
      reqs.set(r.url(), e)
    } catch {}
  })
  await page2.goto(`http://localhost:8787/play/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => console.log('  goto err:', e.message.slice(0, 60)))
  await page2.waitForTimeout(3000)
  // 手动触发惰性 iframe
  await page2.$$eval('iframe', els => els.forEach(el => { if (!el.getAttribute('src') && el.getAttribute('data-src')) el.setAttribute('src', el.getAttribute('data-src')) }))
  await page2.waitForTimeout(8000)
  // 游戏内滚动/点击预热
  const gf = page2.frames().find(f => f.url().includes('/play/'))
  if (gf) {
    await page2.mouse.wheel(0, 200).catch(() => {})
    await page2.waitForTimeout(4000)
  }
  // 统计
  let local200 = 0, local204 = 0, localErr = 0
  const external = new Map()
  for (const [url, e] of reqs) {
    if (e.host === 'localhost' || e.host === '127.0.0.1') {
      if (e.status === 204) local204++
      else if (e.status >= 400) localErr++
      else local200++
    } else if (e.host !== 'pogglo.com' && !e.host.includes('google') && !e.host.includes('doubleclick') && !e.host.includes('adtrafficquality') && e.type !== 'favicon') {
      external.set(e.host, (external.get(e.host) || 0) + 1)
    }
  }
  console.log(`[${slug}] 游戏frame=${gf ? '已加载' : '未加载'} | 本地200=${local200} 本地204缺=${local204} 本地4xx=${localErr} | 外部: ${[...external].map(([h, c]) => h + '×' + c).join(', ') || '无'}`)
  if (local204 > 0) {
    const missing = [...reqs].filter(([u, e]) => (e.host === 'localhost') && e.status === 204).slice(0, 6)
    missing.forEach(([u]) => console.log('    204:', u.slice(21, 110)))
  }
  await page2.close()
}
await browser.close()
