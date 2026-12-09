// 逐个点击主视图导航，记录 URL 变化与新增 API 调用
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('../common/node_modules/playwright')

const state = JSON.parse(readFileSync('./auth.json', 'utf8'))
const browser = await chromium.launch()
const ctx = await browser.newContext({ storageState: state, viewport: { width: 1600, height: 950 } })
const page = await ctx.newPage()
const calls = new Set()
page.on('request', r => { if (r.url().includes('/art-test/api/')) calls.add(r.method() + ' ' + r.url().replace('https://external.xk-devops.com/art-test/api', '').split('?')[0]) })

await page.goto('https://external.xk-devops.com/art-test/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(5000)
const baseUrl = page.url()
const baseCalls = calls.size
console.log('初始 URL:', baseUrl, '| API:', baseCalls)

for (const label of ['AI 工具', '资产管理', '视频生成', '模型管理', '首页']) {
  const before = calls.size
  try {
    const el = page.getByText(label, { exact: true }).first()
    await el.click({ timeout: 8000 })
  } catch (e) { console.log(`[${label}] 点击失败: ${e.message.slice(0, 50)}`); continue }
  await page.waitForTimeout(4000)
  console.log(`[${label}] URL=${page.url() === baseUrl ? '未变(=单页)' : page.url()} | 新增 API ${calls.size - before} 条`)
}

console.log('\n=== 全部 API 端点 ===')
;[...calls].sort().forEach(c => console.log(' ', c))
await browser.close()
