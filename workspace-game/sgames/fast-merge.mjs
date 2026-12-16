// 快速合并 .parts 分片：entries 按 key 去重，文件逐个 copy 且跳过已存在（cpSync 递归覆盖太慢）
import { readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'

const [outDir, ...partDirs] = process.argv.slice(2)
if (!outDir || !partDirs.length) { console.error('用法: node fast-merge.mjs <输出归档> <parts目录...>'); process.exit(1) }

const merged = new Map() // key → entry
let base = null
let copied = 0, skipped = 0, partCount = 0

for (const dir of partDirs) {
  // 两种输入形式：① .parts 根目录（含子目录各自有 index.json） ② 归档目录本身（自己就有 index.json）
  let subs = []
  if (existsSync(join(dir, 'index.json'))) subs = ['.']
  else try { subs = readdirSync(dir).filter(d => existsSync(join(dir, d, 'index.json'))) } catch { continue }
  for (const sub of subs) {
    const p = sub === '.' ? dir : join(dir, sub)
    let idx
    try { idx = JSON.parse(readFileSync(join(p, 'index.json'), 'utf8')) } catch { continue }
    partCount++
    if (!base) base = idx
    for (const e of idx.entries || []) merged.set(e.key, e)
    // 逐文件复制
    const filesRoot = join(p, 'files')
    if (!existsSync(filesRoot)) continue
    walkCopy(filesRoot, join(outDir, 'files'))
  }
}

function walkCopy(srcRoot, dstRoot) {
  const stack = [['', srcRoot]]
  while (stack.length) {
    const [rel, abs] = stack.pop()
    let entries = []
    try { entries = readdirSync(abs, { withFileTypes: true }) } catch { continue }
    for (const ent of entries) {
      const r = rel ? rel + '/' + ent.name : ent.name
      const a = join(abs, ent.name)
      const d = join(dstRoot, r)
      if (ent.isDirectory()) { stack.push([r, a]) }
      else {
        if (existsSync(d)) { skipped++; continue }
        mkdirSync(dirname(d), { recursive: true })
        try { copyFileSync(a, d); copied++ } catch {}
      }
    }
  }
}

// 写 index.json（保留 base 的 start/startNorm/origin）
const entries = [...merged.values()]
writeFileSync(join(outDir, 'index.json'), JSON.stringify({
  start: base?.start, startNorm: base?.startNorm, origin: base?.origin,
  count: entries.length, entries,
}, null, 2))
// serve.mjs 从任一 part 复制
for (const dir of partDirs) {
  const subs = readdirSync(dir).filter(d => existsSync(join(dir, d, 'serve.mjs')))
  if (subs.length) { copyFileSync(join(dir, subs[0], 'serve.mjs'), join(outDir, 'serve.mjs')); break }
}
console.log(`合并 ${partCount} 个分片 → ${entries.length} 条条目 | 复制文件 ${copied} | 跳过已存在 ${skipped}`)
