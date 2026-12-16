// sorceress 专用：把从 ego profile 读到的 JS 可见登录 cookie（Supabase sb-*-auth-token.0/.1）
// 注入归档里每个 HTML 的 <head>，回放 origin 拿到同样的 cookie → 客户端认为已登录。
// 用法: node inject-cookies.mjs [--files ./archive-sorceress/files] [--cookies ./prorcookies.json]
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const files = resolve(val('--files') || './archive-sorceress/files')
const cookieFile = resolve(val('--cookies') || './prorcookies.json')

const cookies = JSON.parse(readFileSync(cookieFile, 'utf8'))
if (!cookies.length) { console.error('cookie 文件为空'); process.exit(1) }
const marker = 'data-sorc-cookie-seed'
const script = `<script ${marker}>(${((list) => {
  try {
    for (const c of list) {
      const kv = c.split('=').slice(0, 1)[0] + '=' + c.slice(c.indexOf('=') + 1)
      document.cookie = kv + '; path=/; SameSite=Lax'
    }
  } catch (e) {}
}).toString()})(${JSON.stringify(cookies)})</script>`

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
let n = 0, skipped = 0
for (const f of walk(files)) {
  if (!f.endsWith('.html')) continue
  if (statSync(f).size < 200) { skipped++; continue }
  let s = readFileSync(f, 'utf8')
  if (s.includes(marker)) {
    s = s.replace(new RegExp(`<script ${marker}>[\\s\\S]*?<\\/script>`), script)
    writeFileSync(f, s); n++; continue
  }
  if (!/<head[^>]*>/i.test(s)) { skipped++; continue }
  s = s.replace(/<head[^>]*>/i, m => m + script)
  writeFileSync(f, s); n++
}
console.log(`inject-cookies: 注入 ${n} 个 HTML（跳过 ${skipped}）；cookie 名：${cookies.map(c => c.split('=')[0]).join(', ')}`)
