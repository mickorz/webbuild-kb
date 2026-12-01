// 把多个 archive（各自 index.json + files/）合并进主归档；同名 key 保留后合并的版本
import { existsSync, mkdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs'
import { join } from 'node:path'

const [target, ...parts] = process.argv.slice(2)
if (!target || !parts.length) { console.error('用法: node merge-archives.mjs <主归档> <分片归档...>'); process.exit(1) }

const main = JSON.parse(readFileSync(join(target, 'index.json'), 'utf8'))
const merged = new Map(main.entries.map(e => [e.key, e]))
let added = 0
for (const p of parts) {
  const idx = JSON.parse(readFileSync(join(p, 'index.json'), 'utf8'))
  for (const e of idx.entries) { if (!merged.has(e.key)) added++; merged.set(e.key, e) }
  if (existsSync(join(p, 'files'))) cpSync(join(p, 'files'), join(target, 'files'), { recursive: true })
}
main.entries = [...merged.values()]
main.count = main.entries.length
writeFileSync(join(target, 'index.json'), JSON.stringify(main, null, 2))
console.log(`合并完成: +${added} 新增，共 ${main.count} 条响应`)
