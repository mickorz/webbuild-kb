import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'

const ROOT = 'E:/WorkProjects/webbuild-kb'
const req = createRequire(new URL('file:///E:/WorkProjects/webbuild-kb/workspace/common/package.json').href)
const pw = await import(pathToFileURL(req.resolve('playwright')).href)
const browser = await (pw.chromium ?? pw.default.chromium).launch()

const targets = [['zero-gravity-battleground', 8971], ['fashion-shop-tycoon', 8972]]
for (const [slug, port] of targets) {
  const dir = ROOT + '/workspace/game-clone/crazygames/' + slug
  const srv = spawn(process.execPath, [ROOT + '/.claude/skills/game-clone/scripts/common/serve-game.mjs', '--dir', dir, '--port', String(port), '--no-open'], { stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  srv.stdout.on('data', d => { log += String(d) })
  srv.stderr.on('data', d => { log += String(d) })
  await new Promise(r => setTimeout(r, 2500))
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errs = []
  const ext = []
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 80)) })
  page.on('request', r => {
    const u = r.url()
    if (!u.startsWith('http://127.0.0.1:' + port) && !u.startsWith('data:') && !u.startsWith('blob:')) ext.push(u.slice(0, 40))
  })
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(40000)
  await page.mouse.click(640, 400)
  await page.waitForTimeout(3000)
  await page.screenshot({ path: '/tmp/v-' + slug + '.png' })
  const canvas = await page.frameLocator('iframe').first().locator('canvas').count().catch(() => 0)
  const notFound = (log.match(/^ {2}404/gm) || []).length
  console.log(slug.padEnd(28), 'canvas=' + canvas, '404=' + notFound, '外部=' + (ext.length ? ext[0] : '0'), '错误=' + (errs[0] || '无'))
  await page.close()
  srv.kill()
}
await browser.close()
