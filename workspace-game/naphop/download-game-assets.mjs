#!/usr/bin/env node
// 补全 naphop 归档缺失的游戏本体资源（models / scenes / audio 等懒加载件）
// 扫描归档里 JS/HTML 引用的 game-assets URL，从 assets.naphop.online 下载缺的，并写入 index.json
// 用法: node download-game-assets.mjs [--archive ./archive-naphop] [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const archive = val('--archive') || join(HERE, 'archive-naphop')
const dry = has('--dry-run')

const filesDir = join(archive, 'files')
const idxPath = join(archive, 'index.json')
const idx = JSON.parse(readFileSync(idxPath, 'utf8'))

// 1) 扫描引用
const refs = new Set()
function walk(d, exts) {
  for (const f of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, f.name)
    if (f.isDirectory()) walk(p, exts)
    else if (exts.test(f.name)) {
      const t = readFileSync(p, 'utf8')
      for (const m of t.matchAll(/(?:https:\/\/(?:assets\.naphop\.online|naphop\.localhost))?\/game-assets\/[A-Za-z0-9._\/-]+/g)) {
        let rel = m[0].replace(/^https:\/\/[^/]+/, '')
        if (rel.includes('}') || rel.includes('$')) continue
        refs.add(rel)
      }
    }
  }
}
walk(join(filesDir, 'naphop.online'), /\.(js|html|json|txt)$/)

// 2) 对照磁盘
const localPath = rel => join(filesDir, 'assets.naphop.online', rel)
const missing = [...refs].filter(r => !existsSync(localPath(r)))
console.log(`引用资源 ${refs.size} 个，缺失 ${missing.length} 个`)

// 3) 下载 + 写 index
const byKey = new Set(idx.entries.map(e => e.key))
const CT = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.hdr.bin': 'image/vnd.radiance', '.glb.bin': 'model/gltf-binary', '.wav.bin': 'application/octet-stream', '.js': 'text/javascript' }
const ctOf = rel => { const p = '/' + rel; for (const [k, v] of Object.entries(CT)) if (p.endsWith(k)) return v; return 'application/octet-stream' }

let ok = 0, fail = 0, bytes = 0
for (const rel of missing) {
  const url = 'https://assets.naphop.online' + rel
  const dest = localPath(rel)
  if (dry) { console.log('[dry]', rel); continue }
  const res = await fetch(url).catch(e => ({ ok: false, status: 0, statusText: e.message }))
  if (!res.ok) { console.error(`失败 ${res.status} ${rel}`); fail++; continue }
  const buf = Buffer.from(await res.arrayBuffer())
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, buf)
  bytes += buf.length; ok++
  const key = 'GET ' + url
  if (!byKey.has(key)) {
    byKey.add(key)
    idx.entries.push({ key, method: 'GET', url, status: 200, headers: { 'content-type': ctOf(rel), 'access-control-allow-origin': '*' }, file: 'assets.naphop.online' + rel, ct: ctOf(rel) })
  }
}
if (!dry) { idx.count = idx.entries.length; writeFileSync(idxPath, JSON.stringify(idx)); console.log(`下载完成 ${ok} 个，失败 ${fail} 个，${(bytes / 1048576).toFixed(1)} MB，index 条目 ${idx.count}`) }
