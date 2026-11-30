#!/usr/bin/env node
// 克隆站点预览页的零依赖静态服务器
// 用法: node preview/serve.mjs [--port 8900]
//   → 浏览器打开 http://127.0.0.1:8900/
// 只服务 preview/ 目录，安全边界清晰；站点链接是 https://<站点名>.localhost（portless 域名）。
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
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

http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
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
