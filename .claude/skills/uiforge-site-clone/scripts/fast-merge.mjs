#!/usr/bin/env node
// 快速合并多个归档/分片目录：entries 按 key 去重，文件逐个 copy 且跳过已存在。
// 为什么不用 merge-archives.mjs：它对每个分片做递归 cpSync，数百分片 × 数万文件会超时。
//
// 用法（在 workspace/<站点>/ 下）:
//   node <skill>/scripts/fast-merge.mjs --out ./archive-site ./archive-part-1 ./archive-part-2 ...
//   node <skill>/scripts/fast-merge.mjs --out ./archive-site ./archive-site.parts   # .parts 根目录（含子目录）
//   node <skill>/scripts/fast-merge.mjs --out ./archive-site ./archive-a --dry-run  # 只统计不写盘
//   node <skill>/scripts/fast-merge.mjs --out ./archive-site ./archive-auth --prefer-new  # 新抓的覆盖旧条目
//
// --prefer-new：新归档的条目/文件覆盖已有的（默认是「已存在就保留旧的」）。
// 用于「先昋名抓了一遍、后来登录又补抓」的时刻：否则旧的匿名响应（如 get-session 返回 null）
// 会永久赢下同 key，回放一直跳登录页。
//
// 每个输入可以是：① 归档目录（自带 index.json/files）② .parts 根目录（子目录各自有 index.json）
// 安全措施：写入前自动备份现有 index.json；index.json 用临时文件 + rename 原子写；零分片时报错退出（不写空结果）。
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, renameSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const dryRun = argv.includes('--dry-run')
const preferNew = argv.includes('--prefer-new')
const outDir = val('--out') || argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out')
const valueIdx = new Set(); for (const n of ['--out']) { const i = argv.indexOf(n); if (i >= 0) valueIdx.add(i + 1) }
const inputs = argv.filter((a, i) => !a.startsWith('--') && !valueIdx.has(i))

if (!outDir || !inputs.length) {
  console.error('用法: node fast-merge.mjs --out <输出归档> <归档或.parts目录...> [--dry-run]')
  process.exit(1)
}

/* ---------- 收集所有带 index.json 的目录 ---------- */
const archives = []
// 增量：输出目录如果已有 index.json，当作第一个输入（否则会丢掉之前抓的内容）
if (existsSync(join(outDir, 'index.json'))) archives.push(outDir)
for (const input of inputs) {
  if (resolve(input) === resolve(outDir)) continue   // 避免重复
  if (!existsSync(input)) { console.error(`  跳过（不存在）: ${input}`); continue }
  if (existsSync(join(input, 'index.json'))) { archives.push(input); continue }
  let subs = []
  try { subs = readdirSync(input, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join(input, d.name)) } catch { continue }
  for (const s of subs) if (existsSync(join(s, 'index.json'))) archives.push(s)
}
if (!archives.length) { console.error('错误：没有找到任何含 index.json 的归档目录，中止（不写空结果）'); process.exit(1) }

/* ---------- 合并 entries ---------- */
const merged = new Map()
let base = null
let copied = 0, skipped = 0
const walkCopy = (srcRoot, dstRoot, allow = () => true) => {
  const stack = [['', srcRoot]]
  while (stack.length) {
    const [rel, abs] = stack.pop()
    let entries = []
    try { entries = readdirSync(abs, { withFileTypes: true }) } catch { continue }
    for (const ent of entries) {
      const r = rel ? rel + '/' + ent.name : ent.name
      if (!allow(r)) { skipped++; continue }
      const a = join(abs, ent.name)
      const d = join(dstRoot, r)
      if (ent.isDirectory()) { stack.push([r, a]); continue }
      if (existsSync(d) && !preferNew) { skipped++; continue }
      if (dryRun) { copied++; continue }
      try { mkdirSync(dirname(d), { recursive: true }); copyFileSync(a, d); copied++ } catch {}
    }
  }
}

for (const dir of archives) {
  let idx
  try { idx = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) } catch (e) { console.error(`  跳过（index.json 损坏）: ${dir} — ${e.message}`); continue }
  if (!base) base = idx
  // HTML 优先：先收 HTML 条目，其他（RSC/XHR/资源）不得覆盖同 key 的 HTML。
  // 原因：旧版 norm 会删 `_rsc`，导致 RSC 条目与 HTML 条目同 key，合并时会把页面本体冲掉。
  for (const e of idx.entries || []) {
    if (!e || !e.key) continue
    const isHtml = (e.ct || '').includes('html')
    const existing = merged.get(e.key)
    // 非 HTML 不覆盖已有的 HTML 条目（旧版 norm 会删 _rsc，两者同 key）
    if (existing && !isHtml && (existing.ct || '').includes('html')) continue
    if (existing && !isHtml && !preferNew) continue   // 默认：先到的赢
    merged.set(e.key, e)
  }
  // 文件复制另走一轮（HTML 与非 HTML 都要拷）
  // 防误覆盖首页：分片里的 <host>/index.html 如果不是「/ 」这个路由的页面本体
  // （常见于重定向到首页的路由、登录页等），就不要拿它覆盖已有首页 ——
  // 否则首页会被写成别的页面，回放时白屏（內容对不上资源哈希）。
  const rootFiles = new Set()
  for (const e of idx.entries || []) {
    if (!e || !e.file) continue
    try { if (new URL(e.url || 'http://x/').pathname === '/') rootFiles.add(String(e.file).replace(/\\/g, '/')) } catch {}
  }
  const filesRoot = join(dir, 'files')
  if (existsSync(filesRoot)) walkCopy(filesRoot, join(outDir, 'files'), f => {
    const rel = f.replace(/\\/g, '/')
    if (/\/index\.html$/.test(rel) && !rootFiles.has(rel) && existsSync(join(outDir, 'files', rel))) return false
    return true
  })
}

if (!merged.size) { console.error('错误：合并结果为 0 条，中止（不写空 index.json）'); process.exit(1) }

/* ---------- 原子写 index.json（先备份） ---------- */
const outIdx = join(outDir, 'index.json')
if (!dryRun) {
  mkdirSync(outDir, { recursive: true })
  if (existsSync(outIdx)) {
    const n = (statSync(outIdx).size / 1024).toFixed(0)
    try { copyFileSync(outIdx, outIdx + '.bak'); console.log(`  已备份现有 index.json（${n}KB）→ index.json.bak`) } catch {}
  }
  const entries = [...merged.values()]
  const tmp = outIdx + '.tmp'
  writeFileSync(tmp, JSON.stringify({ start: base?.start, startNorm: base?.startNorm, origin: base?.origin, count: entries.length, entries }))
  renameSync(tmp, outIdx)
  // serve.mjs 从任一来源复制
  if (!existsSync(join(outDir, 'serve.mjs'))) {
    for (const dir of archives) { const s = join(dir, 'serve.mjs'); if (existsSync(s)) { try { copyFileSync(s, join(outDir, 'serve.mjs')); break } catch {} } }
  }
}

console.log(`${dryRun ? '[dry-run] ' : ''}合并 ${archives.length} 个归档 → ${merged.size} 条条目 | 文件复制 ${copied} | 跳过已存在 ${skipped}`)
if (base?.start) console.log(`  start: ${base.start}`)
