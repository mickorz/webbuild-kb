#!/usr/bin/env node
// 克隆站点预览页的零依赖静态服务器
// 用法: node preview/serve.mjs [--port 8900]
//   → 浏览器打开 http://127.0.0.1:8900/
// 只服务 preview/ 目录，安全边界清晰；站点链接是 https://<站点名>.localhost（portless 域名）。
// 附加接口: GET /api/site/start?site=<name> —— 按需为该站启动 portless 回放（白名单限定，站名来自 sites.json）
import http from 'node:http'
import { readFile, readdir, mkdir } from 'node:fs/promises'
import { existsSync, openSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { extname, join, normalize, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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
const run = (cmd, args, opts) => spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] })
const capture = (child, limit = 4000) => new Promise(done => {
  let out = ''
  child.stdout.on('data', d => { if (out.length < limit) out += String(d) })
  child.stderr.on('data', d => { if (out.length < limit) out += String(d) })
  child.on('close', c => done({ code: c, out }))
  child.on('error', e => done({ code: -1, out: String(e) }))
})
const listRoutes = async () => { const r = await capture(run('portless', ['list'], { shell: process.platform === 'win32' })); return r.out }

// 在 workspace/<site>/ 下找含 serve.mjs 的目录（站点根优先，再找子目录）
async function findServeDir(site) {
  const base = join(WORKSPACE, site)
  if (!existsSync(base)) return null
  if (existsSync(join(base, 'serve.mjs'))) return base
  let names = []
  try { names = await readdir(base, { withFileTypes: true }) } catch { return null }
  for (const d of names) {
    if (!d.isDirectory()) continue
    const p = join(base, d.name)
    if (existsSync(join(p, 'serve.mjs'))) return p
  }
  return null
}

async function startSite(site) {
  // 白名单：只允许 sites.json 里登记的站点名，避免把接口变成任意命令执行
  let sites = []
  try { sites = JSON.parse(await readFile(join(HERE, 'sites.json'), 'utf8')) } catch {}
  if (!sites.some(s => s.name === site)) return { code: 400, body: { ok: false, error: 'unknown-site', site } }

  const routes = await listRoutes()
  if (routes.includes(site + '.localhost')) return { code: 200, body: { ok: true, already: true, url: 'https://' + site + '.localhost/' } }

  const dir = await findServeDir(site)
  if (!dir) return { code: 409, body: { ok: false, error: 'no-serve-mjs', site, hint: '该站归档不在此机器上，先运行采集（capture-*）或确认 workspace/' + site + ' 内容' } }

  await mkdir(dir, { recursive: true })
  const logFd = openSync(join(WORKSPACE, site, 'portless-serve.log'), 'a')
  const child = spawn('portless', [site, 'node', 'serve.mjs'], {
    cwd: dir, detached: true, shell: process.platform === 'win32', stdio: ['ignore', logFd, logFd]
  })
  child.unref()

  // 等路由真的注册上（portless 自己会分配端口），最多 ~20s
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 500))
    if ((await listRoutes()).includes(site + '.localhost')) {
      const entry = sites.find(s => s.name === site).entry || '/'
      const pathPart = entry.startsWith('/') ? entry : '/' + entry
      return { code: 200, body: { ok: true, url: 'https://' + site + '.localhost' + pathPart, dir } }
    }
  }
  return { code: 504, body: { ok: false, error: 'start-timeout', site, dir, hint: '看 workspace/' + site + '/portless-serve.log' } }
}

http.createServer(async (req, res) => {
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
}).on('error', err => {
  if (err.code === 'EADDRINUSE') console.error('\n  port ' + PORT + ' busy — retry:  PORT=' + (PORT + 1) + ' node preview/serve.mjs\n')
  else console.error('\n  preview server error: ' + err.message + '\n')
  process.exit(1)
}).listen(PORT, HOST, () => console.log('\n  克隆站点预览 → http://' + (HOST === '127.0.0.1' ? 'localhost' : HOST) + ':' + PORT + '/\n'))
