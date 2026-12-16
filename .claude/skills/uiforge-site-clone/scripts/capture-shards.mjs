#!/usr/bin/env node
// 分片并行抓一批 URL：分片数受 config.json 的 maxConcurrentEgoPages 封顶（本机 5），
// 每片独立 out-dir（UIForge 批量模式自带 .ego-done 断点续抓），全部跑完后合并 + 关掉残留 space。
//
// 用法（workspace/<站点>/ 下执行）：
//   node <skill>/scripts/capture-shards.mjs --urls ./urls.txt --out-dir ./archive-site [--ego]
//     [--shards 5] [--per-url] [--state ./auth.json] [--explore] [--no-merge] [--max-count N]
//
// --per-url：每个 URL 单独一个进程（默认是每片一个进程跑批量）。UIForge 的 --ego 批量模式
// 在某些站点上会卡在第二个 URL（batch 进程永不返回），--per-url 用「一进程一 URL」绕开，
// 代价是多 ~8s/页 的进程启动开销。
//
// 退出码: 0 成功 / 1 参数或环境问题 / 2 有分片失败（仍会合并已抓到的部分）
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { execFile, spawnSync } from 'node:child_process'
import { join, dirname, resolve, delimiter, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { maxEgoPages, cleanupEnabled } from './lib/ego-config.mjs'
import { listAgentSpaces, closeSpaces } from './lib/ego-spaces.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

const urlsFile = val('--urls')
const outDir = resolve(val('--out-dir') || './archive')
if (!urlsFile || !existsSync(urlsFile)) { console.error('用法: --urls <清单文件> --out-dir <归档目录> [--ego]'); process.exit(1) }
const cap = maxEgoPages()
const shards = Math.max(1, Math.min(cap, Number(val('--shards') || cap)))
const ego = has('--ego')
const state = val('--state')
const explore = has('--explore')
const noMerge = has('--no-merge')
const noLocalize = has('--no-localize')
const perUrl = has('--per-url')

function findRepoRoot(start) {
  let d = start
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, 'thirdparties/UIForge/tools/uiforge-archive.mjs'))) return d
    const up = dirname(d)
    if (up === d) break
    d = up
  }
  return null
}
const REPO = findRepoRoot(process.cwd()) || findRepoRoot(HERE)
if (!REPO) { console.error('找不到仓库根（thirdparties/UIForge/tools/uiforge-archive.mjs）'); process.exit(1) }
const TOOL = join(REPO, 'thirdparties/UIForge/tools/uiforge-archive.mjs')
const MERGE = join(HERE, 'fast-merge.mjs')
const CLEANUP = join(HERE, 'ego-cleanup.mjs')
const LOCALIZE = join(HERE, 'localize-origin.mjs')

// 站点目录可能在 workspace/<site> 或 workspace-game/<site>（游戏站）：两条布局都要能找到 workspace/common 里的 playwright
const PW = [join(process.cwd(), '..', 'common'), join(process.cwd(), 'common'), join(process.cwd(), '..', 'workspace', 'common'), join(process.cwd(), '..', '..', 'workspace', 'common'), process.cwd()]
  .find(d => existsSync(join(d, 'node_modules', 'playwright')))
const ENV = { ...process.env, ...(PW ? { NODE_PATH: [PW, process.env.NODE_PATH].filter(Boolean).join(delimiter) } : {}) }

const urls = [...new Set(readFileSync(urlsFile, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean))]
  .slice(0, Number(val('--max-count') || Infinity))
  .filter(u => {
    // 绝对不能把 .js/.css/.woff 这类静态资源当页面导航：浏览器会把响应包成 HTML 文档，
    // 归档里就多一条「URL 是 .js、内容是首页 HTML」的伪条目 → 回放时报
    // "Failed to fetch dynamically imported module" → 页面直接进入 Something went wrong。
    // 资源要靠它所属页面的子资源请求自然录下来。
    if (/\.(js|mjs|css|woff2?|map)(\?|$)/.test(u)) { console.log('  跳过静态资源 URL（请抓引用它的页面）：' + u); return false }
    return true
  })
const groups = Array.from({ length: Math.min(shards, urls.length) }, () => [])
urls.forEach((u, i) => groups[i % groups.length].push(u))
mkdirSync('tiers', { recursive: true })
const parts = perUrl
  ? urls.map((u, i) => ({ file: null, url: u, dir: `${outDir}-u${i + 1}`, urls: 1 }))
  : groups.map((g, i) => {
    const f = resolve(`tiers/shard-${i + 1}.txt`)
    writeFileSync(f, g.join('\n') + '\n')
    return { file: f, dir: `${outDir}-part${i + 1}`, urls: g.length }
  })

console.log(`capture-shards: ${urls.length} 个 URL → ${perUrl ? `每 URL 一进程，${shards} 路并发` : `${parts.length} 片`}（并发上限 ${cap}${ego ? '，ego 引擎' : ''}）`)
const t0 = Date.now()

// 工作队列：perUrl 时候单个进程只抓一个 URL，保持并发数不超过 cap
function runOne(p, i) {
  return new Promise(res => {
    const args = perUrl ? [TOOL, p.url, '--out-dir', p.dir] : [TOOL, '--urls', p.file, '--out-dir', p.dir]
    if (ego) args.push('--ego')
    if (state && existsSync(state)) args.push('--storage-state', state)
    if (explore) args.push('--explore')
    const child = execFile(process.execPath, args, { env: ENV, maxBuffer: 1 << 26 }, (err, stdout, stderr) => {
      const done = /BATCH_DONE ok=(\d+) failed=(\d+)/.exec(stdout + stderr)
      if (perUrl) res({ ok: err ? 0 : 1, failed: err ? 1 : 0 })
      else res({ ok: done ? Number(done[1]) : 0, failed: done ? Number(done[2]) : (err ? 1 : 0) })
    })
    const tag = perUrl ? `[${i + 1}/${parts.length}]` : `[s${i + 1}]`
    if (perUrl) child.stdout.resume(), child.stderr.resume()
    else {
      child.stdout.on('data', d => process.stdout.write(`${tag} ${d}`))
      child.stderr.on('data', d => process.stderr.write(`${tag} ${d}`))
    }
  })
}

let results = []
// 并发闸门：ego 已开的 agent 页面数 + 本进程正在跑的抓取 ≤ cap，超出就关掉最旧的残留 space。
// （中断/崩溃的旧进程会把 space 留到后台；不网关门就会越爬越多，最后新 space 被降级、抓取全失败）
async function gate(running) {
  for (let i = 0; i < 5; i++) {
    let st
    try { st = listAgentSpaces() } catch { return }
    // agentPages 里已经包含本进程在跑的 running 个（并发 workers 本身已按 cap 封顶），
    // 所以超出 cap 的部分就是残留泄漏；按 id 从旧到新关，避开刚开的新 space
    const over = st.agentPages - cap
    if (over <= 0) return
    // 同样只关自己的残留；用户交接/手动登录的 space 永远不碰
    const victims = st.agent.slice().filter(s => /^(uiforge-|ego-capture)/.test(s.name || '')).sort((a, b) => a.id - b.id).slice(0, over).map(s => s.id)
    if (!victims.length) return
    console.log(`  闸门：ego 已开 ${st.agentPages} 页（含在跑 ${running}）> 上限 ${cap}，关掉 ${victims.length} 个残留 space`)
    closeSpaces(victims)
    await new Promise(r => setTimeout(r, 1500))
  }
}

// 同一时间只允许一个 capture-shards 跑（否则两个脚本各自按 cap 开页面，总数翻倍）
const LOCK = join(tmpdir(), 'uiforge-capture-shards.lock')
function takeLock() {
  try {
    const pid = Number(readFileSync(LOCK, 'utf8').trim())
    if (pid && pid !== process.pid) {
      try { process.kill(pid, 0); console.error(`已有一个 capture-shards 在跑（pid ${pid}），不再开新的一批`); process.exit(1) } catch {}
    }
  } catch {}
  writeFileSync(LOCK, String(process.pid))
}
function dropLock() { try { if (readFileSync(LOCK, 'utf8').trim() === String(process.pid)) rmSync(LOCK, { force: true }) } catch {} }
takeLock()
process.on('exit', dropLock)

const pre = listAgentSpaces()
// 只清我们自己的抓取 space（uiforge-* / ego-capture*）。用户手动登录交接的 space
// 名字是自定义的（如 "skillry manual login"），误关会把用户的登录会话页面弄丢。
const own = pre.agent.filter(s => /^(uiforge-|ego-capture)/.test(s.name || ''))
if (own.length) {
  console.log(`开工前清场：关掉 ${own.length} 个残留抓取 space（用户交接的 space 不动）`)
  closeSpaces(own.map(s => s.id))
}

if (perUrl) {
  let next = 0, okCount = 0, failCount = 0, running = 0
  const worker = async () => {
    while (next < parts.length) {
      const i = next++
      const p = parts[i]
      if (existsSync(join(p.dir, 'index.json'))) { okCount++; continue }   // 断点续抓
      // 每 10 页校一次页面总数（每次校都要起一个 ego 进程，逐页校会多出 5s/页）
      if ((okCount + failCount) % 10 === 0) await gate(running)
      running++
      const r = await runOne(p, i)
      running--
      if (r.ok) okCount++; else failCount++
      console.log(`[${i + 1}/${parts.length}] ${r.ok ? 'ok' : 'FAIL'} ${((Date.now() - t0) / 1000 / (i + 1)).toFixed(1)}s/页 ${p.url}`)
    }
  }
  await Promise.all(Array.from({ length: shards }, worker))
  results = [{ ok: okCount, failed: failCount }]
} else {
  await gate(parts.length)
  results = await Promise.all(parts.map((p, i) => runOne(p, i)))
}

const ok = results.reduce((a, r) => a + r.ok, 0)
const failed = results.reduce((a, r) => a + r.failed, 0)
const mins = ((Date.now() - t0) / 60000).toFixed(1)
console.log(`\n分片完成：ok=${ok} failed=${failed} 用时 ${mins} 分钟`)

// 合并后清理两类毒条目（都来自「用 URL 导航」的采集方式）：
//  ① 伪资源：URL 以 .js/.css 结尾但 ct 是 text/html → 回放报 Failed to fetch dynamically imported module
//  ② 重定向撞车：非首页 URL 却指向 <host>/index.html → 会把首页内容冲掉（表现为首页白屏）
function sanitizeIndex(dir) {
  const p = join(dir, 'index.json')
  if (!existsSync(p)) return
  let idx
  try { idx = JSON.parse(readFileSync(p, 'utf8')) } catch { return }
  const before = idx.entries.length
  idx.entries = idx.entries.filter(e => {
    if (/\.(js|mjs|css|woff2?|map)(\?|$)/.test(e.url || '') && /text\/html/.test(e.ct || '')) return false
    // 只剔除「非首页 URL 却写到 host 根目录 index.html」的撞车条目；
    // 目录式布局的合法页面（如 <host>/dig-out-of-prison/index.html）不能误删
    if (/^[^/]+\/index\.html$/.test((e.file || '').split('\\').join('/')) && new URL(e.url || 'http://x/').pathname !== '/') return false
    return true
  })
  idx.count = idx.entries.length
  if (idx.count !== before) {
    writeFileSync(p, JSON.stringify(idx, null, 2))
    console.log(`  清理毒条目 ${before - idx.count} 条（伪资源 / 重定向撞车）`)
  }
}

if (!noMerge) {
  const dirs = parts.map(p => p.dir).filter(d => existsSync(join(d, 'index.json')))
  const r = spawnSync(process.execPath, [MERGE, '--out', outDir, ...dirs, '--prefer-new'], { encoding: 'utf8', stdio: 'inherit' })
  if (r.status !== 0) console.error('合并失败：fast-merge 退出码 ' + r.status)
  sanitizeIndex(outDir)
  // 补抓来的文件带真站绝对域名，必须重新改写成回放域名（否则回放页又把请求打到真站）。
  // 回放域名按仓库约定推：workspace/archive-<site> → https://<site>.localhost
  if (!noLocalize) {
    const site = basename(outDir).replace(/^archive-/, '')
    const loc = spawnSync(process.execPath, [LOCALIZE, '--archive', outDir, '--to', `https://${site}.localhost`], { encoding: 'utf8' })
    const last = (loc.stdout || '').trim().split(/\r?\n/).slice(-1)[0]
    if (last) console.log('  ' + last)
  }
}
if (cleanupEnabled()) {
  const r = spawnSync(process.execPath, [CLEANUP], { encoding: 'utf8' })
  process.stdout.write((r.stdout || '').split(/\r?\n/).slice(-4).join('\n') + '\n')
}
process.exit(failed > 0 ? 2 : 0)
