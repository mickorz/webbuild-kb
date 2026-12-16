#!/usr/bin/env node
// 采集前先枚举站内路由：用登录态打开给定入口页，抓所有站内链接（含 hover 展开的菜单），
// 去重后输出 URL 列表，直接喂给 capture-all.mjs 的 --url。
// 目的：避免「只抓了入口页 → 其它路由回放时 204 空白」（错例：只抓 /create，其它工具页全白）。
//
// 用法（在 workspace/<站点>/ 下，需已有 auth.json；公开站去掉 --state）:
//   node <skill>/scripts/collect-site-urls.mjs --start https://site/ --start https://site/app \
//     [--state auth.json] [--hover 全部工具 --hover 解决方案] [--out urls.txt]
//
// 退出码: 0 成功 / 1 参数或 playwright 问题
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const argv = process.argv.slice(2)
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const starts = vals('--start')
const hovers = vals('--hover')
const state = val('--state')
const out = val('--out') || 'urls.txt'
if (!starts.length) { console.error('至少给一个 --start <URL>'); process.exit(1) }

async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  const paths = [process.cwd(), join(process.cwd(), 'common'), join(process.cwd(), '..', 'common'), join(process.cwd(), '..', 'workspace', 'common'), join(process.cwd(), '..', '..', 'workspace', 'common')]
  let entry
  try { entry = req.resolve('playwright', { paths }) }
  catch { console.error('找不到 playwright：先在 workspace/common/ 下 npm i -D playwright'); process.exit(1) }
  const m = await import(pathToFileURL(entry).href)
  const chromium = m.chromium ?? (m.default && m.default.chromium)
  if (!chromium) { console.error('无法从 playwright 模块取到 chromium 导出'); process.exit(1) }
  return chromium
}

const chromium = await loadChromium()
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...(state ? { storageState: state } : {}) })
const page = await ctx.newPage()

const found = new Set()
let host = ''
const grab = async () => {
  const hrefs = await page.$$eval('a[href]', as => as.map(a => a.getAttribute('href')))
  for (const h of hrefs) {
    if (!h || h.startsWith('#') || h.startsWith('javascript:') || h.startsWith('mailto:')) continue
    let u
    try { u = new URL(h, page.url()) } catch { continue }
    if (u.host !== host) continue
    // 跳过资源与文档类链接，只保留站内页面路由
    if (/\.(html|php|xml|txt|png|jpe?g|webp|svg|ico|css|js|pdf)$/i.test(u.pathname) && u.pathname !== '/') continue
    found.add(u.origin + u.pathname)
  }
}

for (const start of starts) {
  await page.goto(start, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(5000)
  host = new URL(page.url()).host
  await grab()
  for (const label of hovers) {
    try {
      await page.getByText(label, { exact: true }).first().hover({ timeout: 3000 })
      await page.waitForTimeout(1500)
      await grab()
    } catch { /* 该站没有这个菜单项 */ }
  }
}
await b.close()

const urls = [...found].sort()
writeFileSync(out, urls.join('\n') + '\n')
console.log(`已写入 ${out}（${urls.length} 个站内路由，host=${host}）`)
console.log(urls.join('\n'))
