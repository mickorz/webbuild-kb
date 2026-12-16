#!/usr/bin/env node
// 人工登录模式：有头浏览器打开登录页，用户自己填凭据（含短信验证码/扫码/滑块），
// 登录成功后由 agent 创建触发文件，脚本保存 storageState 为 auth.json。
//
// 适用场景（login-capture.mjs 自动化失败时）：
//   - 登录只支持短信验证码 / 微信扫码 / 滑块验证，无密码表单
//   - 前端把账号格式写死（如只接受手机号/邮箱），用户给的用户名无法通过客户端校验
//   - 多步登录（先注册再登录、绑定手机等）
//
// 用法（在 workspace/<站点>/ 下运行，playwright 从 cwd/../common 解析）:
//   node <skill>/scripts/manual-login.mjs --url https://site/login [--out auth.json] \
//     [--profile ./chrome-profile] [--trigger save-state.txt] [--timeout 40]
//
// 流程：
//   1. 打开有头 Chromium（persistent context，profile 目录 gitignored），导航到 --url
//   2. 打印 READY，agent 提示用户手动登录
//   3. 用户说登录完成后，agent 执行 touch save-state.txt（或删掉触发文件不重建=窗口关闭时保存）
//   4. 脚本保存 storageState → --out，同时把 localStorage 全量导出到 ls-dump.json（注入登录态种子用）
//   5. 打印 cookie 名单与打开的页面 URL，退出码 0；超时退出码 2
//
// 退出码: 0 成功 / 1 参数或 playwright 问题 / 2 超时未保存
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// 固定规则（项目 CLAUDE.md）：浏览器登录一律走 ego-browser，禁止 Playwright 有头浏览器。
// 想跑这个历史脚本必须显式设 UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1，否则直接拦下。
if (process.env.UIFORGE_ALLOW_PLAYWRIGHT_LOGIN !== '1') {
  console.error('已禁用 Playwright 登录（manual-login.mjs）。登录站请改用 ego-browser：')
  console.error('  1) node <skill>/scripts/ego-login.mjs --url <登录页/入口页URL>   # 开 ego 空间交给用户手动登录')
  console.error('  2) node <skill>/scripts/ego-login.mjs --finish                   # 校验登录态并导出 ls-dump.json')
  console.error('  3) 抓取一律加 --ego（登录态在 ego profile，不需要 auth.json）')
  console.error('历史原因确需跑旧脚本：UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1 node ... 并在进度文档说明。')
  process.exit(1)
}

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const url = val('--url')
const outPath = val('--out') || 'auth.json'
const profileDir = val('--profile') || './chrome-profile'
const trigger = val('--trigger') || 'save-state.txt'
const timeoutMin = Number(val('--timeout') || 40)

if (!url) { console.error('缺少 --url（登录页地址）'); process.exit(1) }

// playwright 解析顺序：cwd → cwd/common → cwd/../common（workspace 布局）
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

let ctx
try {
  ctx = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1360, height: 900 },
    args: ['--disable-blink-features=AutomationControlled'],
  })
} catch (e) {
  console.error(`启动浏览器失败（profile 目录可能被占用）: ${e.message}`)
  process.exit(1)
}

const page = ctx.pages()[0] || await ctx.newPage()
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
console.log(`READY 浏览器已打开 ${url} —— 请手动完成登录/注册，登录成功后告知 agent`)

let saved = false
const save = async why => {
  if (saved) return
  saved = true
  try {
    await ctx.storageState({ path: outPath })
    // localStorage 全量导出：回放白屏时做登录态种子（inject-auth-seed.mjs）可以直接用
    for (const p of ctx.pages()) {
      try {
        const ls = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
        if (Object.keys(ls).length) { writeFileSync('ls-dump.json', JSON.stringify(ls, null, 2)); break }
      } catch { /* 页面可能是 about:blank 或跨域受限 */ }
    }
  } catch (e) {
    console.error(`保存 storageState 失败: ${e.message}`)
    process.exit(1)
  }
  const cookies = (await ctx.cookies()).map(c => c.name)
  console.log(`SAVED (${why}) → ${outPath}`)
  console.log(`COOKIES=${cookies.join(',')}`)
  console.log(`PAGES=${ctx.pages().map(p => p.url()).join(' | ')}`)
  if (existsSync('ls-dump.json')) {
    const ls = JSON.parse(readFileSync('ls-dump.json', 'utf8'))
    console.log(`LOCALSTORAGE_KEYS=${Object.keys(ls).join(',')}`)
  }
  await ctx.close()
  process.exit(0)
}

ctx.on('close', () => save('窗口关闭'))

const deadline = Date.now() + timeoutMin * 60 * 1000
while (Date.now() < deadline) {
  if (existsSync(trigger)) await save(`触发文件 ${trigger}`)
  await new Promise(r => setTimeout(r, 1500))
}
console.log(`超时 ${timeoutMin} 分钟未收到触发信号，未保存。重新运行即可（profile 已保留登录态）`)
await ctx.close()
process.exit(2)
