#!/usr/bin/env node
// 回放体检：把归档里所有 HTML 路由在真实浏览器（ego-lite）里逐条打开，检测「看着有页面、其实坏了」的情况。
//
// 为什么需要：回放服务器对缺路由返 204/599、静态 chunk 录成 HTML、数据接口未采集、tab 变体没抓……
// 这些都不会让 curl 报错（HTTP 200），只有真打开页面看正文和错误态才发现。手工抽查永远漏。
//
// 用法（在 workspace/<站点>/ 下执行，回放需已起）：
//   node <skill>/scripts/verify-replay.mjs --archive ./archive-<站点> [--base https://<站点>.localhost]
//     [--limit N] [--filter 子串] [--wait 4500] [--min 200] [--report ./replay-report.md]
//
// 检测项（任一命中即 FAIL）：
//   http-miss    文档请求未命中（599/204）
//   error-ui     页面出现错误态文案（Something went wrong / couldn't load / 404 Page not found …）
//   miss-json    页面正文就是回放服务器的未命中 JSON（整页变一屏 JSON）
//   thin         正文过短（默认 < 200 字，空壳页）
//   sub-miss     子资源/接口出现 599 / ambiguous-replay 响应（数量记入报告，单独 WARN）
//
// 退出码: 0 全部通过 / 1 参数或环境问题 / 2 有 FAIL
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve, basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url))

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const archive = resolve(val('--archive') || './archive')
if (!existsSync(join(archive, 'index.json'))) { console.error(`归档不存在或缺 index.json: ${archive}`); process.exit(1) }

const site = basename(archive).replace(/^archive-/, '')
const base = (val('--base') || `https://${site}.localhost`).replace(/\/$/, '')
const wait = Number(val('--wait') || 4500)
const minLen = Number(val('--min') || 200)
const limit = Number(val('--limit') || 0)
const filter = val('--filter')
const reportPath = resolve(val('--report') || './replay-report.md')
const egoCmd = process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const routes = []
const seen = new Set()
for (const e of idx.entries || []) {
  if (!(e.ct || '').includes('html') || !e.url) continue
  let u
  try { u = new URL(e.url) } catch { continue }
  const key = u.pathname + (u.search || '')
  if (seen.has(key)) continue
  seen.add(key)
  routes.push(key)
}
let list = filter ? routes.filter(r => r.includes(filter)) : routes
if (limit) list = list.slice(0, limit)
list.sort()
if (!list.length) { console.error('没有可测的 HTML 路由（加 --filter 试试）'); process.exit(1) }

console.log(`verify-replay: ${list.length} 条路由 → ${base}（每条等 ${wait}ms，实测约 ${(wait + 800) / 1000}s/页）`)

const egoScript = `
const task = await taskSpace("verify-replay " + Date.now())
const page = (await task.pages())[0] || await task.newPage()
const ROUTES = ${JSON.stringify(list)}
const BASE = ${JSON.stringify(base)}
const WAIT = ${wait}
const MIN = ${minLen}
const ERR_RE = /Something went wrong|couldn't load|could not load|unmatched-replay-request|ambiguous-replay-variant|404\\s*(\\||·)?\\s*(Page not found|Not found)|Page not found|This page ran into a problem/i
const out = []
for (const r of ROUTES) {
  await page.cdp("Network.enable", {}).catch(() => null)
  await page.events().catch(() => null)
  let navErr = null
  const resp = await page.goto(BASE + r, { timeout: 45000 }).catch(e => { navErr = String(e.message || e); return null })
  await new Promise(res => setTimeout(res, WAIT))
  const info = await page.evaluate(() => {
    const t = document.body ? document.body.innerText : ""
    return { url: location.pathname + location.search, len: t.length, title: document.title, text: t.slice(0, 400), canvas: document.querySelectorAll("canvas").length, imgs: document.querySelectorAll("img").length }
  }).catch(() => ({ url: "", len: 0, title: "", text: "" }))
  const evs = await page.events().catch(() => [])
  const reqs = new Map()
  for (const e of evs || []) {
    if (e.method === "Network.requestWillBeSent") reqs.set(e.params.requestId, { url: e.params.request.url, status: null })
    if (e.method === "Network.responseReceived") { const v = reqs.get(e.params.requestId); if (v) v.status = e.params.response.status }
  }
  const NOISE = ["cdn-cgi/rum", "/api/ev", "analytics.", "vibefriends.com", "/favicon"]
  const misses = [...reqs.values()]
    .filter(x => x.status === 599 && !NOISE.some(n => x.url.includes(n)))
    .map(x => x.status + " " + x.url.replace(BASE, "").slice(0, 120))
  const problems = []
  const docKey = BASE + r
  const docAlt = docKey.endsWith('/') ? docKey.slice(0, -1) : docKey + '/'
  const docResp = [...reqs.values()].find(x => x.url === docKey || x.url === docAlt)
  const status = docResp && typeof docResp.status === 'number' ? docResp.status : null
  if (navErr) problems.push("nav-error: " + navErr.slice(0, 80))
  if (status === 599 || status === 204) problems.push("http-miss(" + status + ")")
  if (/unmatched-replay-request|ambiguous-replay-variant/.test(info.text)) problems.push("miss-json")
  else if (ERR_RE.test(info.text)) problems.push("error-ui")
  // canvas 类应用（3D 工具/游戏）文字天然很少，不算空壳
  // 图片画廊类页面（看图为主、文字很少）不算空壳：有 >=20 张 img 就放过
  if (info.len < MIN && problems.length === 0 && !info.canvas && (info.imgs || 0) < 20) problems.push("thin(" + info.len + ")")
  if (info.url && info.url !== r && !info.url.startsWith(r.split("?")[0])) problems.push("redirected(" + info.url.slice(0, 60) + ")")
  out.push({ route: r, status, len: info.len, title: info.title.slice(0, 60), problems, misses: misses.slice(0, 5), head: info.text.replace(/\\n+/g, " | ").slice(0, 160) })
}
console.log("EGO_RESULT " + JSON.stringify(out))
await task.finish({ keep: [] })
`

const run = spawnSync(egoCmd, ['nodejs'], { input: egoScript, encoding: 'utf8', maxBuffer: 1 << 28 })
if (process.env.VERIFY_DEBUG) writeFileSync('./verify-script.tmp.mjs', egoScript)
const raw = `${run.stdout || ''}${run.stderr || ''}`
const line = raw.split(/\r?\n/).find(l => l.includes('EGO_RESULT'))
if (!line) {
  console.error('ego 执行失败：')
  console.error(raw.trim().slice(0, 1200) || `exit ${run.status}`)
  process.exit(1)
}
const results = JSON.parse(line.slice(line.indexOf('EGO_RESULT') + 11))
const fails = results.filter(r => r.problems.some(p => !p.startsWith('sub-miss')))
const warned = results.filter(r => r.misses.length && !fails.includes(r))

const rows = results.map(r => {
  const st = r.problems.length
    ? r.problems.join(', ')
    : (r.misses.length ? 'warn: ' + r.misses.slice(0, 3).map(m => '`' + m + '`').join('<br>') + (r.misses.length > 3 ? ` (+${r.misses.length - 3})` : '') : 'ok')
  return `| \`${r.route}\` | ${r.status ?? '-'} | ${r.len} | ${r.problems.length ? '**FAIL**' : r.misses.length ? 'WARN' : 'ok'} | ${st} |`
})
const md = [
  `# 回放体检报告 — ${site}`,
  '',
  `- 生成时间：${new Date().toISOString()}`,
  `- 归档：\`${archive}\``,
  `- 回放域名：${base}`,
  `- 路由数：${results.length}（FAIL ${fails.length} / WARN ${warned.length} / ok ${results.length - fails.length - warned.length}）`,
  '',
  '## 结论',
  fails.length ? `**${fails.length} 条路由有问题**，见下表 FAIL 行。` : '全部路由渲染正常。',
  '',
  '## 明细',
  '',
  '| 路由 | HTTP | 正文字数 | 结果 | 说明 |',
  '|---|---|---|---|---|',
  ...rows,
  '',
  '## 判据说明',
  '',
  '- `http-miss`：文档请求被回放服务器拒（599 未命中 / 204 清单外）',
  '- `miss-json`：整页变成 `unmatched-replay-request` / `ambiguous-replay-variant` 的 JSON',
  '- `error-ui`：页面错误态（Something went wrong / couldn\'t load / Page not found …）',
  '- `thin`：正文 < 阈值（空壳页，通常说明静态 chunk 或数据接口坏了）',
  '- `redirected`：实际落点不是请求的路由（登录态/重定向异常）',
  '- `warn`：页面正常，但加载过程中有 599/204 子请求（多是遥测；业务接口要补采）',
].join('\n')
writeFileSync(reportPath, md)

for (const r of fails) console.log(`  FAIL  ${r.route}  (${r.problems.join(', ')})`)
for (const r of warned.slice(0, 8)) console.log(`  warn  ${r.route}  ${r.misses.length} 条未命中子请求`)
console.log(`\n体检完成：${results.length} 条路由，FAIL ${fails.length}，WARN ${warned.length} → 报告 ${reportPath}`)

// 体检结果自动回写站点状态库（preview/sites.db），避免手动 sync 忘跟
if (!process.env.SKIP_STATE_SYNC) {
  try {
    const st = spawnSync(process.execPath, [join(HERE, '..', '..', '..', '..', 'preview', 'state.mjs'), 'sync'], { encoding: 'utf8', windowsHide: true })
    if (st.stdout) process.stdout.write('  ' + st.stdout.trim() + '\n')
  } catch {}
}

process.exit(fails.length ? 2 : 0)
