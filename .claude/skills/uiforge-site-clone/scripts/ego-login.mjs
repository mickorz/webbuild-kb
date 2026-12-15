#!/usr/bin/env node
// 登录站唯一入口：用 ego-browser 开空间 → 交给用户手动登录 → 接管校验登录态 → 关空间。
// 固定规则（项目 CLAUDE.md）：所有浏览器任务一律走 ego-browser，禁止 Playwright 有头浏览器登录。
// 登录态保存在 ego lite profile 内，后续抓取一律 `uiforge-archive.mjs ... --ego`（不需要 auth.json）。
// 旧脚本 login-capture.mjs / manual-login.mjs 已硬拦截（除非显式设 UIFORGE_ALLOW_PLAYWRIGHT_LOGIN=1）。
//
// 用法（在 workspace/<站点>/ 下执行）：
//   node <skill>/scripts/ego-login.mjs --url https://site/     # 步骤1：开空间打开页面，控制权交给用户
//   # ...用户在 ego 窗口里完成登录，回「登录好了」...
//   node <skill>/scripts/ego-login.mjs --finish                # 步骤2：接管 → 校验 → 导出 ls-dump.json → 关空间
//
// 选项：
//   --space <名字>    空间名（默认 <host>-login，不匹配 uiforge-*/ego-capture*，不会被抓取清场关掉）
//   --space-id <id>   --finish 时指定已有的 ego space 编号（比如之前手动开的空间，不读 .ego-login.json）
//   --keep-space      --finish 后保留空间不关闭
//   --no-finish-space 同 --keep-space
//
// 退出码: 0 成功 / 1 参数或 ego-browser 问题 / 2 登录态看起来未生效（仍会写出 dump 供排查）
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const egoCmd = process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

const STATE_FILE = resolve('.ego-login.json')
const EXIT = m => { console.error(m); process.exit(1) }

function runEgo(script) {
  const r = spawnSync(egoCmd, ['nodejs'], { input: script, encoding: 'utf8', maxBuffer: 1 << 26 })
  const out = `${r.stdout || ''}${r.stderr || ''}`
  const line = out.split(/\r?\n/).reverse().find(l => l.includes('EGO_LOGIN_JSON'))
  if (!line) throw new Error('ego-browser 调用失败: ' + (out.trim().slice(0, 600) || `exit ${r.status}`))
  return JSON.parse(line.slice(line.indexOf('EGO_LOGIN_JSON') + 15))
}

if (has('--finish')) {
  // —— 步骤 2：接管空间、导出登录态、关闭空间 ——
  const spaceIdArg = val('--space-id')
  let spaceId
  if (spaceIdArg) spaceId = Number(spaceIdArg) || spaceIdArg
  else if (existsSync(STATE_FILE)) spaceId = JSON.parse(readFileSync(STATE_FILE, 'utf8')).spaceId
  else EXIT('没有找到 .ego-login.json —— 先跑 ego-login.mjs --url <登录页>，或用 --space-id 指定已有 space')
  const P = {
    spaceId,
    lsOut: resolve('ls-dump.json'),
    stateOut: resolve('login-state.json'),
    keep: has('--keep-space') || has('--no-finish-space'),
  }
  const info = runEgo(`
const fs = await import('node:fs/promises')
const P = ${JSON.stringify(P)}
const spaces = await listTaskSpaces()
const entry = spaces.find(s => s.id === P.spaceId)
if (!entry) { console.log('EGO_LOGIN_JSON ' + JSON.stringify({ error: 'space 不存在: ' + P.spaceId })); }
else {
  const task = entry.ownership === 'user' ? await claimTaskSpace(P.spaceId)
    : entry.ownership === 'agentDelegatedToUser' ? await takeOverTaskSpace(P.spaceId)
    : await taskSpace(P.spaceId)
  let page = null
  try {
    const up = task.userPage()
    if (up) page = up.label ? up : await task.adopt(up)
  } catch {}
  if (!page) {
    const tabs = await task.tabs()
    const t = tabs.find(x => x.active) || tabs[0]
    if (t) page = t.label ? task.page(t.label) : await task.adopt(t.page)
  }
  if (!page) {
    const pages = await task.pages()
    page = pages[0] || null
  }
  if (!page) { console.log('EGO_LOGIN_JSON ' + JSON.stringify({ error: '空间里没有可用的 Page' })); }
  else {
    const snap = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      hasPassword: !!document.querySelector('input[type=password]:not([hidden])'),
      ls: Object.fromEntries(Object.entries(localStorage)),
      ss: Object.fromEntries(Object.entries(sessionStorage)),
      cookie: document.cookie,
    }))
    await fs.writeFile(P.lsOut, JSON.stringify(snap.ls, null, 2))
    const state = {
      url: snap.url, title: snap.title, hasPassword: snap.hasPassword,
      cookieNames: snap.cookie ? snap.cookie.split(/;\\s*/).map(c => c.split('=')[0]).filter(Boolean) : [],
      localStorageKeys: Object.keys(snap.ls), sessionStorageKeys: Object.keys(snap.ss),
      savedAt: new Date().toISOString(),
    }
    await fs.writeFile(P.stateOut, JSON.stringify({ ...state, localStorage: snap.ls, sessionStorage: snap.ss, cookie: snap.cookie }, null, 2))
    if (!P.keep) { try { await task.finish({ keep: [] }) } catch {} }
    console.log('EGO_LOGIN_JSON ' + JSON.stringify({ ok: true, kept: P.keep, ...state }))
  }
}
`)
  if (info.error) EXIT('finish 失败: ' + info.error)
  console.log(`已接管 space #${spaceId}：${info.title || '(无标题)'}`)
  console.log(`  当前页: ${info.url}`)
  console.log(`  localStorage 键: ${info.localStorageKeys.length ? info.localStorageKeys.join(', ') : '(空)'} → ls-dump.json`)
  console.log(`  非 HttpOnly cookie: ${info.cookieNames.length ? info.cookieNames.join(', ') : '(无/不可见)'}`)
  if (info.hasPassword) {
    console.warn('[警告] 页面上仍有可见密码框，可能还没登录成功；请确认后在 ego 窗口里重新登录，再跑 --finish。')
    process.exit(2)
  }
  console.log(`登录态已导出（login-state.json / ls-dump.json）；后续抓取用：uiforge-archive.mjs ... --ego`)
  process.exit(0)
}

// —— 步骤 1：开空间 + 打开页面 + 交给用户手动登录 ——
const url = val('--url')
if (!url) EXIT('用法: ego-login.mjs --url <登录页/入口页URL>   或   ego-login.mjs --finish')
let host = 'site'
try { host = new URL(url).host } catch { /* 允许传给浏览器报错 */ }
const baseName = val('--space') || `${host}-login`

const info = runEgo(`
const P = ${JSON.stringify({ url, baseName })}
const spaces = await listTaskSpaces()
let name = P.baseName, n = 1
while (spaces.some(s => (s.name || '') === name)) name = P.baseName + '-' + (++n)
const task = await taskSpace(name)
const pages = await task.pages()
let page = pages[0] || await task.newPage()
await page.goto(P.url, { timeout: 60000 })
await page.waitForTimeout(2000)
const out = { spaceId: task.spaceId, name, page: page.label, url: await page.url(), title: await page.title() }
await task.handOff()
console.log('EGO_LOGIN_JSON ' + JSON.stringify(out))
`)

writeFileSync(STATE_FILE, JSON.stringify(info, null, 2))
console.log(`ego 登录空间已就绪：space #${info.spaceId} "${info.name}" · ${info.title} · ${info.url}`)
console.log('控制权已交给用户：请在 ego 浏览器窗口里完成登录。')
console.log('登录完成后执行：node <skill>/scripts/ego-login.mjs --finish')
