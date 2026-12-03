// 批量离线验证：对 workspace/game-clone/crazygames/* 逐个起静态服务 + 浏览器加载，检查
//   1 服务端 404 数   2 iframe 内 canvas 数   3 是否有外部请求   4 控制台错误
// 用法（仓库根目录）: node dev-examples/crazygames-hot/verify-all.mjs [--only slug1,slug2] [--wait 12000]
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { readdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..')
const GAMES = join(REPO, 'workspace', 'game-clone', 'crazygames')
const SERVE = join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs')
const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const WAIT = Number(val('--wait') || 8000)          // 默认 8s：小游戏够用，Unity 可单独调大
const CONCURRENCY = Number(val('--concurrency') || 3)
const REPORT = join(HERE, 'verify-report.json')
const ONLY_FAILED = has('--failed-only')
const only = val('--only') ? val('--only').split(',') : null
const req = createRequire(join(REPO, 'workspace/common/package.json'))
const pw = await import(pathToFileURL(req.resolve('playwright')).href)
const browser = await (pw.chromium ?? pw.default.chromium).launch()
let slugs = (only || readdirSync(GAMES, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
  .filter(s => existsSync(join(GAMES, s, 'index.html')))
// --failed-only：只重验上次失败项（省掉大部分时间）
if (ONLY_FAILED && existsSync(REPORT)) {
  const prev = JSON.parse(readFileSync(REPORT, 'utf8'))
  const failed = new Set((prev.rows || []).filter(r => !r.pass).map(r => r.slug))
  slugs = slugs.filter(s => failed.has(s))
  console.log('只重验上次失败项:', slugs.length)
}
let ok = 0
const rows = []
let cursor = 0
async function worker() {
  while (cursor < slugs.length) {
  const idx = cursor++
  const slug = slugs[idx]
  const port = 9100 + idx
  const dir = join(GAMES, slug)
  const srv = spawn(process.execPath, [SERVE, '--dir', dir, '--port', String(port), '--no-open'], { stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  srv.stdout.on('data', d => { log += String(d) })
  srv.stderr.on('data', d => { log += String(d) })
  await new Promise(r => setTimeout(r, 1800))
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errs = [], ext = []
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 70)) })
  page.on('request', r => {
    const u = r.url()
    if (!u.startsWith('http://127.0.0.1:' + port) && !u.startsWith('data:') && !u.startsWith('blob:')) ext.push(u.slice(0, 46))
  })
  let canvas = 0
  try {
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(WAIT)
    await page.mouse.click(640, 400).catch(() => {})
    await page.waitForTimeout(2000)
    canvas = await page.frameLocator('iframe').first().locator('canvas').count().catch(() => 0)
  } catch (e) { errs.push('加载失败:' + String(e).slice(0, 50)) }
  const notFound = (log.match(/^ {2}404/gm) || []).length
  const pass = notFound === 0 && canvas > 0 && ext.length === 0
  if (pass) ok++
  rows.push({ slug, canvas, notFound, ext: ext.length, err: errs[0] || '' , pass })
  console.log((pass ? '✅' : '⚠️'), slug.padEnd(32), 'canvas=' + canvas, '404=' + notFound, '外部=' + ext.length, rows[rows.length - 1].err.slice(0, 40))
  await page.close()
  srv.kill()
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
await browser.close()
writeFileSync(REPORT, JSON.stringify({ generatedAt: new Date().toISOString(), wait: WAIT, rows }, null, 2))
console.log('\n通过 ' + ok + '/' + rows.length + ' （明细: ' + REPORT + '；重验失败项加 --failed-only）')
