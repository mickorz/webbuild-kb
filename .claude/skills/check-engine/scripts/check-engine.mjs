#!/usr/bin/env node
// check-engine：判定一个网页游戏用什么引擎（自包含，无第三方依赖，联网探测时才需要 playwright）
//
// 用法:
//   node scripts/check-engine.mjs --dir <游戏目录>                 # 只看磁盘文件（离线）
//   node scripts/check-engine.mjs --scan <game-clone 根>           # 递归扫 <root>/<平台>/<游戏>/
//   node scripts/check-engine.mjs --archive <UIForge 归档目录>      # 按 index.json 条目识别
//   node scripts/check-engine.mjs --url <门户游戏页> --cdn <资源域关键字>   # 运行时探测（需 playwright）
//   附加: --json（机器可读）  --no-write（不写 _capture.json）  --wait 12000（运行时探测上限）
//
// 退出码: 0 识别出结论（含 unknown） / 1 参数错误 / 2 运行时探测失败
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, basename, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

// ===== 判据表（与 references/signatures.md 保持一致）=====
const SIGNATURES = [
  {
    id: 'godot', name: 'Godot',
    file: /\.pck$/,
    text: /GodotAudio|godot\.audio|Godot\.runtime|GODOT_CONFIG/,
    why: '导出件 index.pck + html 里的 GODOT_CONFIG（含 fileSizes 清单）'
  },
  {
    id: 'unity', name: 'Unity WebGL',
    file: /\.unityweb$|(^|\/)build\//,
    text: /UnityLoader|unityFramework|createUnityInstance/,
    why: 'Build/*.unityweb/*.data + createUnityInstance'
  },
  {
    id: 'construct', name: 'Construct 3',
    file: /c3runtime\.js$|offline\.json$/,
    text: /c3runtime|cr\.createInstance/,
    why: 'c3runtime.js / offline.json'
  },
  {
    id: 'gamemaker', name: 'GameMaker (HTML5)',
    file: /html5game\/|\.html5$/,
    text: null,
    why: 'html5game/ 目录或 *.html5'
  },
  {
    id: 'cocos', name: 'Cocos Creator',
    file: /cocos2d-js|cocos\.js/,
    text: /cc\.director|CocosEngine/,
    why: 'cocos2d-js 或 cc.director'
  },
  {
    id: 'playcanvas', name: 'PlayCanvas',
    file: /playcanvas/,
    text: /playcanvas/i,
    why: 'playcanvas 库文件或全局名'
  },
  {
    id: 'phaser', name: 'Phaser',
    file: /phaser[.-]/,
    text: /Phaser\.AUTO|new Phaser\./,
    why: 'phaser.min.js 或 Phaser.AUTO'
  },
  {
    id: 'pixi', name: 'PixiJS',
    file: /pixi[.-]/,
    text: /PIXI\.Application|new PIXI\./,
    why: 'pixi.min.js 或 PIXI.Application'
  },
  {
    id: 'babylon', name: 'Babylon.js',
    file: /babylon[.-]/,
    text: /BABYLON\.|babylon\.js/,
    why: 'babylon.js 或 BABYLON.* 命名空间'
  },
  {
    id: 'three', name: 'Three.js',
    file: /three[.-]|three\.module/,
    // 压缩后 THREE. 与 WebGLRenderer 往往不相邻，所以分开判定
    text: /THREE\.[A-Z]|WebGLRenderer/,
    why: 'THREE.* 命名空间使用 或 WebGLRenderer（压缩包里两者常不相邻）'
  },
  {
    id: 'canvas-vanilla', name: '原生 Canvas（无引擎框架）',
    file: null,
    text: null, // 特殊规则：>=2 个 .mjs + canvas/getContext/requestAnimationFrame
    why: '多个 ES module + canvas 用法，且未命中任何框架'
  },
  { id: 'wasm-unknown', name: '未知（WASM 引擎）', file: /\.wasm$/, text: null, why: '存在 wasm 但无已知引擎特征' },
  { id: 'canvas', name: '未知（Canvas/WebGL）', file: null, text: /<canvas/i, why: '只有 canvas 元素' }
]

/** 基于文件清单 + 文本内容判定引擎 */
export function detect({ files = [], texts = [] }) {
  const low = files.map(f => String(f).toLowerCase())
  const has = re => low.some(f => re.test(f))
  const text = texts.join('\n').slice(0, 1200000)
  const hit = (id, name, evidence) => ({ id, name, evidence })

  for (const sig of SIGNATURES) {
    const ev = []
    if (sig.file && has(sig.file)) ev.push('file:' + sig.file.source)
    if (sig.text && sig.text.test(text)) ev.push('code:' + sig.text.source)
    if (sig.id === 'canvas-vanilla') {
      const mjs = low.filter(f => /\.mjs$/.test(f)).length
      if (mjs >= 1 && /<canvas|getContext/.test(text)) ev.push('files:' + mjs + 'x*.mjs', 'code:<canvas|getContext>')
    }
    if (ev.length) return hit(sig.id, sig.name, ev)
  }
  return hit('unknown', '未知', [])
}

// ===== 采集输入 =====
function filesFromDir(dir) {
  try {
    const arr = JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8'))
    if (Array.isArray(arr)) return arr
  } catch {}
  const out = []
  const walk = (d, prefix = '') => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const rel = prefix ? prefix + '/' + e.name : e.name
      if (e.isDirectory()) walk(join(d, e.name), rel)
      else if (!/^_(manifest|capture|local)/.test(e.name)) out.push('/' + rel)
    }
  }
  try { walk(dir) } catch {}
  return out
}

function textsFromDir(dir, files) {
  const texts = []
  for (const f of files) {
    if (!/\.(html|js|mjs|json)$/i.test(f)) continue
    try { texts.push(readFileSync(join(dir, String(f).replace(/^\//, '')), 'utf8')) } catch {}
  }
  return texts
}

function detectDir(dir) {
  const files = filesFromDir(dir)
  if (!files.length) return null
  return { dir, files, engine: detect({ files, texts: textsFromDir(dir, files) }) }
}

function detectArchive(arch) {
  const idxPath = join(arch, 'index.json')
  if (!existsSync(idxPath)) return null
  const idx = JSON.parse(readFileSync(idxPath, 'utf8'))
  const filesDir = join(arch, 'files')
  const files = (idx.entries || []).map(e => '/' + String(e.file).replace(/^\//, ''))
  const texts = []
  for (const f of files) {
    if (!/\.(html|js|mjs|json)$/i.test(f)) continue
    try { texts.push(readFileSync(join(filesDir, String(f).replace(/^\//, '')), 'utf8')) } catch {}
  }
  return { dir: arch, files, engine: detect({ files, texts }), origin: idx.origin }
}

function writeCapture(dir, engine, extra = {}) {
  const capPath = join(dir, '_capture.json')
  let cap = {}
  try { cap = JSON.parse(readFileSync(capPath, 'utf8')) } catch {}
  cap.engine = engine
  cap.engineDetectedAt = new Date().toISOString()
  cap.engineSource = 'check-engine'
  Object.assign(cap, extra)
  writeFileSync(capPath, JSON.stringify(cap, null, 2))
  return capPath
}

// ===== 运行时探测（用于门户页 iframe 里的游戏）=====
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

async function loadChromium() {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(process.cwd(), 'package.json'))
  let entry
  try { entry = req.resolve('playwright', { paths: playwrightSearchPaths() }) }
  catch { return null }
  const m = await import(pathToFileURL(entry).href)
  return m.chromium ?? (m.default && m.default.chromium) ?? null
}

async function detectUrl(url, cdn, maxWaitMs) {
  const chromium = await loadChromium()
  if (!chromium) { console.error('运行时探测需要 playwright（npm i -D playwright && npx playwright install chromium）'); process.exit(2) }
  const browser = await chromium.launch({ headless: false })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })

  const WEAK = new Set(['unknown', 'canvas'])
  const t0 = Date.now()
  let engine = { id: 'unknown', name: '未知', evidence: [] }
  let frameSeen = false
  while (Date.now() - t0 < maxWaitMs) {
    await page.waitForTimeout(1500)
    const frame = page.frames().find(f => (cdn ? f.url().includes(cdn) : f !== page.mainFrame()))
    if (!frame) continue
    frameSeen = true
    const sig = await frame.evaluate(() => {
      const html = document.documentElement ? document.documentElement.outerHTML.slice(0, 400000) : ''
      let res = []
      try { res = performance.getEntriesByType('resource').map(e => String(e.name)) } catch {}
      return { html, res }
    }).catch(() => null)
    if (!sig) continue
    engine = detect({ files: sig.res.map(u => { try { return new URL(u).pathname } catch { return u } }), texts: [sig.html] })
    if (!WEAK.has(engine.id)) break
  }
  await browser.close()
  if (!frameSeen) { console.error('没找到游戏 iframe（检查 --cdn 关键字）'); process.exit(2) }
  return engine
}

// ===== CLI =====
export async function main() {
  const argv = process.argv.slice(2)
  const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
  const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
  const has = n => argv.includes(n)
  const asJson = has('--json')
  const write = !has('--no-write')

  const results = []
  for (const d of vals('--dir')) {
    const r = detectDir(resolve(d))
    if (r) results.push(r)
  }
  for (const a of vals('--archive')) {
    const r = detectArchive(resolve(a))
    if (r) results.push(r)
  }
  const scanRoot = val('--scan')
  if (scanRoot) {
    const root = resolve(scanRoot)
    for (const plat of readdirSync(root, { withFileTypes: true })) {
      if (!plat.isDirectory()) continue
      for (const g of readdirSync(join(root, plat.name), { withFileTypes: true })) {
        if (!g.isDirectory()) continue
        const r = detectDir(join(root, plat.name, g.name))
        if (r) results.push(r)
      }
    }
  }

  const url = val('--url')
  if (url) {
    const engine = await detectUrl(url, val('--cdn'), Number(val('--wait') || 15000))
    results.push({ dir: url, engine, runtime: true })
  }

  if (!results.length) {
    console.error('用法: node scripts/check-engine.mjs --dir <目录> | --archive <归档> | --scan <根> | --url <门户页> --cdn <资源域>')
    process.exit(1)
  }

  for (const r of results) {
    const label = r.dir.replace(process.cwd(), '.')
    if (write && !r.runtime) writeCapture(r.dir, r.engine, r.origin ? { origin: r.origin } : {})
    if (asJson) continue
    console.log((r.engine.name + '  ').padEnd(28) + label + (r.engine.evidence.length ? '  ← ' + r.engine.evidence.join(', ') : ''))
  }
  if (asJson) console.log(JSON.stringify(results.map(r => ({ path: r.dir, engine: r.engine })), null, 2))
  else if (write) console.log('\n已写入 _capture.json（--no-write 可关闭）')
}

// 作为脚本直接运行时才执行 CLI（作为模块 import 时不执行）
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) await main()
