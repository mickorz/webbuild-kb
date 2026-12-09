#!/usr/bin/env node
// 批量管理所有站点的回放：后台启动（不弹命令行窗口）/ 停止 / 查看状态。
//
// 为什么需要它：portless 的路由是「每站一个常驻进程」，手动跑 `portless <name> node serve.mjs`
// 是前台阻塞命令，会弹一个命令行窗口并一直占着 —— 站多了就是一堆窗口。
// 本脚本统一用 detached + windowsHide + 日志重定向，只在后台跑。
//
// 用法（仓库根）:
//   node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs status
//   node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs start [--only a,b,c]
//   node .claude/skills/uiforge-site-clone/scripts/replay-all.mjs stop  [--only a,b,c]
import { spawnSync, spawn } from 'node:child_process'
import { existsSync, readdirSync, openSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import https from 'node:https'

// 定位全局 portless 的 cli.js，直接 node 执行，避免经 cmd.exe 多一层进程
function portlessCliJs() {
  try {
    const root = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', windowsHide: true, shell: true })
    const p = join((root.stdout || '').trim(), 'portless', 'dist', 'cli.js')
    if (existsSync(p)) return p
  } catch {}
  return null
}

const argv = process.argv.slice(2)
const cmd = argv[0]
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const only = val('--only') ? val('--only').split(',').map(s => s.trim()).filter(Boolean) : null

const REPO = (() => {
  let d = process.cwd()
  for (let i = 0; i < 8; i++) { if (existsSync(join(d, 'preview/register.mjs'))) return d; const up = join(d, '..'); if (up === d) break; d = up }
  return process.cwd()
})()
const WS = join(REPO, 'workspace')
const isWin = process.platform === 'win32'

/* 找有归档的站点 + 它的归档目录 */
// 选真正的归档目录，不要选到 fill-routes 残留的碎片（archive-fill-*/archive-part-* 等）。
// 规则：① 优先与站点同名的 archive-<name> ② 否则取 index.json 条目最多的 ③ 排除已知碎片前缀。
function pickArchive(base, name) {
  let dirs = []
  try { dirs = readdirSync(base).filter(d => existsSync(join(base, d, 'index.json')) && existsSync(join(base, d, 'serve.mjs'))) } catch { return null }
  const isFragment = d => /^(archive-fill-|archive-part-|\.part|part-)/.test(d)
  const named = dirs.find(d => d === `archive-${name}` || d === 'archive')
  if (named) return named
  const real = dirs.filter(d => !isFragment(d))
  const pool = real.length ? real : dirs
  const countOf = d => { try { return JSON.parse(readFileSync(join(base, d, 'index.json'), 'utf8')).count || 0 } catch { return 0 } }
  pool.sort((a, b) => countOf(b) - countOf(a))
  return pool[0] || null
}

function sites() {
  const out = []
  for (const name of readdirSync(WS, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
    const base = join(WS, name)
    const picked = pickArchive(base, name)
    if (!picked) continue
    out.push({ name, dir: join(base, picked), log: join(base, 'portless-serve.log') })
  }
  return out.filter(s => !only || only.includes(s.name))
}

function pidsFor(name) {
  const pids = new Set()
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (isWin) {
    const r = spawnSync('powershell', ['-NoProfile', '-Command',
      `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '${esc} node serve\\.mjs' } | Select-Object -ExpandProperty ProcessId`], { encoding: 'utf8' })
    for (const l of (r.stdout || '').split('\n')) { const n = Number(l.trim()); if (Number.isInteger(n) && n > 0) pids.add(n) }
  } else {
    const r = spawnSync('sh', ['-c', `pgrep -f "${name} node serve.mjs" || true`], { encoding: 'utf8' })
    for (const l of (r.stdout || '').split('\n')) { const n = Number(l.trim()); if (Number.isInteger(n) && n > 0) pids.add(n) }
  }
  return [...pids]
}

function probe(name) {
  return new Promise(resolve => {
    const req = https.request({ host: `${name}.localhost`, path: '/', method: 'GET', rejectUnauthorized: false, timeout: 4000 }, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0)); req.on('timeout', () => { req.destroy(); resolve(0) }); req.end()
  })
}

function killAll(name) {
  const killed = []
  for (const pid of pidsFor(name)) {
    if (isWin) { if (spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { encoding: 'utf8' }).status === 0) killed.push(pid) }
    else spawnSync('sh', ['-c', `kill -9 ${pid} 2>/dev/null || true`])
  }
  return killed
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

if (cmd === 'status') {
  const list = sites()
  console.log(`共 ${list.length} 个有归档的站点\n`)
  console.log('站点'.padEnd(18) + '进程    HTTP')
  for (const s of list) {
    const pids = pidsFor(s.name)
    const code = pids.length ? await probe(s.name) : 0
    console.log(s.name.padEnd(18) + String(pids.length).padEnd(8) + (code ? String(code) : '—'))
  }
  const win = spawnSync('powershell', ['-NoProfile', '-Command', "(Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }).Count"], { encoding: 'utf8' })
  console.log(`\n可见命令行窗口: ${(win.stdout || '0').trim()} 个（应为 0）`)
  process.exit(0)
}

if (cmd === 'stop') {
  for (const s of sites()) {
    const k = killAll(s.name)
    console.log(`${s.name.padEnd(18)} ${k.length ? '已停止 ' + k.join(',') : '未在运行'}`)
  }
  process.exit(0)
}

if (cmd === 'start') {
  const list = sites()
  let ok = 0, fail = []
  for (const s of list) {
    if (pidsFor(s.name).length && (await probe(s.name)) === 200) { console.log(`${s.name.padEnd(18)} 已在运行 (200)`); ok++; continue }
    killAll(s.name)
    await sleep(300)
    const fd = openSync(s.log, 'a')
    // 直接 node 执行 portless 的 cli.js，不经 cmd.exe（少一层进程，也不占控制台）
    const cli = portlessCliJs()
    const child = cli
      ? spawn(process.execPath, [cli, s.name, 'node', 'serve.mjs'], { cwd: s.dir, detached: true, stdio: ['ignore', fd, fd], windowsHide: true })
      : spawn(`portless ${s.name} node serve.mjs`, { cwd: s.dir, detached: true, shell: true, stdio: ['ignore', fd, fd], windowsHide: true })
    child.unref()
    let code = 0
    for (let i = 0; i < 12; i++) { await sleep(800); code = await probe(s.name); if (code >= 200 && code < 400) break }
    if (code >= 200 && code < 400) { console.log(`${s.name.padEnd(18)} 已启动 (${code}) pid ${child.pid}`); ok++ }
    else { console.log(`${s.name.padEnd(18)} 启动失败 → 看 ${s.log}`); fail.push(s.name) }
  }
  console.log(`\n完成: ${ok} 个正常${fail.length ? '，失败: ' + fail.join(', ') : ''}`)
  process.exit(fail.length ? 1 : 0)
}

console.error('用法: node replay-all.mjs status|start|stop [--only a,b,c]')
process.exit(1)
