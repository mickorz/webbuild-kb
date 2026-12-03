// 单个游戏的失败诊断：输出 404 路径、外部请求（含发起 frame/资源类型）、控制台错误
// 用法: node dev-examples/crazygames-hot/diagnose.mjs --slug <slug> [--wait 20000] [--headful]
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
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
const slug = val('--slug')
if (!slug) { console.error('需要 --slug'); process.exit(1) }
const WAIT = Number(val('--wait') || 20000)
const dir = join(GAMES, slug)
if (!existsSync(join(dir, 'index.html'))) { console.error('目录缺 index.html:', dir); process.exit(1) }

const req = createRequire(join(REPO, 'workspace/common/package.json'))
const pw = await import(pathToFileURL(req.resolve('playwright')).href)
const browser = await (pw.chromium ?? pw.default.chromium).launch({ headless: !has('--headful') })

const port = 9300 + Math.floor(Math.random() * 300)
const srv = spawn(process.execPath, [SERVE, '--dir', dir, '--port', String(port), '--no-open'], { stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
srv.stdout.on('data', d => { log += String(d) })
srv.stderr.on('data', d => { log += String(d) })
await new Promise(r => setTimeout(r, 1800))

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const external = []
const errs = []
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)) })
page.on('pageerror', e => errs.push('PAGEERR ' + String(e).slice(0, 120)))
page.on('request', r => {
  const u = r.url()
  if (!u.startsWith('http://127.0.0.1:' + port) && !u.startsWith('data:') && !u.startsWith('blob:')) {
    external.push({ url: u.slice(0, 110), type: r.resourceType(), from: (r.frame() && r.frame().url() || '').slice(-40) })
  }
})
try {
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 40000 })
  await page.waitForTimeout(WAIT)
  await page.mouse.click(640, 400).catch(() => {})
  await page.waitForTimeout(3000)
} catch (e) { errs.push('加载失败 ' + String(e).slice(0, 80)) }

const notFound = [...new Set((log.match(/404 (\S+)/g) || []).map(l => l.trim()))]
console.log('== ' + slug)
console.log('404 (' + notFound.length + '):'); notFound.slice(0, 15).forEach(x => console.log('  ' + x))
console.log('外部请求 (' + external.length + '):')
const uniq = [...new Map(external.map(e => [e.url, e])).values()]
uniq.slice(0, 10).forEach(e => console.log('  [' + e.type + '] ' + e.url + '   ← ' + e.from))
console.log('控制台错误 (' + errs.length + '):'); errs.slice(0, 5).forEach(x => console.log('  ' + x))
await browser.close()
srv.kill()
