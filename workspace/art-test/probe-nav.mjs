// 探测 art-test SPA 的导航结构：登录态打开站点，dump 可见导航项与 URL 变化
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('../common/node_modules/playwright')

const state = JSON.parse(readFileSync('./auth.json', 'utf8'))
const browser = await chromium.launch()
const ctx = await browser.newContext({ storageState: state, viewport: { width: 1600, height: 950 } })
const page = await ctx.newPage()
const apiCalls = []
page.on('request', r => { if (r.url().includes('/art-test/api/')) apiCalls.push(r.method() + ' ' + r.url().replace('https://external.xk-devops.com/art-test/api', '')) })

await page.goto('https://external.xk-devops.com/art-test/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(6000)
console.log('URL:', page.url())

// dump 导航项（侧边栏/顶栏）文本
const navItems = await page.$$eval('a[href], button, [role=tab], [class*=nav] *, [class*=menu] *', els =>
  [...new Set(els.map(e => (e.getAttribute('aria-label') || e.textContent || '').trim()).filter(t => t && t.length < 20 && !/[0-9]{4,}/.test(t)))].slice(0, 80))
console.log('可见导航项:', JSON.stringify(navItems, null, 0))
console.log('初始 API 调用:', apiCalls.length)
await page.screenshot({ path: 'probe-home.png', fullPage: false })
await browser.close()
