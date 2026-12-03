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
export function relativePath(rawUrl, { cdnHost, stripVersion = true }) {
  let x
  try { x = new URL(rawUrl) } catch { return null }
  if (!x.host.includes(cdnHost)) return null
  let p = x.pathname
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
    url, out, cdnHost, platform = null,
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

  log('打开门户页', url)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(probeWait)

  // 定位游戏 iframe（门户站可能延迟注入）
  let frame = null
  for (let i = 0; i < 20; i++) {
    frame = page.frames().find(f => f.url().includes(cdnHost))
    if (frame) break
    await page.waitForTimeout(500)
  }
  if (!frame) { console.error('没找到游戏 iframe（CDN 关键字: ' + cdnHost + '）'); await browser.close(); process.exit(2) }
  const frameUrl = frame.url()
  const baseUrl = frameUrl.replace(/[^/]*$/, '')
  log('游戏 iframe:', frameUrl.slice(0, 110))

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
      const r = await context.request.get(absUrl, { headers: { referer: frameUrl, 'user-agent': userAgent }, timeout: 60000 })
      if (!r.ok()) return null
      return await r.body()
    } catch { return null }
  }

  const ctx = {
    page, frame, out: OUT, baseUrl, cdnHost, stripVersion, wait, startTexts: opts.startTexts || ['Play', 'Start', '开玩', '开始'],
    extraAssets, log, relativePath, fetchInFrame, fetchDirect,
    saveBuffer,
    isSaved: rel => saved.has('/' + String(rel).replace(/^\//, '')),
    savedList: () => [...saved],
    readSaved: f => { try { return readFileSync(join(OUT, String(f)), 'utf8') } catch { return '' } }
  }

  await mod.capture(ctx)

  // 平台 SDK 等：本地化 index.html 里的绝对引用，避免离线仍访问外网
  for (const asset of extraAssets) {
    const name = new URL(asset).pathname.split('/').pop()
    if (!name) continue
    const indexPath = join(OUT, 'index.html')
    try {
      const html = readFileSync(indexPath, 'utf8')
      if (html.includes(asset)) {
        writeFileSync(indexPath, html.split(asset).join('./' + name))
        log('  rewrite index.html:', asset, '→ ./' + name)
      }
    } catch {}
  }

  // 启动壳
  writeFileSync(join(OUT, '_local.html'), `<!doctype html>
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
    localized: extraAssets.map(a => new URL(a).pathname.split('/').pop()).filter(Boolean)
  }, null, 2))

  log('--- 完成:', saved.size, '个文件 /', (bytes / 1024 / 1024).toFixed(1), 'MB /', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  log('    引擎:', finalEngine.name, '| 策略:', strategyId, '→', OUT)
  await browser.close()
  return { count: saved.size, out: OUT, engine: finalEngine, strategy: strategyId }
}
