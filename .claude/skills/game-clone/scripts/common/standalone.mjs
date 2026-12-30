// 静态源码下载（strategy: static-download）：适用于「直链 H5 游戏页 / 静态构建 SPA」
// （bilibili Toy 本体、pages.dev 单页游戏等），不需要 Playwright 录制网络：
//   入口 HTML → 解析 script/link/img/css url()/js 里的资源路径 → 递归下载同域静态资源 → 本地化被引用的外部 SDK
//   → 把原文里指向原站的绝对 URL 改写成相对路径 → 写 _local.html / _manifest.json / _capture.json
//
// 与 capture-core（门户 iframe + 网络录制）的分工：
//   - 门户页只是壳、游戏本体是静态构建 → 用本模块（只下源码，不下门户网页）
//   - 游戏在 iframe 里按需动态加载（Godot/Unity/Cocos 等）→ 用 capture-core 录制
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { join, dirname, resolve, posix } from 'node:path'
import { detectEngine } from './detect.mjs'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
// unityweb: Unity WebGL 的 data/framework/wasm 产物后缀（gamepix 这类直链 Unity 构建靠内联 config 引用它）
const ASSET_EXT = '(?:json|mjs|js|css|html?|jpeg|jpg|png|webp|gif|svg|ico|mp3|ogg|wav|m4a|glb|gltf|bin|wasm|unityweb|woff2?|ttf|otf|hdr|ktx2|webm|mp4)'
// JS/内联脚本里的相对资源路径（必须带目录或 ./ 或根路径，避免把压缩代码里的 a.b.js 误当资源）
const REL_ASSET_RE = new RegExp(`(?:\\.\\/[A-Za-z0-9._@~-]+|\\/(?:[A-Za-z0-9._@~-]+\\/)+[A-Za-z0-9._@~-]+|\\/[A-Za-z0-9._@~-]+|(?:[A-Za-z0-9._@~-]+\\/)+[A-Za-z0-9._@~-]+)\\.${ASSET_EXT}(?![A-Za-z0-9])(?:\\?[^"'\\s<>()]*)?`, 'g')

/** 按文件类型提取引用：HTML 标签属性 / CSS url() / JS 相对路径 */
function extractRefs(text, file) {
  const out = new Set()
  if (/\.html?$/i.test(file)) {
    for (const m of text.matchAll(/\b(?:src|href|data-file|poster)\s*=\s*["']([^"']+)["']/gi)) out.add(m[1])
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/gi)) out.add(m[1])
    for (const m of text.matchAll(REL_ASSET_RE)) out.add(m[0])
    // 裸文件名（无目录前缀，如 loading-bg.jpg）：只认带引号的字符串，避开压缩代码里的 a.b.js 标识符
    for (const m of text.matchAll(/["']([A-Za-z0-9._@~-]+\.(?:json|mjs|js|css|jpe?g|png|webp|gif|svg|ico|mp3|ogg|wav|m4a|glb|gltf|bin|wasm|unityweb|woff2?|ttf|otf|hdr|ktx2|webm|mp4))["']/gi)) out.add(m[1])
  } else if (/\.css$/i.test(file)) {
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/gi)) out.add(m[1])
    for (const m of text.matchAll(/@import\s+["']([^"']+)["']/gi)) out.add(m[1])
  } else if (/\.m?js$/i.test(file)) {
    for (const m of text.matchAll(REL_ASSET_RE)) out.add(m[0])
  }
  return out
}

const textExt = f => /\.(html?|css|m?js|json|txt|xml)$/i.test(f)
// 扩展名最多 12 位：unityweb(8) 这类长后缀之前被 {1,6} 截断，导致整份 Unity 构建被当成“无扩展名”跳过
const extOf = u => { try { return (new URL(u).pathname.match(/\.[a-z0-9]{1,12}$/i) || [''])[0].toLowerCase() } catch { return '' } }

// CDN 大文件（unityweb 十几 MB 起步）经常超过 25s，超时要能包住整段 body 读取
async function fetchBuf(url, headers) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(120000), redirect: 'follow' })
  if (!r.ok) return { status: r.status, url: r.url }
  const ct = (r.headers.get('content-type') || '').toLowerCase()
  const buf = Buffer.from(await r.arrayBuffer())
  return { status: r.status, url: r.url, ct, buf }
}

/** SPA 兜底页判定：缺失路径被服务器返回 index.html（bebox 就是这样），不能当资源存下来 */
function looksLikeHtmlForAsset(ct, ext) {
  return ct.includes('text/html') && ext !== '.html' && ext !== '.htm' && ext !== ''
}

function localRelFor(u, { entry, extraMatch }) {
  const base = new URL('.', entry)
  const ext = extOf(u)
  if (u.origin === base.origin) {
    let p = decodeURIComponent(u.pathname)
    if (p.startsWith(base.pathname)) p = p.slice(base.pathname.length)
    else p = p.replace(/^\/+/, '')
    p = p.replace(/\/{2,}/g, '/')
    if (!p || p.endsWith('/')) p += 'index.html'
    return posix.normalize(p).replace(/^\.\.\//, '')
  }
  if (extraMatch && extraMatch(u.href)) {
    return 'vendor/' + u.host + '/' + decodeURIComponent(u.pathname).replace(/^\/+/, '').replace(/\/{2,}/g, '/')
  }
  return null
}

/**
 * 静态下载一个游戏目录。
 * @param {object} opts
 * @param {string} opts.entryUrl         入口页 URL（直接可访问的游戏 index.html）
 * @param {string} opts.out              输出目录
 * @param {string} [opts.platform]       平台名（写入 _capture.json）
 * @param {string} [opts.source]         原始来源 URL（门户页，写进 _capture.json.source；缺省用 entryUrl）
 * @param {string} [opts.title]          启动壳标题
 * @param {string[]} [opts.extraAssets]  允许一起下载并本地化的外部资源（精确 URL 或 URL 前缀）
 * @param {string[]} [opts.extraHosts]   允许一起下载并本地化的外部域（如 s1.hdslb.com）
 * @param {string[]} [opts.extraPaths]   入口同域下「代码里扫不出来」的资源相对路径（如 Unity Addressables 的 bundle / StreamingAssets），入口目录为基准
 * @param {string} [opts.referer]        下载时携带的 Referer
 * @param {string} [opts.notes]
 */
export async function captureStatic(opts) {
  const {
    entryUrl, out, platform = 'standalone', source, title,
    extraAssets = [], extraHosts = [], extraPaths = [], notes = '',
  } = opts
  if (!entryUrl) throw new Error('captureStatic 需要 entryUrl')
  const OUT = resolve(out)
  mkdirSync(OUT, { recursive: true })
  const headers = { 'user-agent': UA, referer: opts.referer || entryUrl, accept: '*/*' }
  const extraMatch = u => extraAssets.some(a => u === a || u.startsWith(a)) || extraHosts.includes(new URL(u).host)

  const saved = new Map()      // 本地相对路径 -> { bytes }
  const urlMap = new Map()     // 原始绝对 URL（去掉 hash）-> 本地相对路径
  const externalRefs = new Set()
  const skipped = []
  const log = (...a) => console.log(...a)

  // 1) 入口 HTML
  const first = await fetchBuf(entryUrl, headers)
  if (first.status !== 200) throw new Error(`入口页不可达: ${entryUrl}（HTTP ${first.status}）`)
  const entryResolved = first.url || entryUrl
  const entryBase = new URL('.', entryResolved).href
  const html = first.buf.toString('utf8')
  mkdirSync(join(OUT, 'assets'), { recursive: true })
  writeFileSync(join(OUT, 'index.html'), first.buf)
  saved.set('index.html', { bytes: first.buf.length })
  log('  saved index.html', first.buf.length + 'B', '←', entryResolved)

  // 2) 广度优先：从入口 HTML 出发解析引用并递归下载
  const queue = []
  const seen = new Set([entryResolved])
  let downloaded = 0
  /** 下载单个 URL；fromFile/fromUrl 是引用它的文件（决定裸相对路径的解析基准） */
  const downloadRef = async (raw, fromFile, fromUrl) => {
    if (!raw || /^(data:|blob:|javascript:|mailto:|#)/i.test(raw)) return
    let u
    try {
      // JS 里的裸相对路径（非 ./、非 / 开头，如 Vite 资源表里的 `assets/sounds/x.mp3`）
      // 在浏览器里按文档 URL 解析，而不是按当前 JS 文件 URL；按文件 URL 会拼成 assets/assets/...
      const baseForRaw = (!/^(?:\.{1,2}\/|\/)/.test(raw) && /\.m?js$/i.test(fromFile)) ? entryBase : fromUrl
      u = new URL(raw, baseForRaw)
    } catch { return }
    u.hash = ''
    if (seen.has(u.href)) return
    const ext = extOf(u.href)
    const allowedExternal = extraMatch(u.href)
    // 只接受资源类路径，或显式允许的外部资源
    if (!ext && !allowedExternal) return
    seen.add(u.href)
    const rel = localRelFor(u, { entry: entryResolved, extraMatch })
    if (!rel) { if (ext && !/\.m?js$/i.test(fromFile)) externalRefs.add(u.href); return }
    if (saved.has(rel)) { urlMap.set(u.href, rel); return }
    if (saved.size > 2000) { skipped.push(u.href + ' (too many files)'); return }
    let res
    try { res = await fetchBuf(u.href, headers) } catch (e) { skipped.push(u.href + ' (' + e.message + ')'); return }
    if (res.status !== 200) { skipped.push(u.href + ` (HTTP ${res.status})`); return }
    const ct = res.ct || ''
    if (looksLikeHtmlForAsset(ct, ext)) { skipped.push(u.href + ' (SPA fallback html)'); return }
    const dest = join(OUT, rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, res.buf)
    saved.set(rel, { bytes: res.buf.length })
    urlMap.set(u.href, rel)
    urlMap.set(u.href.split('?')[0], rel)
    downloaded++
    log('  saved', rel, res.buf.length + 'B')
    if (textExt(rel) && res.buf.length < 20 * 1024 * 1024) {
      queue.push({ file: rel, url: res.url || u.href, text: res.buf.toString('utf8') })
    }
  }

  queue.push({ file: 'index.html', url: entryResolved, text: html })
  for (const p of extraPaths) await downloadRef(p, 'index.html', entryBase)
  while (queue.length) {
    const cur = queue.shift()
    for (const raw of extractRefs(cur.text, cur.file)) await downloadRef(raw, cur.file, cur.url)
  }

  // 3) 改写原文里指向原站/外部的绝对 URL → 本地相对路径；去掉「顶层打开就跳回原站」的防淥用重定向
  let rewrittenFiles = 0
  let strippedRedirects = 0
  // b 站 Toy 等平台会在入口 HTML 里放：if(window.self===window.top){window.location.replace("https://原站/...")}
  // 离线直接打开 index.html 会被跳回原站，必须剥掉（_local.html 本身是 iframe 壳，不受影响）
  const FRAME_BUST_RE = /if\s*\(\s*window\.self\s*===\s*window\.top\s*\)\s*\{[^{}]*location\.(?:replace|assign)\([^)]*\)[^{}]*\}/g
  for (const [rel] of saved) {
    if (!/\.(html?|css)$/i.test(rel)) continue
    const p = join(OUT, rel)
    if (!existsSync(p)) continue
    let t = readFileSync(p, 'utf8')
    const before = t
    for (const [orig, target] of urlMap) {
      if (!orig.startsWith('http')) continue
      if (!t.includes(orig)) continue
      const relPath = posix.relative(posix.dirname('/' + rel), '/' + target)
      const prefix = relPath.startsWith('.') ? relPath : './' + relPath
      t = t.split(orig).join(prefix)
    }
    if (/\.html?$/i.test(rel)) {
      t = t.replace(FRAME_BUST_RE, () => { strippedRedirects++; return '/* localized: removed top-level redirect to original site */' })
    }
    if (t !== before) { writeFileSync(p, t); rewrittenFiles++ }
  }

  // 4) 启动壳 + 清单 + 采集元信息
  const htmlTitle = (readFileSync(join(OUT, 'index.html'), 'utf8').match(/<title[^>]*>([^<]*)/i) || [])[1] || title || platform
  mkdirSync(OUT, { recursive: true })
  writeFileSync(join(OUT, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title || htmlTitle}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#111;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen"></iframe></body></html>
`)
  const files = ['/_local.html', ...[...saved.keys()].map(f => '/' + f)].sort()
  const totalBytes = files.reduce((a, f) => {
    try { return a + statSync(join(OUT, f.replace(/^\//, ''))).size } catch { return a }
  }, 0)
  writeFileSync(join(OUT, '_manifest.json'), JSON.stringify(files, null, 1))
  // 引擎探测优先只看非 vendor 的游戏脚本（b 站 Toy 的入口 HTML 内置了「各引擎全局变量探针」，会把页面误判成 Unity）
  const probeFiles = files.filter(f => f !== '/index.html' && !f.startsWith('/vendor/'))
  let engine = detectEngine(OUT, probeFiles.length ? probeFiles : files)
  if (engine.id === 'unknown') engine = detectEngine(OUT, files)
  const engineFinal = engine
  const cap = {
    source: source || entryUrl,
    entryUrl: entryResolved,
    platform,
    engine: engineFinal,
    engineProbe: { id: engineFinal.id, evidence: engineFinal.evidence },
    strategy: 'static-download',
    files: files.length,
    bytes: totalBytes,
    localizedExternal: [...urlMap.entries()].filter(([k]) => !k.startsWith(entryBase)).length,
    strippedRedirects,
    externalRefs: [...externalRefs].slice(0, 40),
    skipped: skipped.slice(0, 30),
    notes,
    verified: '',
  }
  writeFileSync(join(OUT, '_capture.json'), JSON.stringify(cap, null, 1))
  log(`静态下载完成：${files.length} 文件 ${(totalBytes / 1048576).toFixed(2)}MB（新增下载 ${downloaded}，改写 ${rewrittenFiles} 个文件）`)
  if (externalRefs.size) log(`  未本地化的外部引用 ${externalRefs.size} 条（已记入 _capture.json.externalRefs）`)
  return cap
}
