// 通用录制核心（与具体游戏门户无关）
// 平台差异（CDN 域、版本前缀规则、开始按钮文案、附加资源）由调用方以参数传入。
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'


/** 借助页面上下文 fetch 取资源（Cloudflare 会拦掉「裸」二次请求，页内请求带齐 headers/cookie） */
async function fetchViaPage(page, url) {
  const b64 = await page.evaluate(async u => {
    try {
      const res = await fetch(u, { credentials: 'include' })
      if (!res.ok) return null
      const buf = new Uint8Array(await res.arrayBuffer())
      let out = ''
      const CH = 0x8000
      for (let i = 0; i < buf.length; i += CH) out += String.fromCharCode.apply(null, buf.subarray(i, i + CH))
      return btoa(out)
    } catch { return null }
  }, url).catch(() => null)
  return b64 ? Buffer.from(b64, 'base64') : null
}


/**
 * 侧车资源探测：有些引擎产物只在特定时机加载（如 Godot 的 index.audio.worklet.js 要等音频初始化），
 * 采集时可能触发不到。这里从已落盘的 html/js 里把这类文件名找出来，再逐个用页内 fetch 补齐。
 */
async function probeSidecars(page, out, saved, baseUrl) {
  const PATTERNS = [/([\w.-]+\.worklet\.js)/g, /([\w.-]+\.(?:wasm|pck|data|unityweb))/g]
  const names = new Set()
  for (const f of readdirSync(out)) {
    if (!/\.(html|js)$/i.test(f)) continue
    let text = ''
    try { text = readFileSync(join(out, f), 'utf8') } catch { continue }
    for (const re of PATTERNS) for (const m of text.matchAll(re)) names.add(m[1])
  }
  // 引擎产物常以自身基名拼侧车名（Godot: index.wasm → index.audio.worklet.js），
  // 而 JS 里出现的是模板前缀（godot.*），所以按已落盘的引擎文件基名再补一轮候选。
  const stems = new Set()
  for (const p of saved) {
    if (/\.(wasm|pck|data|unityweb)$/i.test(p)) stems.add(p.replace(/^\//, '').replace(/\.[^.]+$/, ''))
  }
  for (const stem of stems) {
    names.add(stem + '.audio.worklet.js')
    names.add(stem + '.audio.position.worklet.js')
    names.add(stem + '.worker.js')
  }
  // 过滤空基名（如 .audio.worklet.js）与已存在的同名文件
  const missing = [...names]
    .filter(n => n && !n.startsWith('.'))
    .filter(n => !saved.has('/' + n))
    .filter((n, i, arr) => arr.indexOf(n) === i)
  for (const name of missing.slice(0, 20)) {
    const body = await fetchViaPage(page, new URL(name, baseUrl).href)
    if (!body) { console.log('侧车缺失（取不到）', name); continue }
    writeFileSync(join(out, name), body)
    saved.add('/' + name)
    console.log('saved sidecar', name, body.length + 'B')
  }
}

/** 解析 --key value / --flag 形式的参数 */
export function parseArgs(argv) {
  const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
  const has = n => argv.includes(n)
  return { val, has }
}

/** 解析 playwright；找不到时返回 null 并给出安装提示 */
export async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  let entry
  try {
    entry = req.resolve('playwright', {
      paths: [process.cwd(), join(process.cwd(), '..', 'common'), join(process.cwd(), '..')]
    })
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
 * CDN 资源路径归一化。
 * 规则：只保留命中 cdnHost 关键字的 URL；剥掉开头的「游戏目录 + 版本段」两层
 *   https://<game>.cdn/<game>/<版本>/a/b.js → /a/b.js
 * @param {string} rawUrl
 * @param {{cdnHost: string, stripVersion?: boolean}} opts
 * @returns {string|null} 相对路径，非目标域返回 null
 */
export function relativePath(rawUrl, { cdnHost, stripVersion = true }) {
  let x
  try { x = new URL(rawUrl) } catch { return null }
  if (!x.host.includes(cdnHost)) return null
  let p = x.pathname
  if (stripVersion) {
    // 两段前缀，其中版本段含数字（纯数字、build-42、v1.3 等都能命中）
    const m = /^\/[^/]+\/[^/]*\d[^/]*\//.exec(p)
    if (m) p = p.slice(m[0].length - 1)
  }
  return p || '/'
}

/**
 * 录制一个 H5 游戏到本地目录。
 * @param {object} opts
 * @param {string} opts.url            门户站游戏页
 * @param {string} opts.out            输出目录（绝对或相对 cwd）
 * @param {string} opts.cdnHost        游戏资源域关键字（如 game-files.crazygames.com）
 * @param {string} [opts.slug]         游戏标识（默认取 URL 末段），用于启动壳标题
 * @param {string[]} [opts.startTexts] 游戏 iframe 内的「开始」按钮文案候选
 * @param {number} [opts.wait]         各阶段等待毫秒，默认 15000
 * @param {boolean} [opts.headless]    无头模式
 * @param {string[]} [opts.extraAssets] 额外必采资源（如平台 SDK 的绝对 URL）
 * @param {boolean} [opts.stripVersion]  是否剥掉「游戏目录+版本段」两层（crazygames 是，poki 类不是），默认 true
 */
export async function captureGame(opts) {
  const {
    url, out, cdnHost, startTexts = ['Play', 'Start', '开玩', '开始'],
    wait = 15000, headless = false, extraAssets = [], stripVersion = true
  } = opts
  const slug = opts.slug || (new URL(url).pathname.split('/').filter(Boolean).pop() || 'game')
  const OUT = resolve(out)
  const chromium = await loadChromium()
  if (!chromium) process.exit(3)

  mkdirSync(OUT, { recursive: true })
  const saved = new Set()

  const browser = await chromium.launch({ headless })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()

  // iframe 内的响应也会冒泡到 page.on('response')，无需单独监听 frame
  page.on('response', async r => {
    try {
      const rel = relativePath(r.url(), { cdnHost, stripVersion })
      if (!rel || saved.has(rel)) return
      // 只收成功响应：4xx/5xx 存下来就是一张错误页，会把离线副本污染成「有文件但是坏的」
      if (r.status() >= 400) { console.log('skip（HTTP ' + r.status() + '）', rel); return }
      // 大二进制（Godot 的 index.wasm 等）有时 response.body() 会抛错（响应体已被页面消费/流式丢弃）。
      // 回退：用浏览器上下文单独再请求一次，通常能拿到完整字节。
      let body = await r.body().catch(() => null)
      if (!body) {
        // 回退 1：浏览器上下文再请求一次（部分场景 headers 足够）
        try {
          const again = await context.request.get(r.url())
          if (again.ok()) body = await again.body()
        } catch {}
      }
      if (!body) {
        // 回退 2：在页面内用游戏自身的 fetch 取（Cloudflare 通常只放行带页面上下文的请求）
        const inFrame = page.frames().find(f => f.url().includes(cdnHost))
        body = await fetchViaPage(inFrame || page, r.url())
        if (body) console.log('body 回退成功（页内 fetch）', rel)
      }
      if (!body) { console.log('skip（响应体不可读）', rel); return }
      saved.add(rel)
      const dest = join(OUT, rel === '/' ? 'index.html' : rel)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, body)
      console.log('saved', rel, body.length + 'B')
    } catch {}
  })

  console.log('打开门户页', url)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(wait)

  // 在游戏 iframe 内点「开始」，触发首屏之后的资源
  const gameFrame = () => page.frames().find(f => f.url().includes(cdnHost))
  for (const txt of startTexts) {
    const f = gameFrame()
    if (!f) break
    try { await f.getByText(txt, { exact: false }).first().click({ timeout: 2000 }); console.log('点击开始:', txt); break } catch {}
  }
  await page.waitForTimeout(wait)

  // 模拟操作，触发懒加载（音效/贴图/关卡数据多在首次交互后加载）
  const gf = gameFrame()
  if (gf) {
    await page.mouse.click(640, 400).catch(() => {})
    await page.keyboard.press('KeyW').catch(() => {})
    await page.keyboard.press('Space').catch(() => {})
    await page.waitForTimeout(wait)
  }

  // 平台附加资源（SDK 等）：直接 HTTP 抓取，不算游戏内资源
  for (const asset of extraAssets) {
    try {
      const res = await context.request.get(asset)
      if (!res.ok()) continue
      const name = new URL(asset).pathname.split('/').pop() || 'asset.bin'
      if (saved.has('/' + name)) continue
      saved.add('/' + name)
      writeFileSync(join(OUT, name), await res.body())
      console.log('saved extra', name)
    } catch {}
  }

  // 离线保真：把 index.html 里指向平台的绝对资源地址（如 SDK）改写为本地副本，
  // 否则离线运行时仍会去外网取，等于留下一个隐形外部依赖。
  for (const asset of extraAssets) {
    const name = new URL(asset).pathname.split('/').pop() || ''
    if (!name) continue
    const indexPath = join(OUT, 'index.html')
    try {
      const html = readFileSync(indexPath, 'utf8')
      if (html.includes(asset)) {
        writeFileSync(indexPath, html.split(asset).join('./' + name))
        console.log('rewrite index.html:', asset, '→ ./' + name)
      }
    } catch {}
  }

  // 侧车资源（引擎按需加载、采集时未触发的小文件）
  const gameFr = page.frames().find(f => f.url().includes(cdnHost))
  const frameUrl = gameFr ? gameFr.url() : null
  if (frameUrl) await probeSidecars(gameFr || page, OUT, saved, frameUrl)

  // 启动壳：iframe 指向本地 index.html
  writeFileSync(join(OUT, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${slug}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>
`)

  // 资源清单，便于核对缺漏
  writeFileSync(join(OUT, '_manifest.json'), JSON.stringify([...saved].sort(), null, 2))
  console.log('--- 完成:', saved.size, '个文件 →', OUT)
  await browser.close()
  return { count: saved.size, out: OUT }
}
