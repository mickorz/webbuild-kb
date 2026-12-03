#!/usr/bin/env node
// 只做引擎识别并回填 _capture.json（不重新下载），用于给早期采集的产物补元信息。
//
// 用法:
//   node scripts/common/detect-cli.mjs --dir <游戏目录>            # 单目录
//   node scripts/common/detect-cli.mjs --dir <目录A> --dir <目录B>  # 多个
//   node scripts/common/detect-cli.mjs --scan ../../workspace/game-clone   # 递归扫所有游戏目录
//
// 判定只依据磁盘上已有的文件（_manifest.json 或目录内容），不联网。
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { detectEngine } from './detect.mjs'

const argv = process.argv.slice(2)
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

let dirs = vals('--dir').map(d => resolve(d))
// --archive：UIForge 归档目录（含 index.json + files/），按 index 条目取相对路径做识别
const archives = vals('--archive').map(d => resolve(d))
const scanRoot = val('--scan')
if (scanRoot) {
  // 约定布局：<root>/<平台>/<游戏>/
  const root = resolve(scanRoot)
  for (const plat of readdirSync(root, { withFileTypes: true })) {
    if (!plat.isDirectory()) continue
    for (const g of readdirSync(join(root, plat.name), { withFileTypes: true })) {
      if (!g.isDirectory()) continue
      dirs.push(join(root, plat.name, g.name))
    }
  }
}
const results = []
for (const arch of archives) {
  const idxPath = join(arch, 'index.json')
  if (!existsSync(idxPath)) { console.log('跳过（无 index.json）', arch); continue }
  const idx = JSON.parse(readFileSync(idxPath, 'utf8'))
  const files = idx.entries.map(e => '/' + String(e.file).replace(/^\//, ''))
  const filesDir = join(arch, 'files')
  const engine = detectEngine(filesDir, files)
  const capPath = join(arch, '_capture.json')
  let cap = {}
  try { cap = JSON.parse(readFileSync(capPath, 'utf8')) } catch {}
  cap.engine = engine
  cap.engineDetectedAt = new Date().toISOString()
  cap.engineSource = 'detect-cli --archive（按归档条目回填）'
  cap.origin = cap.origin || idx.origin
  cap.files = idx.entries.length
  cap.slug = cap.slug || basename(arch)
  writeFileSync(capPath, JSON.stringify(cap, null, 2))
  console.log('归档:', arch.replace(process.cwd(), '.'), '→', engine.name, engine.evidence.length ? '(' + engine.evidence.join(', ') + ')' : '(无证据)')
  results.push({ arch, engine })
}
if (!dirs.length && !archives.length) {
  console.error('用法: node scripts/common/detect-cli.mjs --dir <目录> | --scan <game-clone 根> | --archive <UIForge 归档目录>')
  process.exit(1)
}

// 优先用 _manifest.json 的文件清单（与抓取时口径一致），没有就直接列目录
function listFiles(dir) {
  try {
    const arr = JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8'))
    if (Array.isArray(arr)) return arr
  } catch {}
  const out = []
  const walk = (d, prefix = '') => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      const rel = prefix ? prefix + '/' + e.name : e.name
      if (e.isDirectory()) walk(p, rel)
      else if (!/^_(manifest|capture|local)/.test(e.name)) out.push('/' + rel)
    }
  }
  try { walk(dir) } catch {}
  return out
}

let changed = 0
for (const dir of dirs) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) { console.log('跳过（不存在）', dir); continue }
  const files = listFiles(dir)
  if (!files.length) { console.log('跳过（空目录）', dir); continue }
  const engine = detectEngine(dir, files)
  const capPath = join(dir, '_capture.json')
  let cap = {}
  try { cap = JSON.parse(readFileSync(capPath, 'utf8')) } catch {}
  const before = JSON.stringify(cap.engine || null)
  cap.engine = engine
  cap.engineDetectedAt = new Date().toISOString()
  cap.engineSource = 'detect-cli（按已有文件回填）'
  cap.files = cap.files || files.length
  cap.slug = cap.slug || basename(dir)
  writeFileSync(capPath, JSON.stringify(cap, null, 2))
  const isNew = before !== JSON.stringify(engine)
  if (isNew) changed++
  console.log((isNew ? '更新' : '不变') + ':', dir.replace(process.cwd(), '.'), '→', engine.name, engine.evidence.length ? '(' + engine.evidence.join(', ') + ')' : '(无证据)')
}
console.log('\n完成：变更 ' + changed + ' 项。接着跑 node preview/register.mjs --games 让预览页刷新。')
