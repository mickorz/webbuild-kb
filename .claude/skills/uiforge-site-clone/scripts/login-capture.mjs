#!/usr/bin/env node
// 登录目标站点并保存 Playwright storageState，供 uiforge-archive --storage-state 使用
//
// 用法（在装有 playwright 依赖的目录下运行，约定 workspace/）:
//   node login-capture.mjs --url <登录后入口页URL> [--credentials credentials.json] [--out auth.json] [--button-text 登录]
//
// 凭据 JSON 格式: { "email": "...", "password": "..." }（gitignored，不入库）
// 退出码: 0 成功 / 1 参数或凭据文件问题 / 2 登录未生效
//
// v1.4（2026-11-29，宇宙第一工作台 better-auth SPA 实战教训，见
// dev-docs/experience/better-auth-spa-login-automation.md）：
//   ① goto 用 domcontentloaded + 等密码框选择器——常驻轮询的 SPA networkidle 永不满足
//   ② 只点「可见」的提交按钮——getByRole(name).first() 会点中壳内隐藏视图里的同名按钮
//   ③ 成功判据 = 会话 cookie 出现 / URL 离开登录路径 / 密码框消失，任一即可——
//      很多 SPA 壳 DOM 常驻隐藏密码框，"密码框消失"单判据会误报失败
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// 固定规则（项目 CLAUDE.md）：浏览器登录一律走 ego-browser，禁止 Playwright 有头浏览器。
// 想跑这个历史脚本必须显式设 UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1，否则直接拦下。
if (process.env.UIFORGE_ALLOW_PLAYWRIGHT_LOGIN !== '1') {
  console.error('已禁用 Playwright 登录（login-capture.mjs）。登录站请改用 ego-browser：')
  console.error('  1) node <skill>/scripts/ego-login.mjs --url <登录页/入口页URL>   # 开 ego 空间交给用户手动登录')
  console.error('  2) node <skill>/scripts/ego-login.mjs --finish                   # 校验登录态并导出 ls-dump.json')
  console.error('  3) 抓取一律加 --ego（登录态在 ego profile，不需要 auth.json）')
  console.error('历史原因确需跑旧脚本：UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1 node ... 并在进度文档说明。')
  process.exit(1)
}

// playwright 解析顺序：cwd → cwd/common → cwd/../common
// 工作区布局：workspace/common/（共享依赖）+ workspace/<站点>/（每站独立，在本目录运行）
async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  const paths = [process.cwd(), join(process.cwd(), 'common'), join(process.cwd(), '..', 'common'), join(process.cwd(), '..', 'workspace', 'common'), join(process.cwd(), '..', '..', 'workspace', 'common')]
  let entry
  try { entry = req.resolve('playwright', { paths }) }
  catch { console.error('找不到 playwright：先在 workspace/common/ 下 npm i -D playwright（版本需匹配本机已缓存的 chromium build，见 clone-flow.md 第 0 步）'); process.exit(3) }
  const m = await import(pathToFileURL(entry).href)
  const chromium = m.chromium ?? (m.default && m.default.chromium)
  if (!chromium) { console.error('无法从 playwright 模块中取到 chromium 导出'); process.exit(3) }
  return chromium
}

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const url = val('--url')
const credPath = val('--credentials') || 'credentials.json'
const outPath = val('--out') || 'auth.json'
const buttonText = val('--button-text')

if (!url) { console.error('缺少 --url（登录后入口页地址）'); process.exit(1) }

let creds
try { creds = JSON.parse(readFileSync(credPath, 'utf8')) }
catch (e) { console.error(`凭据文件不可用: ${credPath}（${e.message}）`); process.exit(1) }
if (!creds.email || !creds.password) { console.error('凭据 JSON 需含 email 与 password 字段'); process.exit(1) }

const EMAIL_SEL = 'input[type="email"], input[name="email"], input[placeholder*="example.com"]'
const PWD_SEL = 'input[type="password"]'
const BTN_PATTERN = buttonText ? new RegExp(buttonText) : /登录|登入|Sign in|Log in/i
const loginPath = (() => { try { return new URL(url).pathname } catch { return '/login' } })()
const isVisible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }

const chromium = await loadChromium()

const browser = await chromium.launch()
const context = await browser.newContext()
const page = await context.newPage()

// ① SPA 常驻轮询，networkidle 永不满足：domcontentloaded + 等表单挂载
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
try {
  await page.waitForSelector(PWD_SEL, { timeout: 30000 })
} catch {
  console.error('30s 内未出现密码输入框：该 URL 可能不是登录页，或表单由特殊控件渲染，需人工确认')
  await browser.close()
  process.exit(2)
}
await page.waitForTimeout(2000) // 再给 SPA 一点挂载/水合时间

const emailBox = page.locator(`${EMAIL_SEL} >> visible=true`).first()
const pwdBox = page.locator(`${PWD_SEL} >> visible=true`).first()
if ((await emailBox.count()) === 0 || (await pwdBox.count()) === 0) {
  console.error('页面上未找到可见的邮箱/密码输入框：可能存在蜜罐隐藏表单，需人工确认选择器')
  await browser.close()
  process.exit(2)
}
await emailBox.fill(creds.email)
await pwdBox.fill(creds.password)

// ② 优先点「密码框所属 form」里的 submit 按钮；点完仍在登录路径则回退到可见的同名文本按钮
let clicked = 'none'
const formLoc = page.locator('form', { has: page.locator(`${PWD_SEL} >> visible=true`) }).first()
const submitInForm = formLoc.locator('button[type="submit"], input[type="submit"]').locator('visible=true').first()
if (await submitInForm.count().catch(() => 0)) {
  await submitInForm.click().catch(() => {})
  clicked = 'form submit'
}
await page.waitForTimeout(1500)
let onLoginPath = true
try { onLoginPath = new URL(page.url()).pathname === loginPath } catch {}
if (clicked === 'none' || onLoginPath) {
  const visibleBtn = page.locator('button, [role="button"], input[type="button"], input[type="submit"]')
    .filter({ hasText: BTN_PATTERN }).locator('visible=true').first()
  if (await visibleBtn.count().catch(() => 0)) {
    await visibleBtn.click().catch(() => {})
    clicked = clicked === 'none' ? 'visible text button' : clicked + ' + text button'
  }
}
if (clicked === 'none') console.error('警告：未找到可点击的提交按钮（form submit 与文本按钮都没命中）')

// ③ 等登录生效：给 better-auth/SPA 重定向与会话写入留足时间
await page.waitForTimeout(6000)
const urlNow = page.url()
const leftLogin = (() => { try { return new URL(urlNow).pathname !== loginPath } catch { return true } })()
const cookies = await context.cookies()
const sessionCookie = cookies.find(c => /session|token|auth/i.test(c.name))
const pwdCount = await page.locator(PWD_SEL).count()

console.log('当前 URL:', urlNow)
console.log('点击方式:', clicked)
console.log('密码框数量(壳常驻隐藏表单时>0属正常):', pwdCount)
console.log('会话 cookie:', sessionCookie ? sessionCookie.name : '(无)')

// 任一成功判据命中即算成功
if (sessionCookie || leftLogin || pwdCount === 0) {
  console.log('登录生效判据:', sessionCookie ? 'session cookie' : leftLogin ? 'URL 离开登录页' : '密码框全部消失')
  await context.storageState({ path: outPath })
  console.log('storageState 已保存:', outPath)
  await browser.close()
} else {
  console.error('登录未生效：检查凭据是否正确、登录按钮文本是否匹配（--button-text 覆盖）；SPA 可能需要站点本地变体脚本（见 clone-flow.md 第 2 步）')
  await browser.close()
  process.exit(2)
}
