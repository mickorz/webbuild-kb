#!/usr/bin/env node
// 把 makeplay 工作页预览用的游戏本体（preview-<chatId>.mkplay.zone）落盘进归档，
// 并把归档里 studioPreviewOrigin 改成空串 → iframe 走同源相对路径（绕开 CSP frame-ancestors）。
// 用法: node fetch-preview-game.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import path from 'node:path'

const HOST = 'preview-cmxyfn4pg0lb013mo3sqtgbyy.mkplay.zone'
const ORIGIN = 'https://' + HOST
const ENTRY_PATH = '/games/cmxyfn4pg0lb013mo3sqtgbyy/~1797977317982.0ZZUYkPHr7okwb-llByHxGdiqfLFFUilSrF78q7GHLM/index.html?v=1797934117982'
const ARCHIVE = path.resolve('./archive-makeplay')
const FILES = path.join(ARCHIVE, 'files')
const IDX_PATH = path.join(ARCHIVE, 'index.json')
const EXT_OK = new Set(['.js', '.mjs', '.css', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.json', '.mp3', '.ogg', '.wav', '.glb', '.gltf', '.bin', '.woff', '.woff2', '.ttf', '.wasm', '.html', '.m4a', '.pack'])
// 运行时动态拼接的资源（src/assets.js + sound.manifest.json）：爬虫扫不到，显式补下
const GAME_BASE_NOTE = 'assets 资源由运行时拼接路径，爬虫无法发现'
const EXTRAS = [
  'assets/bg/scene.jpg', 'assets/audio/bgm-candy.m4a', 'sound.pack',
  ...['cat', 'duck', 'bunny', 'frog', 'penguin', 'shiba', 'jellybear', 'turtle'].map(id => `assets/toys/${id}.webp`),
]

const idx = JSON.parse(readFileSync(IDX_PATH, 'utf8'))
const seen = new Map()       // url -> { rel, ct }
const GAME_DIR = ENTRY_PATH.slice(0, ENTRY_PATH.lastIndexOf('/') + 1)
const queue = [ORIGIN + ENTRY_PATH, ...EXTRAS.map(p => ORIGIN + GAME_DIR + p)]
const done = new Set()

function extOf(p) { const m = /\.([a-z0-9]+)$/i.exec(p); return m ? '.' + m[1].toLowerCase() : '' }
function relFor(u) {
  const x = new URL(u)
  if (x.host !== HOST) return null
  return path.join(HOST, decodeURIComponent(x.pathname)).replace(/\\/g, '/')
}
function enqueue(u, base) {
  let abs
  try { abs = new URL(u, base) } catch { return }
  if (abs.origin !== ORIGIN) return
  if (!EXT_OK.has(extOf(abs.pathname))) return
  const key = abs.origin + abs.pathname
  if (done.has(key) || seen.has(key)) return
  seen.set(key, null)
  queue.push(abs.href)
}
function scanRefs(text, base, ct) {
  // 标签属性 + 引号里的相对/根路径
  const re = /["'`(]((?:\.{0,2}\/)[^"'`()\s]{1,220})["'`)]/g
  let m
  while ((m = re.exec(text))) enqueue(m[1], base)
  if (ct.includes('html')) {
    const re2 = /(?:src|href)=["']([^"']+)["']/g
    while ((m = re2.exec(text))) enqueue(m[1], base)
  }
}

while (queue.length) {
  const url = queue.shift()
  const key = new URL(url).origin + new URL(url).pathname
  if (done.has(key)) continue
  done.add(key)
  const rel = relFor(url)
  if (!rel) continue
  let res
  try { res = await fetch(url) } catch (e) { console.log('  fetch 失败', url.slice(0, 120), e.message); continue }
  if (!res.ok) { console.log('  HTTP', res.status, url.slice(0, 120)); continue }
  const buf = Buffer.from(await res.arrayBuffer())
  const ct = res.headers.get('content-type') || 'application/octet-stream'
  const dest = path.join(FILES, rel)
  mkdirSync(path.dirname(dest), { recursive: true })
  writeFileSync(dest, buf)
  seen.set(key, { rel, ct, url })
  console.log('saved', buf.length, rel.replace(HOST, '…host'))
  if (/text|javascript|json|css|svg/.test(ct)) scanRefs(buf.toString('utf8'), url, ct)
}

// 写回 index.json（去重：同 URL 覆盖旧条目）
const entries = idx.entries.filter(e => !e.url.startsWith(ORIGIN))
for (const rec of seen.values()) {
  if (!rec) continue
  const { rel, ct, url } = rec
  if (!rel) continue
  const file = path.relative(FILES, path.join(FILES, rel)).replace(/\\/g, '/')
  entries.push({
    key: 'GET ' + url,
    method: 'GET', url, status: 200, ct,
    headers: { 'content-type': ct },
    file: rel,
  })
}
idx.entries = entries
idx.count = entries.length
writeFileSync(IDX_PATH, JSON.stringify(idx))
console.log(`\nindex.json 写入完成：${entries.length} 条（新增 ${seen.size} 条游戏资源）`)

// 改写 chat JSON 的 studioPreviewOrigin → 空串（iframe 走同源相对路径）
const chatJson = path.join(FILES, 'makeplay.ai/api/chats/cmxyfn4pg0lb013mo3sqtgbyy.json')
if (existsSync(chatJson)) {
  const s = readFileSync(chatJson, 'utf8')
  if (s.includes(ORIGIN)) {
    writeFileSync(chatJson, s.split(ORIGIN).join(''))
    console.log('已改写 studioPreviewOrigin → 相对路径（同源）')
  }
}
