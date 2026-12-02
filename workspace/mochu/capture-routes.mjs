// 逐路由采集并增量合并（会话可能较短，逐条采集能第一时间发现掉登录）
import { readFileSync, writeFileSync, existsSync, rmSync, cpSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'

const listFile = process.argv[2] || 'routes.txt'
const out = process.argv[3] || 'archive-mochu'
const only = process.argv[4] ? readFileSync(process.argv[4], 'utf8').split('\n').filter(Boolean) : null
const urls = (only || readFileSync(listFile, 'utf8').split('\n').filter(Boolean))
const TOOL = '../../thirdparties/UIForge/tools/uiforge-archive.mjs'
const NODE_PATH = process.env.NODE_PATH || join(process.cwd(), '..', 'common')

function mergePart(part) {
  const mainPath = join(out, 'index.json')
  if (!existsSync(mainPath)) { cpSync(part, out, { recursive: true }); return JSON.parse(readFileSync(join(part, 'index.json'), 'utf8')).count }
  const main = JSON.parse(readFileSync(mainPath, 'utf8'))
  const idx = JSON.parse(readFileSync(join(part, 'index.json'), 'utf8'))
  const byKey = new Map(main.entries.map(e => [e.key, e]))
  const owner = new Map(main.entries.map(e => [e.file, e.url]))
  for (const e of idx.entries) {
    if (owner.has(e.file) && owner.get(e.file) !== e.url && (e.ct || '').includes('html')) {
      const slug = (new URL(e.url).pathname.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'root').slice(0, 40)
      const renamed = e.file.replace(/(\.html)?$/, `__${slug}.html`)
      const src = join(part, 'files', e.file)
      if (existsSync(src)) { cpSync(src, join(out, 'files', renamed)); e.file = renamed }
    }
    byKey.set(e.key, e)
    owner.set(e.file, e.url)
  }
  main.entries = [...byKey.values()]
  main.count = main.entries.length
  cpSync(join(part, 'files'), join(out, 'files'), { recursive: true })
  writeFileSync(mainPath, JSON.stringify(main, null, 2))
  return main.count
}

for (const [i, url] of urls.entries()) {
  const part = `./.part-${i}`
  rmSync(part, { recursive: true, force: true })
  const r = spawnSync('node', [TOOL, url, '--out-dir', part, '--explore', '--storage-state', './auth.json'],
    { env: { ...process.env, NODE_PATH }, encoding: 'utf8' })
  let total = '?', login = false
  if (existsSync(join(part, 'index.json'))) {
    const idx = JSON.parse(readFileSync(join(part, 'index.json'), 'utf8'))
    login = idx.entries.some(e => new URL(e.url).pathname === '/login' && (e.ct || '').includes('html'))
    total = mergePart(part)
    rmSync(part, { recursive: true, force: true })
  }
  console.log(`[${i + 1}/${urls.length}] ${url.replace('https://www.mochu.art', '') || '/'} total=${total}${login ? ' LOGIN-REDIRECT' : ''}`)
}
