// 站点本地登录捕获 —— 适配宇宙第一工作台（SPA 常驻轮询导致 networkidle 永不满足，
// 不能用技能自带的 login-capture.mjs 的 goto(networkidle)，改为 domcontentloaded + 表单等待）
// 产出与技能脚本一致的 auth.json（storageState），其余流程仍走 uiforge-site-clone skill。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const { createRequire } = await import('node:module')
const req = createRequire(join(process.cwd(), 'package.json'))
const entry = req.resolve('playwright', { paths: [process.cwd(), join(process.cwd(), 'common'), join(process.cwd(), '..', 'common')] })
const pw = await import(pathToFileURL(entry).href)
const chromium = pw.chromium ?? pw.default?.chromium

const creds = JSON.parse(readFileSync('./credentials.json', 'utf8'))
const outPath = process.argv[2] || './auth.json'

const browser = await chromium.launch()
const context = await browser.newContext()
const page = await context.newPage()

await page.goto('https://yuzoudiyigongzuotai.cn/login', { waitUntil: 'domcontentloaded', timeout: 60000 })

// 等 SPA 挂出登录表单（邮箱/密码）
const EMAIL_SEL = 'input[type="email"], input[name="email"], input[placeholder*="example.com"]'
const PWD_SEL = 'input[type="password"]'
await page.waitForSelector(PWD_SEL, { timeout: 30000 })

await page.locator(EMAIL_SEL).first().fill(creds.email)
await page.locator(PWD_SEL).first().fill(creds.password)
await page.locator('#auth-form button[type="submit"]').click()

// 等登录生效：URL 离开 /login 或出现会话 cookie（壳里常驻隐藏密码框，不能用它判断）
await page.waitForTimeout(6000)
const urlNow = page.url()
const sessionCookie = await context.cookies('https://yuzoudiyigongzuotai.cn').then(cs => cs.find(c => c.name.includes('session_token')))
console.log('当前 URL:', urlNow)
console.log('会话 cookie:', sessionCookie ? sessionCookie.name : '(无)')

if (!sessionCookie && urlNow.endsWith('/login')) {
  await browser.close()
  process.exit(2)
}

await context.storageState({ path: outPath })
console.log('storageState 已保存:', outPath)
await browser.close()
