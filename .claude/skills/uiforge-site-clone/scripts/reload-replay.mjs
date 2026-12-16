#!/usr/bin/env node
// 刷新回放的 portless 路由：杀掉该站点现有的 portless/serve 进程，再用最新归档重新起，并验证真的可访问。
//
// 为什么需要它：
// 1) serve.mjs 启动时把 index.json 一次性载入内存 → 补抓/合并后不重启看不到新页面；
// 2) preview/register.mjs --start 只起新进程、不杀旧的 → 重复调用会叠进程、旧进程继续服务旧数据；
// 3) register --start 在 Windows 偶发「静默失败」：spawn 的子进程秒退、portless-serve.log 为 0 字节，
//    但 stdout 仍打印「启动 1 项」→ 用户点开就是 404。所以本脚本必须自己探测真实性。
//
// 用法（仓库根或任意目录）:
//   node .claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site <站点名> [--open] [--quiet]
import { spawnSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync, openSync } from 'node:fs'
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
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const site = val('--site')
const openBrowser = argv.includes('--open')
const quiet = argv.includes('--quiet')
if (!site) { console.error('用法: node reload-replay.mjs --site <站点名> [--open]'); process.exit(1) }

const REPO = (() => {
  let d = process.cwd()
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, 'preview/register.mjs'))) return d
    const up = join(d, '..')
    if (up === d) break
    d = up
  }
  return process.cwd()
})()

const isWin = process.platform === 'win32'
const ps = cmd => spawnSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' })
const sh = cmd => spawnSync('sh', ['-c', cmd], { encoding: 'utf8' })
const sleep = ms => spawnSync(isWin ? 'powershell' : 'sh', isWin ? ['-NoProfile', '-Command', `Start-Sleep -Milliseconds ${ms}`] : ['-c', `sleep ${ms / 1000}`])

/* ---------- 1) 停掉旧实例 ---------- */
function findPids() {
  const pids = new Set()
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // portless 路由进程命令行形如： "node" ".../portless/dist/cli.js" <site> node serve.mjs
  const pattern = `${esc(site)} node serve\\\\.mjs`
  if (isWin) {
    const r = ps(`Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '${pattern}' } | Select-Object -ExpandProperty ProcessId`)
    for (const line of (r.stdout || '').split('\n')) { const n = Number(line.trim()); if (Number.isInteger(n) && n > 0) pids.add(n) }
  } else {
    const r = sh(`pgrep -f "${site} node serve.mjs" || true`)
    for (const line of (r.stdout || '').split('\n')) { const n = Number(line.trim()); if (Number.isInteger(n) && n > 0) pids.add(n) }
  }
  // 兜底：portless 拉起的 serve 子进程命令行是裸 `node serve.mjs`（不带站点名），
  // 上面的模式匹配不到 → 旧实例会一直服务旧 index.json（症状：新抓的页面一直 204 空白）。
  // 用 portless 记录的端口反查监听 PID。
  try {
    const list = sh('portless list')
    const line = (list.stdout || '').split('\n').find(l => l.includes(`${site}.localhost`))
    const port = line && (line.match(/localhost:(\d+)/) || [])[1]
    if (port) {
      const ns = spawnSync(isWin ? 'netstat' : 'sh', isWin ? ['-ano'] : ['-c', 'netstat -ano'], { encoding: 'utf8' })
      for (const l of (ns.stdout || '').split('\n')) {
        const m = l.match(new RegExp(`127\\.0\\.0\\.1:${port}\\s.*LISTENING\\s+(\\d+)`))
        if (m) pids.add(Number(m[1]))
      }
    }
  } catch {}
  return [...pids]
}

const SITE_ROOTS = [join(REPO, 'workspace-game'), join(REPO, 'workspace')]
const siteRootOf = s => SITE_ROOTS.find(r => existsSync(join(r, s))) || SITE_ROOTS[1]
const killed = findPids()
for (const pid of killed) {
  if (isWin) spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { encoding: 'utf8' })
  else sh(`kill -9 ${pid} 2>/dev/null || true`)
}
if (!quiet) console.log(killed.length ? `  已停止旧回放进程: ${killed.join(', ')}` : '  没有在跑的旧回放进程')
if (killed.length) sleep(1200)

/* ---------- 2) 用 register 重启 ---------- */
const r = spawnSync(process.execPath, [join(REPO, 'preview/register.mjs'), '--site', site, '--start'], { encoding: 'utf8' })
const out = ((r.stdout || '') + (r.stderr || '')).trim()
if (!quiet) console.log(out.split('\n').filter(Boolean).slice(-4).join('\n'))

/* ---------- 3) 兜底手动拉起 ---------- */
function manualStartPortless(reason) {
  if (!quiet) console.log(`  ⚠ ${reason}，尝试手动拉起 portless`)
  const base = join(siteRootOf(site), site)
  const cands = existsSync(base) ? readdirSync(base).filter(d => existsSync(join(base, d, 'index.json'))) : []
  if (!cands.length) { console.error(`  ✖ 找不到 workspace-game/或 workspace/ 下 ${site} 含 index.json 的归档目录`); return false }
  cands.sort((a, b) => statSync(join(base, b, 'index.json')).mtimeMs - statSync(join(base, a, 'index.json')).mtimeMs)
  const archiveDir = join(base, cands[0])
  const logPath = join(base, 'portless-serve.log')
  try {
    const fd = openSync(logPath, 'a')
    const cli = portlessCliJs()
  const child = cli
    ? spawn(process.execPath, [cli, site, 'node', 'serve.mjs'], { cwd: archiveDir, detached: true, stdio: ['ignore', fd, fd], windowsHide: true })
    : spawn(`portless ${site} node serve.mjs`, { cwd: archiveDir, detached: true, shell: true, stdio: ['ignore', fd, fd], windowsHide: true })
    child.unref()
    if (!quiet) console.log(`  已手动拉起 portless（pid ${child.pid}）→ 日志 ${logPath}`)
    return true
  } catch (e) { console.error(`  ✖ 手动拉起失败: ${e.message}`); return false }
}

if (!/已启动 portless 路由/.test(out)) manualStartPortless('register 未报告启动成功')

/* ---------- 4) 读回 entry 并探测真实可访问性 ---------- */
let entryPath = '/'
try {
  const p = join(REPO, 'preview/sites.json')
  if (existsSync(p)) {
    const j = JSON.parse(readFileSync(p, 'utf8'))
    const list = Array.isArray(j) ? j : (j.sites || [])
    const s = list.find(x => (x.name || x.site) === site)
    if (s && s.entry) entryPath = s.entry
  }
} catch {}
const url = `https://${site}.localhost${entryPath}`

function probeOnce() {
  return new Promise(resolve => {
    const req = https.request({ host: `${site}.localhost`, path: entryPath, method: 'GET', rejectUnauthorized: false, timeout: 6000 }, res => {
      res.resume()
      resolve(res.statusCode || 0)
    })
    req.on('error', () => resolve(0))
    req.on('timeout', () => { req.destroy(); resolve(0) })
    req.end()
  })
}

async function waitReady(deadlineMs) {
  const t0 = Date.now()
  let code = 0
  while (Date.now() - t0 < deadlineMs) {
    code = await probeOnce()
    if (code >= 200 && code < 400) return code
    await new Promise(r => setTimeout(r, 800))
  }
  return code
}

let status = await waitReady(15000)
if (status < 200 || status >= 400) {
  // register 报成功但进程随即退出 / 或根本没起 —— 兜底再来一次
  manualStartPortless(`探测未通过（HTTP ${status || '无响应'}）`)
  await new Promise(r => setTimeout(r, 1500))
  status = await waitReady(20000)
}

if (status >= 200 && status < 400) {
  console.log(`\n  回放已刷新 → ${url}  (HTTP ${status})`)
  if (openBrowser) {
    if (isWin) spawnSync('cmd', ['/c', 'start', '""', url], { stdio: 'ignore' })
    else sh(`(xdg-open "${url}" || open "${url}") >/dev/null 2>&1 &`)
  }
} else {
  console.error(`\n  ✖ 回放刷新失败：${url} → HTTP ${status || '无响应'}`)
  console.error(`    排查步骤：`)
  console.error(`      1) portless list                       # 看 ${site}.localhost 路由是否注册`)
  console.error(`      2) tail workspace/或 workspace-game/${site}/portless-serve.log`)
  console.error(`      3) cd workspace-game/或 workspace/${site}/<归档目录> && portless ${site} node serve.mjs   # 前台跑看报错`)
  process.exitCode = 1
}
