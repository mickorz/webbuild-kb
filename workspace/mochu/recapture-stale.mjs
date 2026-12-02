// 用新 auth.json 重采 401 污染的路由（/tool/study/*、/tool/aiCreate/*、其它含 401 响应的 html）
import { readFileSync, writeFileSync, existsSync, rmSync, cpSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname, delimiter } from 'node:path'

const out = 'archive-mochu'
const NODE_PATH = process.env.NODE_PATH || join(process.cwd(), '..', 'common')
const idx = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'))

// 找出所有响应体为 401 JSON 的条目 → 其来源 html 路由需要重采
const { execSync } = await import('node:child_process')
const staleRoutes = new Set()
for (const e of idx.entries) {
  if (e.status !== 401) continue
  try {
    const body = readFileSync(join(out, 'files', e.file), 'utf8')
    if (body.includes('登录状态已失效')) {
      const p = new URL(e.url).pathname.replace(/\.html$/, '')
      // 找到包含该 api 的页面：按 routes.txt 全量重采更保险，这里标记所有 tool 路由
      staleRoutes.add(p)
    }
  } catch {}
}
console.log('401 污染的 api:', staleRoutes.size ? [...staleRoutes].join(', ') : '(check all)')

const urls = readFileSync('routes.txt', 'utf8').split('\n').filter(Boolean)
console.log('将重采', urls.length, '条路由（会话又有时限，逐条立即合并）')

function mergePart(part) {
  const mainPath = join(out, 'index.json')
  const main = JSON.parse(readFileSync(mainPath, 'utf8'))
  const idx2 = JSON.parse(readFileSync(join(part, 'index.json'), 'utf8'))
  const byKey = new Map(main.entries.map(e => [e.key, e]))
  const owner = new Map(main.entries.map(e => [e.file, e.url]))
  for (const e of idx2.entries) {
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
  const part = `./.rs-${i}`
  rmSync(part, { recursive: true, force: true })
  const r = spawnSync('node', ['../../thirdparties/UIForge/tools/uiforge-archive.mjs', url, '--out-dir', part, '--explore', '--storage-state', './auth.json'],
    { env: { ...process.env, NODE_PATH }, encoding: 'utf8' })
  let total = '?'
  if (existsSync(join(part, 'index.json'))) { total = mergePart(part); rmSync(part, { recursive: true, force: true }) }
  console.log(`[${i + 1}/${urls.length}] ${url.replace('https://www.mochu.art', '') || '/'} total=${total}`)
}
