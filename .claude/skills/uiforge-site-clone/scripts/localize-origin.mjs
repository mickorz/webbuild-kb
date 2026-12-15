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
const to = (val('--to') || `https://${hostOf.split('.').slice(-2).join('.')}.localhost`).replace(/\/$/, '')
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
for (const f of walk(filesRoot)) {
  if (!TEXT.has(extname(f).toLowerCase())) continue
  scanned++
  let s
  try { s = readFileSync(f, 'utf8') } catch { continue }
  let out = s
  for (const from of froms) if (from !== to) out = out.split(from).join(to)
  if (out === s) continue
  changed++
  if (!dryRun) writeFileSync(f, out)
}
console.log(`localize-origin: ${froms.join(' / ')} → ${to}`)
console.log(`  ${dryRun ? '[dry-run] ' : ''}扫描 ${scanned} 个文本文件，改写 ${changed} 个${changed ? '（重启 serve 生效）' : '（无需改写）'}`)
