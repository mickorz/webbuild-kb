#!/usr/bin/env node
// 游戏站（门户）专用：从已归档的页面 / sitemap / 外部清单里提取「游戏详情页」链接，
// 保存成链接清单（供后续抓游戏 / 按需处理）。
//
// 规则（用户 2026-12-16）：网站复刻遇到游戏站时：
//   - 只需要枚举并保存游戏详情页的 URL 清单（game-detail-urls.txt）
//   - **不抓取详情页 HTML**，**不下载游戏本体**（游戏用 game-clone skill 另行处理）
//
// 用法（在 workspace/<站点>/ 下）：
//   node <skill>/scripts/extract-game-detail-links.mjs --archive ./archive-<站点> \
//     [--pattern '<正则>'] [--exclude '<正则>'] [--urls ./extra.txt] \
//     [--sitemap] [--sitemap-url '<sitemap index/gz 或本地文件>'] [--out ./game-detail-urls.txt]
//
// 默认识别启发式：站内链接里「单段根路径 /<slug>/ 或 /<数字id>/」（门户站常见形态），
// 排除常见栏目/静态前缀（tags、categories、build、media、icons、api 等——可用 --exclude 追加）。
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { gunzipSync } from 'node:zlib'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const archive = resolve(val('--archive') || './archive')
if (!existsSync(join(archive, 'index.json'))) { console.error('缺少 --archive（需含 index.json）'); process.exit(1) }

const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const origin = idx.origin || (idx.entries[0] && new URL(idx.entries[0].url).origin) || ''
const host = new URL(origin).host
const entriesByFile = new Map()
for (const e of idx.entries) entriesByFile.set(String(e.file).split('\\').join('/'), e)

const DEFAULT_EXCLUDE = /^\/(?:tags?|categories|category|collections?|build|icons|media|api|_filters|_next|cdn-cgi|static|assets|images?|img|fonts?|favicon|manifest|service-worker|search|login|signin|signup|privacy|terms|about|contact|dmca|policy|sitemap|robots)\b/i
const pattern = val('--pattern') ? new RegExp(val('--pattern')) : null
const exclude = val('--exclude') ? new RegExp(val('--exclude')) : null

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
const filesRoot = join(archive, 'files')
const htmlFiles = existsSync(filesRoot) ? walk(filesRoot).filter(f => /\.html?$/i.test(f)) : []

/** 归档里已捕获的页面路径集合（用于算 uncaptured） */
const capturedPaths = new Set()
for (const e of idx.entries) {
  if (!(e.ct || '').includes('html')) continue
  try {
    const p = new URL(e.url).pathname
    capturedPaths.add(p)
    capturedPaths.add(p.replace(/\/+$/, '') || '/')
    capturedPaths.add((p.replace(/\/+$/, '') || '') + '/')
  } catch {}
}

const candidates = new Map() // path -> url
const isGameDetail = pathname => {
  if (pattern) return pattern.test(pathname)
  if (DEFAULT_EXCLUDE.test(pathname)) return false
  const segs = pathname.split('/').filter(Boolean)
  if (segs.length !== 1) return false
  if (/\.(js|css|json|png|jpe?g|webp|gif|svg|ico|mp3|ogg|wav|glb|gltf|wasm|pck|txt|xml|map|woff2?)$/i.test(pathname)) return false
  return true
}

function consider(raw, baseUrl) {
  if (!raw || /^(data:|blob:|javascript:|mailto:|#)/i.test(raw)) return
  let u
  try { u = new URL(raw, baseUrl) } catch { return }
  // localize-origin 会把归档里的绝对链接改写成 <site>.localhost / *.localhost：按同站处理并还原成 origin
  const sameHost = u.host === host || u.hostname.endsWith('.localhost') || u.hostname === 'localhost'
  if (!sameHost) return
  const path = u.pathname.replace(/\/{2,}/g, '/')
  if (exclude && exclude.test(path)) return
  if (!isGameDetail(path)) return
  const norm = path.endsWith('/') ? path : path + '/'
  if (!candidates.has(norm)) candidates.set(norm, new URL(origin).origin + norm)
}

// 1) 从归档 HTML 的站内链接里提取
for (const f of htmlFiles) {
  const relFile = f.slice(filesRoot.length + 1).split('\\').join('/')
  const ent = entriesByFile.get(relFile)
  const baseUrl = ent && ent.url ? ent.url : `https://${host}/${relFile.replace(/(?:index)?\.html?$/i, '')}`
  let html = ''
  try { html = readFileSync(f, 'utf8') } catch { continue }
  for (const m of html.matchAll(/(?:href|data-href|data-url)\s*=\s*["']([^"']+)["']/gi)) consider(m[1], baseUrl)
}

// 2) 外部清单（每行一个 URL）
const urlsFile = val('--urls')
if (urlsFile && existsSync(urlsFile)) {
  for (const line of readFileSync(urlsFile, 'utf8').split(/\r?\n/)) {
    const s = line.trim()
    if (s && !s.startsWith('#')) consider(s, origin)
  }
}

// 3) sitemap（支持 sitemap index 递归 + .gz；--sitemap-url 可传 URL 或本地文件路径）
function parseLocs(xml, base) {
  const out = []
  for (const m of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
    try { out.push(new URL(m[1].replace(/&amp;/g, '&'), base).href) } catch {}
  }
  return out
}
async function fetchSitemapDoc(u) {
  if (existsSync(u)) return { buf: readFileSync(u), base: origin }
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36' }, signal: AbortSignal.timeout(25000), redirect: 'follow' })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return { buf: Buffer.from(await r.arrayBuffer()), base: r.url || u }
}
async function collectSitemap(u, depth = 0, seen = new Set()) {
  if (depth > 4 || seen.has(u)) return []
  seen.add(u)
  let doc
  try { doc = await fetchSitemapDoc(u) } catch (e) { console.log('  sitemap 读取失败（跳过）: ' + u + ' (' + e.message + ')'); return [] }
  let buf = doc.buf
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) { try { buf = gunzipSync(buf) } catch {} }
  const xml = buf.toString('utf8')
  const locs = parseLocs(xml, doc.base)
  if (/<sitemapindex/i.test(xml)) {
    const out = []
    for (const loc of locs) out.push(...await collectSitemap(loc, depth + 1, seen))
    return out
  }
  return locs
}
const sitemapUrl = val('--sitemap-url')
if (has('--sitemap') || sitemapUrl) {
  const roots = sitemapUrl ? [sitemapUrl] : [origin + '/sitemap.xml']
  let smCount = 0
  for (const root of roots) {
    const locs = await collectSitemap(root)
    smCount += locs.length
    for (const loc of locs) consider(loc, origin)
  }
  console.log('  sitemap 页面 URL: ' + smCount)
}

const all = [...candidates.values()].sort()

const outAll = resolve(val('--out') || './game-detail-urls.txt')
writeFileSync(outAll, all.join('\n') + '\n')

console.log(`游戏详情页 URL 清单（${host}）`)
console.log(`  归档 HTML 页面: ${idx.entries.filter(e => (e.ct || '').includes('html')).length}`)
console.log(`  详情页 URL: ${all.length} → ${basename(outAll)}`)
if (all.length) console.log('  示例: ' + all.slice(0, 5).join(' , '))
console.log('（只保存 URL 清单；不抓详情页 HTML、不下载游戏本体）')
