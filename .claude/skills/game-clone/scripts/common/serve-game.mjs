#!/usr/bin/env node
// 本地离线游戏静态服务（零依赖）：把录制下来的游戏目录跑起来
//
// 用法:
//   node scripts/common/serve-game.mjs [--dir ./game-local] [--port 8911] [--no-open]
//   portless <游戏名> node scripts/common/serve-game.mjs --dir <游戏目录> --no-open
//     （portless 会注入 PORT，本脚本自动采用；得到一个稳定的 https://<游戏名>.localhost）
//
// 关键点（都是踩过的坑）:
//   - 必须用 http:// 打开，file:// 下 ES module 与 fetch 会被浏览器禁掉
//   - .mjs 必须映射 text/javascript，否则浏览器当文件下载
//   - .wasm 必须映射 application/wasm，否则 WebAssembly 实例化失败
//   - 找不到的路径按 404 打印出来，方便定位漏采的资源
import http from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, resolve, normalize } from 'node:path'
import { execFile } from 'node:child_process'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

const ROOT = resolve(val('--dir') || './game-local')
// 优先级：--port 显式指定 > PORT 环境变量（portless 注入）> 默认 8911
const PORT = Number(val('--port') || process.env.PORT || 8911)
const HOST = '127.0.0.1'
const OPEN = !has('--no-open')

if (!existsSync(ROOT)) {
  console.error('目录不存在:', ROOT, '\n先运行 capture-game.mjs 录制，或用 --dir 指定游戏目录')
  process.exit(1)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream'
}

let notFound = 0
http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  if (urlPath === '/' || urlPath === '') urlPath = '/_local.html'
  const abs = normalize(join(ROOT, urlPath))
  if (!abs.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden') }
  try {
    if (existsSync(abs) && statSync(abs).isDirectory()) urlPath = urlPath.replace(/\/?$/, '/') + 'index.html'
    const file = existsSync(abs) && statSync(abs).isDirectory() ? join(abs, 'index.html') : abs
    const body = readFileSync(file)
    res.writeHead(200, {
      'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    })
    res.end(body)
  } catch {
    notFound++
    console.error('  404', urlPath, '（累计 ' + notFound + ' 个，缺的就是没采到的资源）')
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('404: ' + urlPath)
  }
}).on('error', err => {
  if (err.code === 'EADDRINUSE') console.error('\n端口 ' + PORT + ' 被占用，换一个: --port ' + (PORT + 1) + '\n')
  else console.error('\n服务错误: ' + err.message + '\n')
  process.exit(1)
}).listen(PORT, HOST, () => {
  const url = 'http://' + HOST + ':' + PORT + '/'
  console.log('\n离线游戏服务: ' + url + '\n目录: ' + ROOT + '\n（404 会打印在控制台，用来定位漏采资源）\n')
  if (OPEN) {
    // Windows: start；macOS: open；Linux: xdg-open
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]
    execFile(cmd[0], cmd[1], () => {})
  }
})
