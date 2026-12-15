#!/usr/bin/env node
// serve-upgrade-version: 2.9
// UIForge replay server v2.6 — Batch 8 Replay Fidelity:
//   1 SSE 游标：按 after_id 过滤（id > after_id），无新事件时返回空流（原站会保持长连接，差异已记录）
//   2 JSON 事件游标：policy.cursor 声明的端点按指定字段过滤响应数组
//   3 回放时序模式 REPLAY_STREAM_MODE=instant|recorded|scaled（recorded 按录制 deltaMs，scaled 按倍率）
// v2.5 既有能力不变：事件级流回放、Endpoint Policy、FIFO、歧义拒绝、原始 5xx。
//   1 同签名多响应 FIFO: 归档允许同 key 多条目（同一请求在不同业务状态下的不同响应），按请求顺序消费，超出后停在最后一版
//   2 Query 排序归一化: 参数顺序不同视为同一 URL，消除顺序误判
//   3 歧义检测: URL 级宽松回退命中多个不同变体时拒绝猜测（599 + 留痕），唯一候选才允许回退且留痕
//   4 原始状态码保留: 录制的 5xx 按原样回放，不再改写为 200
//   5 截断请求体不指纹: 超过 10MB 的请求体只做 URL 级回退并留痕，不用截断数据的哈希去匹配
// 其余行为同 v1: HTML 注入、CORS、no-store、根路径 HTML 回退；未命中 599（REPLAY_MISS=204 回退旧行为）。
// 由 upgrade-replay-serve.mjs 写入归档（原文件备份为 serve.mjs.orig）；归档内运行，index.json 与本文件同目录。
import http from 'node:http'
import { readFileSync, appendFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const idx = JSON.parse(readFileSync(path.join(HERE, 'index.json'), 'utf8'))
// 归一化: 丢易变参数 + query 参数按名排序（顺序不同视为同一 URL）
const norm = u => { try { const x = new URL(u); const rsc = x.searchParams.has('_rsc') ? '|rsc' : ''; for (const p of ['_rsc','__nextDataReq','_','cb','ts','timestamp','seed']) x.searchParams.delete(p); const sp = [...x.searchParams.entries()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); x.search = ''; for (const [k, v] of sp) x.searchParams.append(k, v);
  // Cloudflare 图片缩放：/cdn-cgi/image/<opts>/<内嵌绝对URL>，localize-origin 会把内嵌域名改成回放域名，按去域名的形式归一匹配
  const pathNorm = x.pathname.replace(/\/cdn-cgi\/image\/([^/]+)\/https?:\/\/[^/]+/, '/cdn-cgi/image/$1');
  return x.origin + pathNorm + (x.search || '') + rsc } catch { return u } }
const byNorm = new Map(), byPath = new Map(), byBody = new Map(), byPathRsc = new Map(), byNormNoHost = new Map()
// 去域名归一化：同源代理接口（页面请求 www.x/api/...，归档里录的是 api.x/api/...）只能靠 path+query 匹配
const normNoHost = u => norm(u).replace(/^https?:\/\/[^/]+/, '')
// 尾斜杠等价：/x 与 /x/ 视为同一路由（Next.js 站经常给出带尾斜杠的链接，不归一化就 204 空白）
const np = p => (p.length > 1 ? p.replace(/\/+$/, '') : p)
const add = (map, sig, e) => { const a = map.get(sig); if (a) a.push(e); else map.set(sig, [e]) }
for (const e of idx.entries) {
  add(byNorm, e.method + ' ' + norm(e.url), e)
  add(byNormNoHost, e.method + ' ' + normNoHost(e.url), e)
  try {
    const pn = np(new URL(e.url).pathname)
    add(byPath, e.method + ' ' + pn, e)
    // Next.js App Router 的 RSC 流：_rsc 值每次导航都不同，只能按 pathname 兜底
    if (/text\/x-component/.test(e.ct || '') || new URL(e.url).searchParams.has('_rsc')) add(byPathRsc, e.method + ' ' + pn, e)
  } catch {}
  const hi = e.key.indexOf('#')
  if (hi > 0) add(byBody, e.method + ' ' + norm(e.url) + e.key.slice(hi), e)   // 请求体指纹变体
}
const fifo = new Map()   // 签名 → 已消费次数
// Endpoint Replay Policy: 按 method + path 模式（:id 为单段通配）决定 fifo / latest
const POLICIES = (() => {
  try { return JSON.parse(readFileSync(path.join(HERE, 'replay-policies.json'), 'utf8')) } catch { return { default: 'fifo', rules: [] } }
})()
const pathnameOf = u => { try { return new URL(u).pathname } catch { return u } }
const policyFor = (method, pathname) => {
  for (const r of POLICIES.rules || []) {
    if (r.method && r.method !== method) continue
    const re = new RegExp('^' + String(r.path).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z_]+)/g, '[^/]+') + '$')
    if (re.test(pathname)) return { mode: r.mode === 'latest' ? 'latest' : 'fifo', ignoreQuery: !!r.ignoreQuery, cursor: r.cursor || null }
  }
  return { mode: POLICIES.default === 'latest' ? 'latest' : 'fifo', ignoreQuery: false, cursor: null }
}
const pick = (map, sig, mode) => {
  const a = map.get(sig)
  if (!a) return null
  if (mode && mode.mode === 'latest') return a[a.length - 1]   // 幂等快照类：始终取最后录制版本
  const n = fifo.get(sig) || 0
  fifo.set(sig, n + 1)
  return a[Math.min(n, a.length - 1)]
}
const PORT = +(process.env.PORT || 8787)
const HOST = process.env.HOST || '127.0.0.1'   // local replay; set HOST=0.0.0.0 to expose it
const MISS_STATUS = +(process.env.REPLAY_MISS || 599)   // 未命中状态码；REPLAY_MISS=204 回退 v1 行为
const UNMATCHED = path.join(HERE, 'unmatched-requests.jsonl')
// Stream fixtures: SSE / NDJSON 端点（见 archive/streams/manifest.json）
const STREAMS = (() => { try { return JSON.parse(readFileSync(path.join(HERE, 'streams', 'manifest.json'), 'utf8')) } catch { return [] } })()
const STREAM_DELAY = +(process.env.REPLAY_STREAM_DELAY || 5)   // 帧间延迟(ms)，让客户端能观察到增量
// 时序模式: instant（尽快）/ recorded（按录制 deltaMs）/ scaled（deltaMs × REPLAY_STREAM_SCALE）
const STREAM_MODE = (process.env.REPLAY_STREAM_MODE || 'instant').toLowerCase()
const STREAM_SCALE = +(process.env.REPLAY_STREAM_SCALE || 0.1)
const cursorFilter = (frames, afterId) => {
  if (afterId === null || afterId === '' || Number.isNaN(afterId) || afterId <= 0) return frames
  return frames.filter(f => {
    const m = /(?:^|\n)(?:id|ID):\s*(\d+)/.exec(f.raw || '')
    const id = m ? Number(m[1]) : null
    if (id === null) { try { const j = JSON.parse(String(f.raw).replace(/^[^\{]*/, '')); if (typeof j.id === 'number') return j.id > afterId } catch {} return false }
    return id > afterId
  })
}
// 流式 fixture 选择：同端点多份录制时取帧数最多的一份（避免拿已游标截断的样本当全集）
const streamFor = (method, pathname) => {
  const m = STREAMS.filter(s => s.method === method && s.path === pathname && s.transport !== 'websocket')
  if (!m.length) return null
  return m.reduce((a, b) => ((b.frames || 0) > (a.frames || 0) ? b : a))
}
// JSON 游标端点的基础数据：同样取事件条数最多的一份（同一原因）
const fullestCache = new Map()
const fullestFor = (method, pathname) => {
  const key = method + ' ' + np(pathname)
  if (fullestCache.has(key)) return fullestCache.get(key)
  const cands = byPath.get(key) || []
  let best = null, bestLen = -1
  for (const c of cands) {
    try {
      const arr = JSON.parse(readFileSync(path.join(HERE, 'files', c.file), 'utf8'))
      if (Array.isArray(arr) && arr.length > bestLen) { best = c; bestLen = arr.length }
    } catch {}
  }
  fullestCache.set(key, best)
  return best
}
const replayStream = (res, st, afterId) => {
  let frames = []
  try { frames = readFileSync(path.join(HERE, 'streams', st.file), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch (e) {
    console.error('  [replay] stream fixture missing for ' + st.path + ' → streams/' + st.file)
    res.writeHead(404, { 'access-control-allow-origin': '*' }); return res.end()
  }
  const total = frames.length
  frames = cursorFilter(frames, afterId)   // 游标语义: 仅 id > after_id
  const sep = (st.contentType || '').includes('ndjson') ? '\n' : '\n\n'
  res.writeHead(st.status || 200, { 'content-type': st.contentType || 'text/event-stream', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'x-replay-stream': 'frames=' + frames.length + '/' + total + (afterId !== null ? ' after_id=' + afterId : '') })
  let i = 0
  // 游标续读时间基准：过滤后首帧的 deltaMs 即新起点，否则会白等首帧前的时长
  let lastT = frames.length ? (frames[0].deltaMs || 0) : 0
  const gap = (f) => {
    if (STREAM_MODE === 'recorded') return Math.max(0, (f.deltaMs || 0) - lastT)
    if (STREAM_MODE === 'scaled') return Math.max(0, ((f.deltaMs || 0) - lastT) * STREAM_SCALE)
    return STREAM_DELAY   // instant
  }
  const next = () => {
    if (i >= frames.length) return res.end()
    const f = frames[i]
    const wait = gap(f)          // 必须在更新 lastT 之前算差（否则恒为 0）
    res.write(f.raw + sep)
    lastT = f.deltaMs || lastT
    i++
    setTimeout(next, Math.min(wait, 60000))
  }
  next()
}
const logUnmatched = o => { try { appendFileSync(UNMATCHED, JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n') } catch {} }
const inject = `<script>(function(){try{var _d=Date;Date=class extends _d{constructor(){super(1751328000000)}static now(){return 1751328000000}};}catch(e){}
navigator.sendBeacon=function(){return true};try{window.WebSocket=function(){return{send:function(){},close:function(){},addEventListener:function(){}}}}catch(e){}})();</script>`
const readBody = req => new Promise(resolve => {
  if (!/^(POST|PUT|PATCH)$/.test(req.method)) return resolve(null)
  const chunks = []; let n = 0, truncated = false
  req.on('data', c => { n += c.length; if (n <= 10 * 1024 * 1024) chunks.push(c); else truncated = true })
  req.on('end', () => resolve({ buf: Buffer.concat(chunks), truncated }))
  req.on('error', () => resolve(null))
})
const rejectAmbiguous = (res, kind, base) => {
  logUnmatched({ kind, ...base })
  console.error('  [replay] ' + kind + ' ' + base.method + ' ' + base.url + ' → ' + MISS_STATUS)
  res.writeHead(MISS_STATUS, { 'access-control-allow-origin': '*', 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: 'ambiguous-replay-variant', kind, method: base.method, url: base.url, hint: '同 URL 录到多个请求变体且本请求无法唯一定位，拒绝猜测返回错数据；请补采该请求变体后重启 serve.mjs' }))
}
http.createServer(async (req, res) => {
  const full = idx.origin + req.url
  const isRoot = req.url === '/' || req.url === '' || req.url.startsWith('/?')
  const rb = await readBody(req)
  const bh = rb && rb.buf.length && !rb.truncated ? '#' + createHash('sha256').update(rb.buf).digest('hex').slice(0, 12) : ''
  const missBase = { method: req.method, url: idx.origin + req.url, bodyHash: bh || null, bodyLen: rb ? rb.buf.length : 0 }
  // 流式端点优先：按 method + pathname 匹配（忽略 after_id 等进度参数），事件级回放
  const st = streamFor(req.method, pathnameOf(full))
  if (st) {
    let afterId = null
    try { const q = new URL(full).searchParams.get('after_id'); if (q !== null) afterId = Number(q) } catch {}
    console.error('  [replay] stream ' + req.method + ' ' + req.url + ' → frames=' + st.frames + (afterId !== null ? ' after_id=' + afterId : ''))
    return replayStream(res, st, afterId)
  }
  let sigP = null; try { sigP = req.method + ' ' + np(new URL(full).pathname) } catch {}
  let e = null, loose = null
  const policy = policyFor(req.method, pathnameOf(full))   // Endpoint Replay Policy
  // Next.js App Router 的 RSC 数据请求（?_rsc=xxx / Accept: text/x-component）：
  // 必须返回 text/x-component；回落到 HTML 会让客户端解析失败（React error #412 → This page couldn't load）
  const wantRsc = new URL(full).searchParams.has('_rsc') || /text\/x-component/.test(String(req.headers.accept || ''))
  if (wantRsc && sigP) {
    const cands = byPathRsc.get(sigP)
    if (cands && cands.length) { e = cands[cands.length - 1]; loose = 'rsc-pathname-fallback' }
  }
  if (bh) e = pick(byBody, req.method + ' ' + norm(full) + bh, policy)   // 指纹精确命中（按 policy 选版本）
  if (!e) {
    const cands = byNorm.get(req.method + ' ' + norm(full))
    if (cands) {
      if (bh || (rb && rb.truncated)) {
        // 带 body（或 body 被截断）但指纹没对上: 唯一变体才允许宽松回退并留痕，多个变体拒绝猜测
        if (new Set(cands.map(x => x.key)).size > 1) return rejectAmbiguous(res, 'ambiguous-body-variant', missBase)
        e = cands[0]; loose = rb && rb.truncated ? 'request-body-truncated' : 'body-variant-fallback'
      } else e = pick(byNorm, req.method + ' ' + norm(full), policy)   // 无 body 请求（如 GET）: 按 policy 选版本
    }
  }
  if (!e) {
    const cands = byNormNoHost.get(req.method + ' ' + normNoHost(full))
    if (cands) {
      if (new Set(cands.map(x => x.key)).size > 1) {
        // 多域名/多变体：只允许无 body 的 GET 按 policy 选，带 body 拒绝猜测
        if (!(bh || (rb && rb.truncated))) e = pick(byNormNoHost, req.method + ' ' + normNoHost(full), policy)
      } else { e = cands[0]; loose = 'cross-host-fallback' }
    }
  }
  if (!e && sigP) {
    const cands = byPath.get(sigP)
    if (cands) {
      // 文档导航（Accept 带 text/html）优先返回同 pathname 最新的一份 HTML：
      // /studio?tab=earnings 这类查询串只是前端 tab 状态，页面本体同一份，
      // 不返回 HTML 而是 599 会让用户看到一屏 JSON（且 tab 页面算「打开失败」）。
      const isDoc = /text\/html/.test(String(req.headers.accept || ''))
      const htmlCands = isDoc ? cands.filter(c => (c.ct || '').includes('html')) : []
      // 只剩 pathname 匹配（query 对不上）: 显式声明 ignoreQuery 的端点取最新；否则唯一候选才回退，多候选拒绝猜测
      if (htmlCands.length) {
        e = htmlCands[htmlCands.length - 1]
        loose = 'doc-html-fallback'
      } else if (policy.ignoreQuery) {
        e = cands[cands.length - 1]
        loose = 'policy-query-ignore'
      } else if (new Set(cands.map(x => x.key)).size > 1) return rejectAmbiguous(res, 'ambiguous-query-variant', missBase)
      else { e = cands[0]; loose = rb && rb.buf.length && !bh ? 'request-body-truncated' : 'query-variant-fallback' }
    }
  }
  if (loose && e) { logUnmatched({ kind: loose, ...missBase }); console.error('  [replay] ' + loose + ' ' + req.method + ' ' + req.url) }
  if (!e && isRoot) e = idx.entries.find(x => norm(x.url) === idx.startNorm && (x.ct || '').includes('html')) || idx.entries.find(x => (x.ct || '').includes('text/html')) || idx.entries[0]
  if (!e) {
    logUnmatched({ kind: 'unmatched', ...missBase })
    console.error('  [replay] unmatched ' + req.method + ' ' + req.url + (bh ? ' body=' + bh : '') + ' → ' + MISS_STATUS + ' (logged)')
    res.writeHead(MISS_STATUS, { 'access-control-allow-origin': '*', 'content-type': 'application/json' })
    return res.end(JSON.stringify({ error: 'unmatched-replay-request', method: req.method, url: req.url, bodyHash: bh || null, hint: '该请求未在归档中录制；运行 api-coverage-audit 或补采后重启 serve.mjs' }))
  }
  // The archive is documented as editable, so a file may have been renamed or deleted since
  // capture. Never let that throw out of the handler — an uncaught error here kills the server.
  let body
  try { body = readFileSync(path.join(HERE, 'files', e.file)) }
  catch {
    console.error('  [replay] missing file for ' + e.url + ' → files/' + e.file)
    res.writeHead(404, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); return res.end()
  }
  // JSON 游标端点：先把基础数据换成「事件最全」的那份，再做游标过滤
  if (e && policy.cursor) {
    const fullest = fullestFor(req.method, pathnameOf(full))
    if (fullest && fullest.file !== e.file) {
      e = fullest
      try { body = readFileSync(path.join(HERE, 'files', e.file)) } catch {}
      console.error('  [replay] cursor-base switched to fullest recording (' + e.file + ')')
    }
  }
  // JSON 事件游标（policy.cursor 声明的端点）: 按字段过滤响应数组
  if (e && policy.cursor) {
    try {
      const afterId = Number(new URL(full).searchParams.get(policy.cursor.param) || '0')
      const arr = JSON.parse(body.toString('utf8'))
      if (Array.isArray(arr)) {
        const filtered = afterId > 0 ? arr.filter(x => Number(x[policy.cursor.field]) > afterId) : arr
        body = Buffer.from(JSON.stringify(filtered))
        if (filtered.length !== arr.length || afterId > 0) console.error('  [replay] cursor ' + policy.cursor.param + '=' + afterId + ' ' + pathnameOf(full) + ' ' + arr.length + '→' + filtered.length)
      }
    } catch (err) { /* 非数组响应不动 */ }
  }
  const h = Object.assign({}, e.headers, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
  for (const k of Object.keys(h)) h[k] = String(h[k]).replace(/[\r\n]+\s*/g, ', ')
  if ((e.ct || '').includes('text/html')) { let s = body.toString('utf8').replace(/<head[^>]*>/i, m => m + inject); body = Buffer.from(s) }
  h['content-length'] = body.length
  res.writeHead(e.status || 200, h); res.end(body)   // 原始状态码保留，5xx 不再改写为 200
}).on('error', err => {
  if (err.code === 'EADDRINUSE') console.error('\n  port ' + PORT + ' is busy — retry with:  PORT=' + (PORT + 1) + ' node serve.mjs\n')
  else console.error('\n  replay server error: ' + err.message + '\n')
  process.exit(1)
}).listen(PORT, HOST, () => console.log('\n  UIForge replay v2.7 → http://localhost:' + PORT + '  (' + idx.count + ' responses, ' + idx.start + ')' + (MISS_STATUS === 599 ? '  [miss→599+unmatched.jsonl, FIFO/latest policy, 5xx preserved]' : '  [miss→' + MISS_STATUS + ']') + (POLICIES.rules && POLICIES.rules.length ? '  policies=' + POLICIES.rules.length : '') + (STREAMS.length ? '  streams=' + STREAMS.length + ' mode=' + STREAM_MODE : '') + '\n'))
