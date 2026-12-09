#!/usr/bin/env node
// 路由覆盖率自查：解析归档里所有 HTML 的站内链接，报告「没被抓到」的路由。
// 用途：站点是静态多路由（Astro/Marketing 页 + SPA 工作台）时，capture-all 只覆盖你列的 URL，
// 页面里其它链接在回放时一律 204 空白 —— 用户看到的就是「这些链接没复刻」。
//
// 用法（在 workspace/<站点>/ 下）:
//   node <skill>/scripts/audit-route-coverage.mjs --archive ./archive-<站点> [--host picwish.cn] [--json]
//
// 退出码: 0 无缺口 / 2 有缺口（把列出的 URL 追加进 urls.txt 再跑一次 capture-all）
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const archive = val('--archive') || './archive'
const filesDir = join(archive, 'files')
const asJson = argv.includes('--json')

const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const host = val('--host') || (() => { try { return new URL(idx.origin).host } catch { return null } })()
if (!host) { console.error('无法确定站点域名，请用 --host 指定'); process.exit(1) }

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
const siteDir = join(filesDir, host)
let htmls = []
try { htmls = walk(siteDir).filter(f => f.endsWith('.html')) }
catch { console.error(`归档里没有 ${host} 的 HTML 目录: ${siteDir}`); process.exit(1) }

// 归档文件 → 可命中的路由集合：/x.html 与 /x 等价（serve 的 byPath 兑底两种都认），首页为 /
const formsOf = r => {
  if (r === 'index.html') return ['/', '/index.html']
  // 目录式布局 <path>/index.html → 对应路由 <path> 与 <path>/（站点链接多为尾斜杠形式）
  if (r.endsWith('/index.html')) {
    const dir = r.slice(0, -'/index.html'.length)
    return ['/' + dir, '/' + dir + '/', '/' + r]
  }
  return ['/' + r.replace(/\.html$/, ''), '/' + r]
}
const captured = new Set()
// index.json 的 entry pathname 是权威路由（文件名可能被消毒：%XX→_XX、内容后缀改名）
try {
  const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
  for (const e of idx.entries) {
    try {
      const u = new URL(e.url)
      if (u.hostname === host) captured.add(u.pathname)
    } catch {}
  }
} catch {}
for (const f of htmls) for (const x of formsOf(relative(siteDir, f).split('\\').join('/'))) captured.add(x)
const missing = new Map()

for (const f of htmls) {
  const src = readFileSync(f, 'utf8')
  const re = /href="([^"]+)"/g
  let m
  while ((m = re.exec(src))) {
    const h = m[1]
    if (!h || h.startsWith('#') || h.startsWith('javascript:') || h.startsWith('mailto:')) continue
    let u
    try { u = new URL(h, `https://${host}/` + relative(siteDir, f).split('\\').join('/')) } catch { continue }
    if (u.host !== host) continue
    if (/\.(php|xml|txt|css|js|pdf|png|jpe?g|webp|svg|ico)$/i.test(u.pathname)) continue
    // JS 模板字符串伪链接（${...} 被 URL 编码成 %7B...%7D）与 Cloudflare 内部路径不是真路由
    if (u.pathname.includes('%7B') || u.pathname.startsWith('/cdn-cgi/')) continue
    if (!captured.has(u.pathname) && !captured.has(u.pathname.replace(/\/$/, '')) && !captured.has(u.pathname.replace(/\/$/, '') + '.html')) missing.set(u.pathname, (missing.get(u.pathname) || 0) + 1)
  }
}

const rows = [...missing.entries()].sort((a, b) => b[1] - a[1])
const urls = rows.map(([p]) => `https://${host}${p}`)

if (asJson) {
  console.log(JSON.stringify({ host, html: htmls.length, captured: captured.size, missing: urls }, null, 2))
} else {
  console.log(`归档 HTML ${htmls.length} 个（唯一路由 ${captured.size}），缺失路由 ${urls.length} 个`)
  for (const [p, c] of rows) console.log(`${String(c).padStart(3)} 引用  https://${host}${p}`)
  if (urls.length) console.log('\n把上面 URL 追加进 urls.txt 再跑 capture-all.mjs（合并后重注入登录态种子并重启回放服务器）')
}
process.exit(urls.length ? 2 : 0)
