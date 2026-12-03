// 批量引擎审计：对 crazygames 热门列表逐个在线识别引擎（同一个浏览器多页并行，避免每个都重开浏览器）
//
// 用法（仓库根目录）:
//   node dev-examples/crazygames-hot/audit-engines.mjs [--concurrency 3] [--wait 15000] [--refresh-hot]
//
// 输出: 控制台表格 + dev-examples/crazygames-hot/hot-engines.json（运行产物，已 gitignore）
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..')
const OUT_JSON = join(HERE, 'hot-engines.json')
const { detect } = await import(pathToFileURL(join(REPO, '.claude/skills/check-engine/scripts/check-engine.mjs')).href)

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const CONCURRENCY = Number(val('--concurrency') || 3)
const MAX_WAIT = Number(val('--wait') || 15000)
const CDN = 'game-files.crazygames.com'

const req = createRequire(join(REPO, 'workspace/common/package.json'))
const pw = await import(pathToFileURL(req.resolve('playwright')).href)
const chromium = pw.chromium ?? pw.default.chromium

// 本地已采集的 slug
const capturedRoot = join(REPO, 'workspace', 'game-clone', 'crazygames')
const captured = new Set(existsSync(capturedRoot) ? readdirSync(capturedRoot, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [])

const browser = await chromium.launch({ headless: true })

// 1) 取热门列表（--refresh-hot 时才重新抓，默认复用上次结果）
let hot = null
if (existsSync(OUT_JSON) && !has('--refresh-hot')) {
  try { hot = JSON.parse(readFileSync(OUT_JSON, 'utf8')).games } catch {}
}
if (!hot) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await page.goto('https://www.crazygames.com/hot', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(8000)
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 2000); await page.waitForTimeout(1500) }
  hot = await page.evaluate(() => {
    const seen = new Map()
    for (const a of document.querySelectorAll('a[href*="/game/"]')) {
      const m = /\/game\/([a-z0-9-]+)/.exec(a.getAttribute('href') || '')
      if (!m) continue
      const title = (a.getAttribute('aria-label') || a.querySelector('img')?.alt || a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)
      if (!seen.has(m[1]) || (!seen.get(m[1]) && title)) seen.set(m[1], title)
    }
    return [...seen.entries()].map(([slug, title]) => ({ slug, title }))
  })
  await page.close()
}
console.log('热门游戏:', hot.length, '| 已采集:', captured.size)

// 2) 未采集的逐个识别（并行，每个任务独立 page）
const targets = hot.filter(g => !captured.has(g.slug))
const results = []
let cursor = 0
async function worker(id) {
  while (cursor < targets.length) {
    const g = targets[cursor++]
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const t0 = Date.now()
    let engine = { id: 'unknown', name: '未知', evidence: [] }
    try {
      await page.goto('https://www.crazygames.com/game/' + g.slug, { waitUntil: 'domcontentloaded', timeout: 60000 })
      const WEAK = new Set(['unknown', 'canvas'])
      while (Date.now() - t0 < MAX_WAIT) {
        await page.waitForTimeout(1500)
        const frame = page.frames().find(f => f.url().includes(CDN))
        if (!frame) continue
        const sig = await frame.evaluate(() => {
          const html = document.documentElement ? document.documentElement.outerHTML.slice(0, 400000) : ''
          let res = []
          try { res = performance.getEntriesByType('resource').map(e => String(e.name)) } catch {}
          return { html, res }
        }).catch(() => null)
        if (!sig) continue
        engine = detect({ files: sig.res.map(u => { try { return new URL(u).pathname } catch { return u } }), texts: [sig.html] })
        if (!WEAK.has(engine.id)) break
      }
    } catch (e) { engine = { id: 'error', name: '探测失败', evidence: [String(e).slice(0, 60)] } }
    await page.close()
    results.push({ ...g, engine, ms: Date.now() - t0 })
    console.log((engine.name + '').padEnd(24), g.slug.padEnd(38), ((Date.now() - t0) / 1000).toFixed(0) + 's')
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)))
await browser.close()

const all = hot.map(g => {
  const r = results.find(x => x.slug === g.slug)
  return r ? { ...g, engine: r.engine } : { ...g, engine: { id: 'captured', name: '已采集', evidence: [] } }
})
writeFileSync(OUT_JSON, JSON.stringify({ generatedAt: new Date().toISOString(), cdn: CDN, games: all }, null, 2))

// 3) 汇总
const byEngine = new Map()
for (const g of all) byEngine.set(g.engine.name, (byEngine.get(g.engine.name) || 0) + 1)
console.log('\n引擎分布:', [...byEngine.entries()].map(([k, v]) => k + '×' + v).join(' | '))
seen()
function seen() {
  const groups = {}
  for (const g of all) (groups[g.engine.id] ||= []).push(g.slug)
  for (const [id, slugs] of Object.entries(groups)) console.log(id.padEnd(16), slugs.join(', '))
}
console.log('\n结果:', OUT_JSON)
