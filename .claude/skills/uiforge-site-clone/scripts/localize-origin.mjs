#!/usr/bin/env node
// 把归档里的「真站绝对域名」改写成回放域名：https://site.com → https://site.localhost
//
// 为什么必须做：归档的 JS/HTML 常把 API 基址、资源 URL 写死成真站域名，回放页（不同 origin）
// 会把这些请求打到真站 —— 真站没有会话 cookie → 返回 null/403 → 页面跳登录页或报
// "Something went wrong"，而回放服务器一个有数据的请求都收不到。
//
// 用法（在 workspace/<站点>/ 下，改完必须重启 serve）：
//   node <skill>/scripts/localize-origin.mjs --archive ./archive-<站点> [--from https://site.com] [--to https://site.localhost] [--dry-run]
//   # 多个真站域名（主站 + 跨域 API/CDN，如 Supabase）：--from 可重复，或者用 --all-hosts
//   node <skill>/scripts/localize-origin.mjs --archive ./archive-s --from https://s.games --from https://db.vendor.com --to https://s.localhost
//
//   --from  默认取 archive/index.json 的 origin
//   --to    默认 https://<站点名>.localhost（由 origin 主机名推导）
//
// 只改文本类文件（html/js/json/css/txt/xml/md/webmanifest/map），二进制跳过。
// 幂等：不含 --from 的文件不动，可反复执行（每次补抓后都要再跑一遍：新抓的文件带原始域名）。
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, resolve, extname } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const dryRun = argv.includes('--dry-run')
const archive = resolve(val('--archive') || './archive')
if (!existsSync(join(archive, 'index.json'))) { console.error(`归档不存在或缺 index.json: ${archive}`); process.exit(1) }

const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
// --from 可重复；默认用归档 origin。另外自动把跨域 API/CDN 宿主（非主站、归档里有其文件）也纳入改写，
// 否则客户端仍会把数据请求打到 vendor 域名（离线回放拿不到、CORS 也拦）。
const froms = []
for (let i = 0; i < argv.length; i++) if (argv[i] === '--from' && argv[i + 1]) froms.push(argv[i + 1].replace(/\/$/, ''))
if (!froms.length && idx.origin) froms.push(idx.origin.replace(/\/$/, ''))
if (!froms.length) { console.error('无法确定 --from（index.json 没有 origin），请显式指定'); process.exit(1) }
const hostOf = froms[0].replace(/^https?:\/\//, '')
// 默认回放域名取主机名首段：sorceress.games → sorceress.localhost（与 portless/preview 约定一致）
const to = (val('--to') || `https://${hostOf.split('.')[0]}.localhost`).replace(/\/$/, '')
const filesRoot = join(archive, 'files')
if (!existsSync(filesRoot)) { console.error(`归档里没有 files/: ${filesRoot}`); process.exit(1) }
// 归档里出现过的其他宿主（排除主站与回放域名）自动加入改写列表
const extraHosts = readdirSync(filesRoot, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)
for (const h of extraHosts) {
  if (h === hostOf || to.includes(h)) continue
  if (existsSync(join(filesRoot, h)) && !froms.some(f => f.includes(h))) froms.push('https://' + h)
}

const TEXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.css', '.txt', '.xml', '.md', '.webmanifest', '.map', '.svg'])
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])

let changed = 0, scanned = 0

const applyFroms = (text, list) => {
  let out = text
  for (const from of list) if (from !== to) out = out.split(from).join(to)
  return out
}

// Next.js App Router 的 RSC flight 数据：inline <script>self.__next_f.push([1,"..."])</script> 里
// 文本行是 `id:T<十六进制长度>,<内容>`：长度是 **UTF-8 字节数**，且 T 行后面直接跟下一行（无换行分隔），
// 其余行（1:"..." / 5:X 等）以换行结束。直接用字符串 replace 改域名会改变字节长度 → 长度前缀失配 →
// React 报 Minified React error #412 / #608（页面显 This page couldn't load）。
// 这里按真实协议走行：T 行改写后按字节数重算长度，其余行原样改写。
function repairNextFlight(html, froms) {
  const PUSH_RE = /<script>self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)<\/script>/g
  const matches = [...html.matchAll(PUSH_RE)]
  if (!matches.length) return html
  let stream = ''
  for (const m of matches) {
    try { stream += JSON.parse(m[1]) } catch { return html }
  }
  // 逐行重写：T 行的长度前缀是 **UTF-8 字节数**（不是字符数），且 T 行后没有换行分隔符；
  // 其它行（JSON/React 节点）以换行结尾。按此解析才能改写后保持合法。
  const chunks = []
  let i = 0
  while (i < stream.length) {
    const rest = stream.slice(i)
    const tm = /^([0-9a-f]+):T([0-9a-f]+),/.exec(rest)
    if (tm) {
      const declared = parseInt(tm[2], 16)
      const start = i + tm[0].length
      let text = ''
      if (declared > 0) {
        const restBuf = Buffer.from(stream.slice(start), 'utf8')
        const endByte = Math.min(declared, restBuf.length)
        text = restBuf.subarray(0, endByte).toString('utf8')
      }
      const newText = applyFroms(text, froms)
      chunks.push(tm[1] + ':T' + Buffer.byteLength(newText, 'utf8').toString(16) + ',' + newText)
      i = start + text.length
      continue
    }
    const nl = stream.indexOf('\n', i)
    if (nl < 0) { chunks.push(applyFroms(stream.slice(i), froms)); break }
    chunks.push(applyFroms(stream.slice(i, nl + 1), froms))
    i = nl + 1
  }
  const newStream = chunks.join('')
  const CH = 16000
  const blocks = []
  for (let p = 0; p < newStream.length; p += CH) {
    blocks.push('<script>self.__next_f.push([1,' + JSON.stringify(newStream.slice(p, p + CH)) + '])</script>')
  }
  let out = '', last = 0
  matches.forEach((m, idx) => {
    out += html.slice(last, m.index)
    if (idx === 0) out += blocks.join('')
    last = m.index + m[0].length
  })
  out += html.slice(last)
  return out
}

for (const f of walk(filesRoot)) {
  if (!TEXT.has(extname(f).toLowerCase())) continue
  scanned++
  let s
  try { s = readFileSync(f, 'utf8') } catch { continue }
  const ext = extname(f).toLowerCase()
  let out = s
  if (ext === '.html' || ext === '.htm') {
    // 先处理非 flight 部分：普通 script 照常替换，flight push script 留给 repairNextFlight 处理
    out = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, block => /self\.__next_f\.push/.test(block) ? block : applyFroms(block, froms))
    if (!/<script/.test(s)) out = applyFroms(out, froms)
    // 非 script 的 HTML 主体段（标签属性/文本）也要改写
    const parts = out.split(/(<script\b[^>]*>[\s\S]*?<\/script>)/gi)
    out = parts.map((p, idx) => idx % 2 === 0 ? applyFroms(p, froms) : p).join('')
    out = repairNextFlight(out, froms)
  } else {
    out = applyFroms(s, froms)
  }
  if (out === s) continue
  changed++
  if (!dryRun) writeFileSync(f, out)
}
console.log(`localize-origin: ${froms.join(' / ')} → ${to}`)
console.log(`  ${dryRun ? '[dry-run] ' : ''}扫描 ${scanned} 个文本文件，改写 ${changed} 个${changed ? '（重启 serve 生效）' : '（无需改写）'}`)
