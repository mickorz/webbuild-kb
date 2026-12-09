#!/usr/bin/env node
// extract-inline-js.mjs —— 从 HTML 提取无 src 的内联 <script> 并生成符号索引
// 用法: node extract-inline-js.mjs --html <index.html> --out <输出目录>
// 产物: out/inline-<n>.js（各内联脚本）+ out/index.json（函数表/分节banner/顶层变量/特征计数）
// 只读源文件，不做任何修改。零依赖。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

function parseArgs(argv) {
  const val = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const has = (k) => argv.includes(k)
  return { val, has }
}

const { val } = parseArgs(process.argv.slice(2))
const htmlPath = val('--html')
const outDir = val('--out') || './out'
if (!htmlPath) { console.error('用法: node extract-inline-js.mjs --html <index.html> --out <dir>'); process.exit(1) }

const html = fs.readFileSync(htmlPath, 'utf8')
const lineStarts = [0]
for (let i = 0; i < html.length; i++) if (html[i] === '\n') lineStarts.push(i + 1)
const lineOf = (pos) => { let lo = 0, hi = lineStarts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= pos) lo = mid; else hi = mid - 1 } return lo + 1 }

// 提取内联 <script>（无 src 属性，跳过 type=application/ld+json）
const scripts = []
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi
let m
while ((m = re.exec(html))) {
  const attrs = m[1] || ''
  if (/\bsrc\s*=/i.test(attrs)) continue
  if (/type\s*=\s*["']?application\/ld\+json/i.test(attrs)) continue
  scripts.push({ content: m[2], htmlLine: lineOf(m.index), bytes: m[2].length })
}

fs.mkdirSync(outDir, { recursive: true })
const tokens = ['localStorage', 'AudioContext', 'requestAnimationFrame', 'addEventListener', 'sendBeacon', 'fetch(']
const index = { html: path.resolve(htmlPath), totalLines: lineStarts.length, scripts: [] }

scripts.forEach((s, n) => {
  const file = path.join(outDir, `inline-${n}.js`)
  fs.writeFileSync(file, s.content)
  const lines = s.content.split('\n')
  const entry = {
    file: `inline-${n}.js`, htmlStartLine: s.htmlLine, lines: lines.length, bytes: s.bytes,
    sections: [], functions: [], topVars: [], tokenCounts: {}
  }
  // html 行号换算：inline-N.js 的第 k 行 ≈ htmlStartLine - 1 + k（脚本内容紧跟 <script> 标签行）
  let cur = null
  lines.forEach((ln, i) => {
    const banner = ln.match(/^\s*\/\*\s*=+\s*(.+?)\s*=+\s*\*\/\s*$/)
    if (banner) { cur = { name: banner[1], start: i + 1 }; entry.sections.push(cur) }
    const fn = ln.match(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/) || ln.match(/^(\s{1,4})(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/)
    if (fn) entry.functions.push({ name: fn[2] || fn[1], line: i + 1, section: cur ? cur.name : null })
    const tv = ln.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/)
    if (tv) entry.topVars.push({ name: tv[1], line: i + 1, section: cur ? cur.name : null })
  })
  for (const t of tokens) entry.tokenCounts[t] = s.content.split(t).length - 1
  entry.functions.sort((a, b) => a.line - b.line)
  index.scripts.push(entry)
})

fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1))
const main = [...index.scripts].sort((a, b) => b.bytes - a.bytes)[0]
console.log(`提取 ${scripts.length} 个内联脚本 → ${outDir}/`)
for (const s of index.scripts) console.log(`  ${s.file}  ${s.lines} 行 / ${(s.bytes / 1024 / 1024).toFixed(2)}MB  html起始行 ${s.htmlStartLine}  函数 ${s.functions.length}  分节 ${s.sections.length}`)
console.log(`主体脚本: ${main.file}；索引: ${outDir}/index.json`)
