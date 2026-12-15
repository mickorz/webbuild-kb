import { spawn } from 'node:child_process'
const REPO = 'E:/WorkProjects/webbuild-kb'
const gameDir = REPO + '/workspace/game-clone/zseven/bubble-wrap'
const port = 8970
import path from 'node:path'
const { createRequire } = await import('node:module')
const req = createRequire(path.join(REPO, 'package.json'))
const pwPath = req.resolve('playwright', { paths: [process.cwd(), path.join(REPO, 'workspace', 'common'), REPO] })
const pwMod = await import((await import('node:url')).pathToFileURL(pwPath).href)
const chromium = pwMod.chromium ?? (pwMod.default && pwMod.default.chromium)

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' })
await page.waitForTimeout(4000)
// 交互测试：点击画布中心（捏气泡）
await page.mouse.click(640, 400)
await page.waitForTimeout(1500)
await page.mouse.click(600, 380)
await page.waitForTimeout(1000)
const state = await page.evaluate(() => ({
  title: document.title,
  canvas: !!document.querySelector('canvas'),
  hasWebGL: (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('webgl2')) } catch { return false } })(),
  errors: 'errors.length'.length,
}))
const shot = await page.screenshot({ path: 'C:/Users/zhangqi95/ego-shots/bubble-wrap-check.png' })
console.log(JSON.stringify({ state, screenshot: shot }, null, 1))
await browser.close()
process.exit(0)
