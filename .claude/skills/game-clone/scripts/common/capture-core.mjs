// 通用录制核心（与具体游戏门户无关）
//
// 流程：打开门户页 → 定位游戏 iframe → **先判定引擎** → 分派到 engines/<id>.mjs
//      （无专用适配则用 engines/generic.mjs）→ 本地化平台 SDK → 写清单与抓取元信息
//
// 平台差异（CDN 域、版本前缀规则、开始按钮文案、附加资源）由平台适配器传入。
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { detectEngineAtRuntime, detectEngine } from './detect.mjs'

/** 解析 --key value / --flag 形式的参数 */
export function parseArgs(argv) {
  const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
  const has = n => argv.includes(n)
  return { val, has }
}

/** 逐级向上查找 playwright 所在目录（兼容 <repo>/common 与 <repo>/workspace/common） */
function playwrightSearchPaths() {
  const paths = [process.cwd()]
  let dir = process.cwd()
  for (let i = 0; i < 8; i++) {
    paths.push(join(dir, 'common'), join(dir, 'workspace', 'common'))
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return paths
}
/** 解析 playwright；找不到时返回 null 并给出安装提示 */
export async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  let entry
  try {
    entry = req.resolve('playwright', { paths: playwrightSearchPaths() })
  } catch {
    console.error('找不到 playwright。请在装有它的目录执行：\n  npm i -D playwright && npx playwright install chromium')
    return null
  }
  const m = await import(pathToFileURL(entry).href)
  const chromium = m.chromium ?? (m.default && m.default.chromium)
  if (!chromium) { console.error('playwright 模块中取不到 chromium 导出'); return null }
  return chromium
}

/**
 * CDN 资源路径归一化：只保留命中 cdnHost 的 URL，剥掉「游戏目录 + 版本段」两层
 *   https://<game>.cdn/<game>/<版本>/a/b.js → /a/b.js
 */
export function relativePath(rawUrl, { cdnHost, cdnHosts, stripVersion = true, basePath = null }) {
  let x
  try { x = new URL(rawUrl) } catch { return null }
  // 支持多域：门户站常把 html 放 A 域、构建产物放 B 域（crazygames: game-files / files）
  const hosts = cdnHosts && cdnHosts.length ? cdnHosts : (cdnHost ? [cdnHost] : [])
  if (!hosts.some(h => x.host.includes(h))) return null
  let p = x.pathname
  // 以「游戏 frame 所在目录」为根：包装页 games.crazygames.com/en_US/<slug>/index.html
  // 应当落成根 index.html，而不是 en_US/<slug>/index.html
  if (basePath && x.host === basePath.host && p.startsWith(basePath.path)) {
    const rest = p.slice(basePath.path.length)
    return '/' + rest
  }
  if (stripVersion) {
    const m = /^\/[^/]+\/[^/]*\d[^/]*\//.exec(p)
    if (m) p = p.slice(m[0].length - 1)
  }
  return p || '/'
}

/**
 * 录制一个 H5 游戏到本地目录。
 * @param {object} opts
 * @param {string} opts.url              门户站游戏页
 * @param {string} opts.out              输出目录
 * @param {string} opts.cdnHost          游戏资源域关键字
 * @param {string} [opts.platform]       平台名（写入 _capture.json）
 * @param {string} [opts.slug]           游戏标识
 * @param {string} [opts.engine]         强制引擎（godot/unity/three/generic...），默认 auto 先探测
 * @param {string[]} [opts.startTexts]   开始按钮文案候选
 * @param {number} [opts.wait]           各阶段等待毫秒，默认 15000
 * @param {number} [opts.probeWait]      探测引擎前等待毫秒，默认 6000
 * @param {boolean} [opts.headless]
 * @param {string[]} [opts.extraAssets]  平台附加资源（SDK 等）
 * @param {boolean} [opts.stripVersion]
 */
export async function captureGame(opts) {
  const {
    url, out, cdnHost, cdnHosts, platform = null,
    wait = 15000, probeWait = 6000, headless = false,
    extraAssets = [], stripVersion = true
  } = opts
  const slug = opts.slug || (new URL(url).pathname.split('/').filter(Boolean).pop() || 'game')
  const OUT = resolve(out)
  const chromium = await loadChromium()
  if (!chromium) process.exit(3)

  mkdirSync(OUT, { recursive: true })
  const saved = new Set()
  const t0 = Date.now()
  const log = (...a) => console.log(...a)

  const saveBuffer = (rel, body) => {
    const clean = String(rel).replace(/^\//, '')
    if (saved.has('/' + clean)) return
    const dest = join(OUT, clean)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, body)
    saved.add('/' + clean)
    log('  saved', clean, body.length + 'B')
  }

  const browser = await chromium.launch({ headless })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  // 游戏 iframe 与构建产物可能分散在多个域，统一在这里收敛（crazygames: game-files / files / games）
  const hosts = cdnHosts && cdnHosts.length ? cdnHosts : (cdnHost ? [cdnHost] : [])

  /** 在指定 frame（游戏 iframe，同源）内 fetch 资源；asText 时返回文本 */
  const fetchInFrame = async (frame, absUrl, asText = false, timeoutMs = 20000) => {
    const job = frame.evaluate(async ([u, text]) => {
      try {
        const res = await fetch(u, { credentials: 'include' })
        if (!res.ok) return null
        if (text) return { text: await res.text() }
        const buf = new Uint8Array(await res.arrayBuffer())
        let out = ''
        const CH = 0x8000
        for (let i = 0; i < buf.length; i += CH) out += String.fromCharCode.apply(null, buf.subarray(i, i + CH))
        return { b64: btoa(out) }
      } catch { return null }
    }, [absUrl, asText]).catch(() => null)
    // 超时保护：某些 URL（如线上 404 的 worker）会让页内 fetch 长时间挂住
    const b64 = await Promise.race([job, new Promise(r => setTimeout(() => r(null), timeoutMs))])
    if (!b64) return null
    return asText ? b64.text : Buffer.from(b64.b64, 'base64')
  }

  // 记录器必须在 goto 之前挂上：首屏文档与首批资源就是在导航过程中产生的，
  // 放到引擎策略里（goto 之后）会整段漏掉，表现为「只采到平台 SDK」。
  let activeFrame = null
  const pendingBodies = []   // 导航期读不到 body 的 URL，等 frame 就绪后回补
  page.on('response', async r => {
    try {
      const rel = relativePath(r.url(), { cdnHosts: hosts, stripVersion, basePath })
      const _ct = r.headers()['content-type'] || ''
      if (process.env.DEBUG_REC) console.log('[rec]', r.status(), rel, _ct.split(';')[0], r.url().split('/').pop().slice(0, 30))
      if (!rel || saved.has('/' + rel.replace(/^\//, ''))) return
      if (r.status() >= 400) return
      let body = await r.body().catch(() => null)
      if (!body && activeFrame) body = await fetchInFrame(activeFrame, r.url()).catch(() => null)
      // 注意：Buffer.alloc(0) 是真值，空响应体会绕过判空并存成 0 字节文件（实测 matching-moments 的 index.html 就是 0 字节）
      if (!body || body.length === 0) {
        if (pendingBodies.length < 300) pendingBodies.push(r.url())
        return
      }
      if (process.env.DEBUG_REC) console.log('[save]', rel, body.length, 'total=' + saved.size)
      saveBuffer(rel === '/' ? 'index.html' : rel.replace(/^\//, ''), body)
      // 兜底：首个 HTML 文档同时存一份根 index.html。
      // 否则包装页游戏（/en_US/<slug>/index.html）会因为没有根入口而无法启动。
      if ((r.headers()['content-type'] || '').includes('html') && !saved.has('/index.html')) {
        saveBuffer('index.html', body)
      }
    } catch {}
  })

  log('打开门户页', url)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(probeWait)

  // 定位游戏 iframe（门户站可能延迟注入）
  // 部分游戏（尤其 Unity）的 iframe 是点了门户页的 Play 才创建的，必须主动触发。
  const portalPlay = async () => {
    const hit = await page.evaluate(() => {
      // 只认真正的按钮/链接，且必须完全匹配；排除侧栏的 "Play next" / "View more" 之类
      const els = [...document.querySelectorAll('button,[role=button],a')]
      const el = els.find(e => {
        const t = (e.textContent || '').trim()
        if (/next|more|again|随机|下一个/i.test(t)) return false
        if (!/^(play now|play|play game|start game|start)$/i.test(t)) return false
        const r = e.getBoundingClientRect()
        return r.width > 5 && r.height > 5
      })
      if (!el) return false
      try { el.click(); return true } catch { return false }
    }).catch(() => false)
    if (hit) log('点击门户页 Play（触发游戏 iframe）')
    return hit
  }

  let frame = null
  const frameWaitMs = opts.frameWait || 45000
  const frameTries = Math.ceil(frameWaitMs / 500)
  for (let i = 0; i < frameTries; i++) {
    // 游戏 iframe 可能落在任一配置域（game-files / files / games），且可能是**嵌套**的：
    // games.crazygames.com 的包装页里再套 game-files 的引擎壳。要取最内层的叶子 frame。
    const matching = page.frames().filter(f => hosts.some(h => f.url().includes(h)))
    // 门户页里混着广告/隐私 iframe（同样落在这些域上），按打分挑真正的游戏 frame：
    //   含 slug 加分、像引擎路径（unity/godot/index.html）加分、广告特征减分；同分取叶子
    const score = f => {
      const u = f.url()
      // 只看路径：门户 URL 的 query 里塞满了 aps/advert/exp 之类跟踪参数，
      // 用完整 URL 匹配会把真实游戏 frame 也判成广告。
      const uPath = u.split('?')[0]
      let s2 = 0
      // 强正信号：引擎壳路径、包装页的 /en_US/<slug>/index.html、URL 含 slug
      if (/unity20|unity\/unity|godot/i.test(uPath)) s2 += 40
      // game-files 是「游戏内容域」：任何落在它上面的 frame 都比门户包装页更可能是本体
      if (/game-files\.crazygames\.com/i.test(uPath)) s2 += 35
      if (slug && uPath.includes('/en_US/' + slug + '/index.html')) s2 += 30
      if (slug && uPath.includes(slug)) s2 += 20
      if (f.childFrames().length === 0) s2 += 5
      // 广告/隐私 iframe：重罚，绝不能当游戏
      if (/aps-script|up-aps|prebid|advert|privacy-mgmt|doubleclick|googlesyndication|adsystem|pubmatic|rubicon/i.test(uPath)) s2 -= 100
      if (uPath === 'about:blank' || uPath === '') s2 -= 50
      return s2
    }
    const ranked = matching.map(f => ({ f, s: score(f) })).sort((a, b) => b.s - a.s)
    if (process.env.DEBUG_FRAMES && i % 4 === 0) console.log('[frames]', i, JSON.stringify(matching.map(f => score(f) + ' ' + f.url().slice(0, 55))))
    // 只有「像游戏 frame」的才算找到（广告/空白 iframe 分数很低），否则继续等
    // 包装页（/en_US/<slug>/index.html，55 分）先出现，真实游戏帧（game-files，65 分）后出现。
    // 前 10 秒只认高分帧，避免过早锁定门户壳；之后才退而求其次。
    const need = i < 20 ? 60 : 20
    if (ranked.length && ranked[0].s >= need) { frame = ranked[0].f; break }
    // 定时尝试点门户页 Play（iframe 可能由点击创建）
    if (i === 12) await portalPlay()
    await page.waitForTimeout(500)
  }
  if (!frame) {
    // 直链游戏页（如 itch.io 的 html-classic.itch.zone/html/<id>/index.html）：
    // 顶层文档本身就是游戏，没有 iframe 可找，直接用它
    const main = page.mainFrame()
    if (hosts.some(h => main.url().includes(h))) {
      frame = main
      log('游戏直接跑在顶层页面（无 iframe）:', main.url().slice(0, 110))
    }
  }
  if (!frame) {
    // 宁可直接失败，也不把广告 iframe 当游戏写进归档（会产生「有 index.html 但内容是广告」的假产物）
    console.error('没找到游戏 iframe（域名: ' + hosts.join(', ') + '）——已尝试点击门户页 Play')
    await browser.close()
    process.exit(2)
  }
  activeFrame = frame
  const frameUrl = frame.url()
  // 游戏 frame 所在目录作为路径归一化的根（包装页 /en_US/<slug>/index.html → /index.html）
  // 只有「像游戏」的 frame 才作为路径根；广告 iframe（up-aps/prebid 等）不能当根，否则会过滤掉正常资源
  const isAdFrame = u => /aps-script|gameframe\/up-aps|prebid|advert|privacy-mgmt|doubleclick/i.test(u)
  let basePath = null
  if (!isAdFrame(frameUrl)) {
    try { const u = new URL(frameUrl); basePath = { host: u.host, path: u.pathname.replace(/[^/]*$/, '') } } catch {}
  }
  const baseUrl = frameUrl.replace(/[^/]*$/, '')

  // 回补导航期没拿到 body 的资源（顺序执行，避免把 CDN 打爆）
  if (pendingBodies.length) {
    log('  回补导航期资源:', pendingBodies.length, '个')
    for (const u of pendingBodies) {
      const rel = relativePath(u, { cdnHosts: hosts, stripVersion, basePath })
      if (!rel || saved.has('/' + rel.replace(/^\//, ''))) continue
      const body = await fetchInFrame(frame, u).catch(() => null)
      if (body) saveBuffer(rel.replace(/^\//, ''), body)
    }
  }
  log('游戏 iframe:', frameUrl.slice(0, 110))

  // 资源清单兜底：response.body() 在导航期经常读不到（浏览器已驱逐），导致「同一游戏这次 47 个文件、下次 5 个」。
  // 用 frame 内的 performance resource timing 拿到真实加载过的 URL 清单，再逐个用页内 fetch 取，结果确定。
  const sweepResources = async () => {
    const urls = await frame.evaluate(() => {
      try { return performance.getEntriesByType('resource').map(e => e.name) } catch { return [] }
    }).catch(() => [])
    let n = 0
    for (const u of [...new Set(urls)].slice(0, 600)) {
      const rel = relativePath(u, { cdnHosts: hosts, stripVersion, basePath })
      if (!rel) continue
      const name = rel.replace(/^\//, '')
      if (!name || saved.has('/' + name)) continue
      const body = (await fetchDirect(u)) || (await fetchInFrame(frame, u))
      if (body) { saveBuffer(name === '' ? 'index.html' : name, body); n++ }
    }
    if (n) log('  资源清单补采:', n, '个')
  }

  // 引擎判定 → 选择采集策略
  const forced = opts.engine && opts.engine !== 'auto' ? opts.engine : null
  let probe
  if (forced) {
    probe = { id: forced, name: forced, evidence: ['forced by --engine'] }
  } else {
    // 门户站是懒加载 iframe，且引擎标识（如 Godot 的 GODOT_CONFIG）是引擎脚本注入后才出现，
    // 单次探测会误判成 canvas/unknown。这里轮询到「结论明确」为止（弱结论继续等，最多约 12s）。
    const WEAK = new Set(['unknown', 'canvas', 'wasm-unknown'])
    probe = await detectEngineAtRuntime(frame)
    for (let i = 0; i < 8 && WEAK.has(probe.id); i++) {
      await page.waitForTimeout(1500)
      const again = await detectEngineAtRuntime(frame)
      probe = again
      if (!WEAK.has(again.id)) break
    }
  }
  log('引擎判定:', probe.name, probe.evidence.length ? '(' + probe.evidence.join(', ') + ')' : '')

  const ENGINES = ['godot', 'unity', 'construct', 'gamemaker']
  let strategyId = ENGINES.includes(probe.id) ? probe.id : 'generic'
  let mod = null
  try { mod = await import(`./engines/${strategyId}.mjs`) }
  catch { strategyId = 'generic'; mod = await import('./engines/generic.mjs') }
  log('采集策略:', strategyId === 'generic' ? 'generic（通用录制）' : strategyId + '（引擎专用）')

  const userAgent = await page.evaluate(() => navigator.userAgent).catch(() => '')
  /** 直连下载：context.request 带 referer/UA，CDN（Cloudflare）才放行；大文件明显快于 iframe+base64 回传 */
  const fetchDirect = async absUrl => {
    try {
      const r = await context.request.get(absUrl, { headers: { referer: frameUrl, 'user-agent': userAgent }, timeout: 240000 })
      if (!r.ok()) return null
      return await r.body()
    } catch { return null }
  }

  const ctx = {
    page, frame, out: OUT, baseUrl, basePath, cdnHost, cdnHosts: hosts, stripVersion, wait, startTexts: opts.startTexts || ['Play', 'Start', '开玩', '开始'],
    extraAssets, log, relativePath, fetchInFrame, fetchDirect, recorderAttached: true,
    saveBuffer,
    isSaved: rel => saved.has('/' + String(rel).replace(/^\//, '')),
    savedList: () => [...saved],
    readSaved: f => { try { return readFileSync(join(OUT, String(f)), 'utf8') } catch { return '' } }
  }

  await mod.capture(ctx)
  await sweepResources()

  // 自动升级：探测抖动时可能选成 generic，但磁盘证据说这是 Godot/Unity，且采到的文件很少
  // （典型表现：只拿到平台 SDK）。这时用磁盘判定强制重跑一次专用策略。
  const engineNow = detectEngine(OUT, [...saved])
  const NEEDS_ENGINE = new Set(['godot', 'unity'])
  if (NEEDS_ENGINE.has(engineNow.id) && strategyId === 'generic' && saved.size <= 5) {
    log('  ↻ 自动升级：磁盘判定为 ' + engineNow.name + '，改用专用策略重采')
    let forcedMod = null
    try { forcedMod = await import(`./engines/${engineNow.id}.mjs`) } catch {}
    if (forcedMod) {
      strategyId = engineNow.id
      await forcedMod.capture({ ...ctx, engineAutoEscalated: true })
    }
  }

  // 平台附加资源（SDK 等）：所有引擎都要，统一在这里下载
  for (const asset of extraAssets) {
    const name = new URL(asset).pathname.split('/').pop()
    if (!name || ctx.isSaved('/' + name)) continue
    const body = (await fetchDirect(asset)) || (await fetchInFrame(frame, asset))
    if (body) saveBuffer(name, body)
  }

  // 最终本地化：把捕获文本（html/js/mjs/css/json）里指向远端的绝对 URL，
  // 凡是本地已有同名副本的，统统改成本地相对路径。
  // 只改 index.html 不够——SDK 引用常常出现在游戏 JS 或引擎壳里（实测 stuck-in-time / sweety-ludo 都残留）。
  const basenames = new Map()
  for (const rel of saved) {
    const name = rel.replace(/^\//, '')
    const base = name.split('/').pop()
    if (base && !basenames.has(base)) basenames.set(base, './' + name)
  }
  let rewritten = 0
  for (const rel of [...saved]) {
    const name = rel.replace(/^\//, '')
    if (!/\.(html|js|mjs|css|json)$/i.test(name)) continue
    // 没抓到同名文件的 URL 一律不动，避免把游戏需要的外链改坏
    let text = ''
    try { text = readFileSync(join(OUT, name), 'utf8') } catch { continue }
    if (!/https?:\/\//.test(text)) continue
    const next = text.replace(/https?:\/\/[^"'\s)]+/g, url => {
      const base = url.split('/').pop().split('?')[0]
      const local = basenames.get(base)
      return local || url
    })
    if (next !== text) { writeFileSync(join(OUT, name), next); rewritten++ }
  }
  if (rewritten) log('  本地化引用: ' + rewritten + ' 个文本文件')

  // 启动壳（引擎策略可自行生成，如 Unity 需要注入运行时配置）
  if (!ctx.launcherWritten) writeFileSync(join(OUT, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${slug}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>
`)

  // 清单 + 元信息（_manifest.json 保持纯数组，兼容旧读取方）
  writeFileSync(join(OUT, '_manifest.json'), JSON.stringify([...saved].sort(), null, 2))
  const finalEngine = detectEngine(OUT, [...saved])
  const bytes = [...saved].reduce((n, rel) => {
    try { return n + statSync(join(OUT, rel.replace(/^\//, ''))).size } catch { return n }
  }, 0)
  writeFileSync(join(OUT, '_capture.json'), JSON.stringify({
    source: url,
    platform,
    slug,
    capturedAt: new Date().toISOString(),
    engine: finalEngine,
    engineProbe: probe,
    strategy: strategyId,
    files: saved.size,
    bytes,
    durationMs: Date.now() - t0,
    ...(ctx.extraCapture || {}),
    localized: extraAssets.map(a => new URL(a).pathname.split('/').pop()).filter(Boolean)
  }, null, 2))

  log('--- 完成:', saved.size, '个文件 /', (bytes / 1024 / 1024).toFixed(1), 'MB /', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  log('    引擎:', finalEngine.name, '| 策略:', strategyId, '→', OUT)
  await browser.close()
  return { count: saved.size, out: OUT, engine: finalEngine, strategy: strategyId }
}
