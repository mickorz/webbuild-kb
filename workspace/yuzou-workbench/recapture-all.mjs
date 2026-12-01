// 逐 URL 重采（每个 URL 前先重新登录）：yuzou 的会话 TTL 很短，
// 批量采集跑到一半就会全部落到 /login，导致 API 数据缺失。
// 用法: node recapture-all.mjs [urls.txt] [archive-yuzou]
import { readFileSync, writeFileSync, existsSync, rmSync, cpSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'

const urlFile = process.argv[2] || 'urls.txt'
const out = process.argv[3] || 'archive-yuzou'
const urls = [...new Set((readFileSync(urlFile, 'utf8').match(/https:\/\/[^\s'\"]+/g) || []))]
const TOOL = '../../thirdparties/UIForge/tools/uiforge-archive.mjs'
const common = process.env.NODE_PATH || join(process.cwd(), '..', 'common')

// 合并单个 part 到主归档（同 key 覆盖，文件直接复制）
function mergePart(part) {
  const mainPath = join(out, 'index.json')
  const main = existsSync(mainPath) ? JSON.parse(readFileSync(mainPath, 'utf8')) : null
  const idx = JSON.parse(readFileSync(join(part, 'index.json'), 'utf8'))
  if (!main) {
    cpSync(part, out, { recursive: true })
    return idx.count
  }
  const byKey = new Map(main.entries.map(e => [e.key, e]))
  for (const e of idx.entries) byKey.set(e.key, e)
  main.entries = [...byKey.values()]
  main.count = main.entries.length
  // 文件复制：同名覆盖（HTML 用唯一名避免不同路由互相覆盖）
  const owner = new Map(main.entries.map(e => [e.file, e.url]))
  cpSync(join(part, 'files'), join(out, 'files'), { recursive: true })
  writeFileSync(mainPath, JSON.stringify(main, null, 2))
  return main.count
}

for (const [i, url] of urls.entries()) {
  const tag = `[${i + 1}/${urls.length}] ${url.replace('https://yuzoudiyigongzuotai.cn', '') || '/'}`
  const login = spawnSync('node', ['login-capture-local.mjs'], { encoding: 'utf8' })
  const loggedIn = /storageState 已保存/.test(login.stdout || '')
  const part = `./.part-${i}`
  rmSync(part, { recursive: true, force: true })
  const r = spawnSync('node', [TOOL, url, '--out-dir', part, '--explore', '--storage-state', './auth.json'], {
    env: { ...process.env, NODE_PATH: common }, encoding: 'utf8',
  })
  const recorded = ((r.stdout || '').match(/recorded\s+\x1b\[32m(\d+)/) || [])[1] || '?'
  let count = '?'
  if (existsSync(join(part, 'index.json'))) { count = mergePart(part); rmSync(part, { recursive: true, force: true }) }
  console.log(`${tag} login=${loggedIn ? 'ok' : 'FAIL'} recorded=${recorded} total=${count}`)
}
