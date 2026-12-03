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
// 已知不可离线化的外网（游戏内实时多人后端），命中白名单不算失败但仍会打印
// 已知无法离线化的外网：多人实时后端、支付、监控、以及游戏内部动态拉取的平台 SDK
// （SDK 本体已随归档落盘，游戏对它的失败是容忍的）
const ALLOW = (val('--allow-external') || 'colyseus.dev,xsolla.com,sentry.io,sdk.crazygames.com,fonts.googleapis.com,fonts.gstatic.com,mc.yandex.ru,mc.yandex.com,images.crazygames.com').split(',').map(x => x.trim()).filter(Boolean)
const HEADFUL = has('--headful')
const REPORT = join(HERE, 'verify-report.json')
const ONLY_FAILED = has('--failed-only')
const only = val('--only') ? val('--only').split(',') : null
const req = createRequire(join(REPO, 'workspace/common/package.json'))
const pw = await import(pathToFileURL(req.resolve('playwright')).href)
const browser = await (pw.chromium ?? pw.default.chromium).launch({ headless: !HEADFUL })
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
  let textLen = 0
  try {
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(WAIT)
    await page.mouse.click(640, 400).catch(() => {})
    await page.waitForTimeout(2000)
    canvas = await page.frameLocator('iframe').first().locator('canvas').count().catch(() => 0)
    // DOM 型游戏（非 canvas）没有画布，用可见文本判断「确实渲染了内容」
    textLen = await page.frameLocator('iframe').first().locator('body').innerText().then(t => t.trim().length).catch(() => 0)
  } catch (e) { errs.push('加载失败:' + String(e).slice(0, 50)) }
  const notFound = (log.match(/^ {2}404/gm) || []).length
  const badExt = ext.filter(u => !ALLOW.some(a => u.includes(a)))
  const rendered = canvas > 0 || textLen > 30   // canvas 游戏 或 DOM 游戏
  const pass = notFound === 0 && rendered && badExt.length === 0
  if (pass) ok++
  rows.push({ slug, canvas, textLen, notFound, ext: ext.length, err: errs[0] || '' , pass })
  console.log((pass ? '✅' : '⚠️'), slug.padEnd(32), 'canvas=' + canvas + '/text=' + textLen, '404=' + notFound, '外部=' + badExt.length + (ext.length !== badExt.length ? '(允' + (ext.length - badExt.length) + ')' : ''), rows[rows.length - 1].err.slice(0, 34))
  await page.close()
  srv.kill()
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
await browser.close()
writeFileSync(REPORT, JSON.stringify({ generatedAt: new Date().toISOString(), wait: WAIT, rows }, null, 2))
console.log('\n通过 ' + ok + '/' + rows.length + ' （明细: ' + REPORT + '；重验失败项加 --failed-only）')
