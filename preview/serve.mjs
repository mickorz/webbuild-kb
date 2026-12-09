#!/usr/bin/env node
// 克隆站点预览页的零依赖静态服务器
// 用法: node preview/serve.mjs [--port 8900]
//   → 浏览器打开 http://127.0.0.1:8900/
// 只服务 preview/ 目录，安全边界清晰；站点链接是 https://<站点名>.localhost（portless 域名）。
// 附加接口: GET /api/site/start?site=<name> —— 按需为该站启动 portless 回放（白名单限定，站名来自 sites.json）
// 作为模块使用: import { startServer } from './serve.mjs' → const { url, close } = await startServer({ port })
//   （桌面端 Electron 主进程直接内嵌本服务，不再额外 spawn node 进程）
import http from 'node:http'
import https from 'node:https'
import { readFile, readdir, mkdir } from 'node:fs/promises'
import { existsSync, openSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { extname, join, normalize, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// 定位全局 portless 的 cli.js，直接 node 执行，避免经 cmd.exe 多一层进程
function portlessCliJs() {
  try {
    const root = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', windowsHide: true, shell: true })
    const p = join((root.stdout || '').trim(), 'portless', 'dist', 'cli.js')
    if (existsSync(p)) return p
  } catch {}
  return null
}

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')
const WORKSPACE = join(REPO, 'workspace')
const argv = process.argv.slice(2)
const portIdx = argv.indexOf('--port')
const PORT = Number(portIdx >= 0 ? argv[portIdx + 1] : (process.env.PORT || 8900))
const HOST = process.env.HOST || '127.0.0.1'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
}

const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(obj))
}

// —— 按需启动某站的 portless 回放 ——
const run = (cmdLine) => spawn(cmdLine, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] })
const capture = (child, limit = 4000) => new Promise(done => {
  let out = ''
  child.stdout.on('data', d => { if (out.length < limit) out += String(d) })
  child.stderr.on('data', d => { if (out.length < limit) out += String(d) })
  child.on('close', c => done({ code: c, out }))
  child.on('error', e => done({ code: -1, out: String(e) }))
})
const listRoutes = async () => { const r = await capture(run('portless list')); return r.out }

// 启动后真正的就绪判据：拿目标 URL 打一次 HTTPS（忽略自签证书）。
// 只看 portless list 不够——路由已注册但应用还没监听时也会出现（表现为浏览器 502）。
// 注意：只认 2xx/3xx。portless 对「路由在但上游死」返回 404，若把 4xx 也当就绪，
// 接口会在应用真正起来前误报 ok，用户点开就是 404（本次踩过的坑）。
const httpsOk = (url, timeoutMs = 4000) => new Promise(done => {
  let settled = false
  const finish = v => { if (!settled) { settled = true; done(v) } }
  const req = https.get(url, { rejectUnauthorized: false, timeout: timeoutMs }, res => {
    res.resume()
    finish(res.statusCode >= 200 && res.statusCode < 400)
  })
  req.on('timeout', () => { req.destroy(); finish(false) })
  req.on('error', () => finish(false))
})

// 服务端探测：拉一次页面头和开头内容。不受 CORS 限制（浏览器侧探测对不发 CORS 头的站点会误报）。
const httpsFetchHead = (url, timeoutMs = 4000, maxBytes = 65536) => new Promise(done => {
  let settled = false
  const finish = v => { if (!settled) { settled = true; done(v) } }
  const req = https.get(url, { rejectUnauthorized: false, timeout: timeoutMs }, res => {
    let buf = ''
    res.setEncoding('utf8')
    res.on('data', chunk => { if (buf.length < maxBytes) buf += chunk })
    res.on('end', () => finish({ ok: res.statusCode >= 200 && res.statusCode < 400, status: res.statusCode, text: buf }))
    res.on('error', () => finish({ ok: false, status: 0, text: buf }))
  })
  req.on('timeout', () => { req.destroy(); finish({ ok: false, status: 0, text: '' }) })
  req.on('error', () => finish({ ok: false, status: 0, text: '' }))
})

// 在 workspace/<site>/ 下找「可独立启动」的回放目录：必须同时有 serve.mjs 与 index.json。
// 只看 serve.mjs 不够：站点根目录可能留了—份需要同目录 index.json 的 serve.mjs 副本，
// 在根目录启动会因 ENOENT 立即崩溃（gameuidatabase 就是这样）。
async function findServeDir(site) {
  const base = join(WORKSPACE, site)
  if (!existsSync(base)) return null
  const usable = dir => existsSync(join(dir, 'serve.mjs')) && existsSync(join(dir, 'index.json'))
  if (usable(base)) return base
  let names = []
  try { names = await readdir(base, { withFileTypes: true }) } catch { return null }
  for (const d of names) {
    if (!d.isDirectory()) continue
    const p = join(base, d.name)
    if (usable(p)) return p
  }
  return null
}

async function startSite(site) {
  // 白名单：只允许 sites.json 里登记的站点名，避免把接口变成任意命令执行
  let sites = []
  try { sites = JSON.parse(await readFile(join(HERE, 'sites.json'), 'utf8')) } catch {}
  if (!sites.some(s => s.name === site)) return { code: 400, body: { ok: false, error: 'unknown-site', site } }

  const routes = await listRoutes()
  if (routes.includes(site + '.localhost')) {
    // 路由已注册 ≠ 服务活着：serve 进程可能已被杀/超时退出（portless 对「路由在但上游死」返 404）。
    // 先探测 entry；不通就清掉该路由，走下面的完整启动流程。
    const entry0 = (sites.find(s => s.name === site)?.entry) || '/'
    const url0 = 'https://' + site + '.localhost' + (entry0.startsWith('/') ? entry0 : '/' + entry0)
    if (await httpsOk(url0)) return { code: 200, body: { ok: true, already: true, url: 'https://' + site + '.localhost/' } }
    if (!quietMode()) {
      try {
        const shim = process.platform === 'win32' ? 'portless.cmd' : 'portless'
        const shimDir = process.env.APPDATA ? null : null
      } catch {}
    }
    // 清理残留：杀该站点旧的 serve 进程 + 删 pid 文件，然后走完整启动流程
    const meta0 = sites.find(s => s.name === site)
    const dir0 = meta0?.serveDir ? resolve(REPO, meta0.serveDir) : await findServeDir(site)
    const logDir0 = meta0?.serveDir ? dir0 : join(WORKSPACE, site)
    const pidFile0 = join(logDir0, 'portless-serve.pid')
    try {
      const oldPid = Number(readFileSync(pidFile0, 'utf8').trim())
      if (oldPid) { try { process.kill(oldPid, 0); process.kill(oldPid) } catch {} }
    } catch {}
    try { rmSync(pidFile0, { force: true }) } catch {}
  }

  const meta = sites.find(s => s.name === site)
  // 站点可自带启动描述（serveDir/serveCmd）：用于归档不在本机、但仓库内有等价可服务产物的场景
  const dir = meta.serveDir ? resolve(REPO, meta.serveDir) : await findServeDir(site)
  if (!dir || !existsSync(dir)) return { code: 409, body: { ok: false, error: 'no-serve-target', site, hint: '该站归档不在此机器上：先运行采集（capture-*），或在 sites.json 里用 serveDir/serveCmd 指明可用产物' } }
  const serveCmd = meta.serveCmd || 'node serve.mjs'

  await mkdir(dir, { recursive: true })
  const logDir = meta.serveDir ? dir : join(WORKSPACE, site)
  const logFd = openSync(join(logDir, 'portless-serve.log'), 'a')
  // 清理上次启动但路由已消失的子进程（否则重复点击会堆积僵尸监听）
  const pidFile = join(logDir, 'portless-serve.pid')
  try {
    const oldPid = Number(readFileSync(pidFile, 'utf8').trim())
    if (oldPid) { try { process.kill(oldPid, 0); process.kill(oldPid) } catch {} }
  } catch {}
  // windowsHide: 从预览页「打开」按钮按需启动时不弹命令行窗口
  // 直接用 node 跑 portless 的 cli.js，避免经 cmd.exe 多一层进程（每站点少一个 cmd）
  const cli = portlessCliJs()
  const child = cli
    ? spawn(process.execPath, [cli, site, ...serveCmd.split(/\s+/)], { cwd: dir, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true })
    : spawn('portless ' + site + ' ' + serveCmd, { cwd: dir, detached: true, shell: true, stdio: ['ignore', logFd, logFd], windowsHide: true })
  child.unref()
  try { writeFileSync(pidFile, String(child.pid)) } catch {}

  // 等它真的能返回页面（不只等路由注册），最多 ~24s；python/node 启动慢时不会误报 502
  const entryPath = meta.entry || '/'
  const url = 'https://' + site + '.localhost' + (entryPath.startsWith('/') ? entryPath : '/' + entryPath)
  for (let i = 0; i < 48; i++) {
    await new Promise(r => setTimeout(r, 500))
    if (await httpsOk(url)) {
      return { code: 200, body: { ok: true, url, dir } }
    }
  }
  return { code: 504, body: { ok: false, error: 'start-timeout', site, dir, url, hint: '看 ' + join(logDir, 'portless-serve.log') + '（应用可能未监听 PORT，或启动报错）' } }
}

function createApp() {
  return http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])

  // 按需启动接口（同一源，避免额外 CORS 配置）
  if (urlPath === '/api/site/start') {
    const site = new URL(req.url, 'http://localhost').searchParams.get('site') || ''
    try {
      const out = await startSite(site)
      return json(res, out.code, out.body)
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e).slice(0, 200) })
    }
  }

  // 状态探测接口：由服务端拉页面（不受 CORS 限制，可校验 marker）
  if (urlPath === '/api/site/status') {
    try {
      const site = new URL(req.url, 'http://localhost').searchParams.get('site') || ''
      let sites = []
      try { sites = JSON.parse(await readFile(join(HERE, 'sites.json'), 'utf8')) } catch {}
      const meta = sites.find(s => s.name === site)
      if (!meta) return json(res, 400, { ok: false, error: 'unknown-site', site })
      const entryPath = meta.entry || '/'
      const url = 'https://' + site + '.localhost' + (entryPath.startsWith('/') ? entryPath : '/' + entryPath)
      const r = await httpsFetchHead(url, 3000)
      const markerHit = meta.marker ? r.text.includes(meta.marker) : true
      const ok = r.ok && markerHit
      return json(res, 200, { ok, status: r.status, marker: !!meta.marker, markerHit, url })
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e).slice(0, 200) })
    }
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '')
  // 防目录穿越：规范化后必须仍在 preview/ 内
  const abs = normalize(join(HERE, rel))
  if (!abs.startsWith(HERE)) { res.writeHead(403); return res.end('forbidden') }
  try {
    const buf = await readFile(abs)
    res.writeHead(200, {
      'content-type': TYPES[extname(abs).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    })
    res.end(buf)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found: ' + urlPath)
  }
  })
}

// 作为模块导出：启动到指定端口，返回访问地址与关闭方法
export function startServer({ port = PORT, host = HOST } = {}) {
  return new Promise((resolve, reject) => {
    const server = createApp()
    server.once('error', reject)
    server.listen(port, host, () => {
      const base = 'http://' + (host === '127.0.0.1' ? 'localhost' : host) + ':' + port
      resolve({ url: base + '/', port, close: () => new Promise(r => server.close(r)) })
    })
  })
}

// 直接运行时（node preview/serve.mjs）保持原 CLI 行为
const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isCli) createApp().on('error', err => {
  if (err.code === 'EADDRINUSE') console.error('\n  port ' + PORT + ' busy — retry:  PORT=' + (PORT + 1) + ' node preview/serve.mjs\n')
  else console.error('\n  preview server error: ' + err.message + '\n')
  process.exit(1)
}).listen(PORT, HOST, () => console.log('\n  克隆站点预览 → http://' + (HOST === '127.0.0.1' ? 'localhost' : HOST) + ':' + PORT + '/\n'))
