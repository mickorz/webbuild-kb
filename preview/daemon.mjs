#!/usr/bin/env node
// 预览页后台守护（daemon）：把 preview 静态服务托管成可管理的后台进程
//
// 用法:
//   node preview/daemon.mjs start     # 默认启动 preview（幂等：已在跑则直接返回）
//   node preview/daemon.mjs status    # 进程 + 健康检查（不只看 pid，真的 HTTP 探一下）
//   node preview/daemon.mjs restart
//   node preview/daemon.mjs stop
//   node preview/daemon.mjs log [-f]  # 查看日志（-f 跟随）
//   node preview/daemon.mjs run       # 前台运行（调试用，等同直接跑 serve.mjs）
//
// 状态文件在 preview/.run/（pid + 日志，不入库）。仅使用 Node 内置能力，无第三方依赖。
// 注意：stop 只结束本脚本记录的 pid，绝不做 taskkill /IM node.exe 这类全量杀进程。
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const RUN_DIR = join(HERE, '.run')
const PID_FILE = join(RUN_DIR, 'preview.pid')
const LOG_FILE = join(RUN_DIR, 'preview.log')
const SERVE = join(HERE, 'serve.mjs')
const PORT = Number(process.env.PORT || 8900)
const BASE = 'http://127.0.0.1:' + PORT + '/'

const readPid = () => {
  try { const n = Number(readFileSync(PID_FILE, 'utf8').trim()); return Number.isFinite(n) && n > 0 ? n : null } catch { return null }
}
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
const health = async (timeoutMs = 1200) => {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await fetch(BASE, { cache: 'no-store', signal: ctrl.signal })
    return { ok: r.ok, status: r.status }
  } catch (e) {
    return { ok: false, status: 0, error: String(e).slice(0, 60) }
  } finally { clearTimeout(t) }
}

async function start() {
  mkdirSync(RUN_DIR, { recursive: true })
  const pid = readPid()
  if (pid && alive(pid)) {
    const h = await health()
    console.log('preview 已在运行 (pid ' + pid + ', 健康: ' + (h.ok ? 'http ' + h.status : '无响应') + ')')
    if (!h.ok) console.log('  提示：进程在但无响应，可执行 restart 重启')
    return 0
  }
  const fd = openSync(LOG_FILE, 'a')
  const child = spawn(process.execPath, [SERVE, '--port', String(PORT)], {
    cwd: HERE, detached: true, stdio: ['ignore', fd, fd], env: { ...process.env }
  })
  child.unref()
  writeFileSync(PID_FILE, String(child.pid))
  // 等它真的能响应，再报告成功（避免「启动了但端口被占」被当成 ok）
  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 200))
    const h = await health(800)
    if (h.ok) {
      console.log('preview 已启动: ' + BASE + '  (pid ' + child.pid + ')')
      console.log('日志: ' + LOG_FILE)
      return 0
    }
  }
  console.error('preview 启动失败或无响应，日志末尾：')
  tailLog(20)
  return 1
}

async function stop() {
  const pid = readPid()
  if (!pid) { console.log('未发现 pid 记录（可能未启动）'); return 0 }
  if (!alive(pid)) {
    console.log('pid ' + pid + ' 已不存在，清理记录')
    try { writeFileSync(PID_FILE, '') } catch {}
    return 0
  }
  try { process.kill(pid) } catch (e) { console.error('结束进程失败: ' + e.message); return 1 }
  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 200))
    if (!alive(pid)) {
      try { writeFileSync(PID_FILE, '') } catch {}
      console.log('preview 已停止 (pid ' + pid + ')')
      return 0
    }
  }
  console.error('进程 ' + pid + ' 仍在运行，请手动检查')
  return 1
}

async function status() {
  const pid = readPid()
  const h = await health()
  if (!pid) {
    console.log('preview: 未启动（无 pid 记录）' + (h.ok ? '  但 ' + BASE + ' 有响应，可能是其他方式启动的实例' : ''))
    return h.ok ? 0 : 3
  }
  const live = alive(pid)
  console.log('preview: ' + (live ? '进程存活' : '进程已退出') + ' (pid ' + pid + ')')
  console.log('健康检查: ' + (h.ok ? 'http ' + h.status : '无响应' + (h.error ? ' (' + h.error + ')' : '')))
  console.log('地址: ' + BASE)
  console.log('日志: ' + LOG_FILE + (existsSync(LOG_FILE) ? ' (' + statSync(LOG_FILE).size + ' bytes)' : ' (尚未生成)'))
  return live && h.ok ? 0 : 1
}

function tailLog(n = 40) {
  if (!existsSync(LOG_FILE)) { console.log('(无日志)'); return }
  const lines = readFileSync(LOG_FILE, 'utf8').trimEnd().split('\n')
  console.log(lines.slice(-n).join('\n'))
}

const cmd = (process.argv[2] || 'start').toLowerCase()
let code = 0
if (cmd === 'start') code = await start()
else if (cmd === 'stop') code = await stop()
else if (cmd === 'restart') { await stop(); code = await start() }
else if (cmd === 'status') code = await status()
else if (cmd === 'log') {
  tailLog()
  if (process.argv.includes('-f')) {
    console.log('--- 跟随日志（Ctrl+C 退出）---')
    let size = existsSync(LOG_FILE) ? statSync(LOG_FILE).size : 0
    setInterval(() => {
      if (!existsSync(LOG_FILE)) return
      const s = statSync(LOG_FILE).size
      if (s > size) {
        const buf = readFileSync(LOG_FILE)
        process.stdout.write(buf.subarray(size).toString('utf8'))
        size = s
      }
    }, 500)
  }
} else if (cmd === 'run') {
  const child = spawn(process.execPath, [SERVE, '--port', String(PORT)], { cwd: HERE, stdio: 'inherit' })
  child.on('exit', c => process.exit(c ?? 0))
} else {
  console.error('用法: node preview/daemon.mjs [start|stop|restart|status|log [-f]|run]')
  code = 1
}
if (cmd !== 'log' || !process.argv.includes('-f')) process.exitCode = code
