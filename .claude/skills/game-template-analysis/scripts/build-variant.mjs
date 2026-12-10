#!/usr/bin/env node
// build-variant.mjs —— Variant Overlay 构建器（GTA-3 Batch 1）
// 读取只读基础源码 + variants/<id>/{variant.json,levels.variant.mjs}，合成 builds/<id>/index.html
// 替换点（结构定位，非大范围正则）：
//   1. const FOODS=[...]        -> 变体 LEVELS（函数源码序列化，注入原游戏作用域）
//   2. const CHAPTERS=[...]     -> 变体章节表
//   3. window.SOLVED={...};     -> 变体解序列（缺解时 --solve 先在真实引擎贪心生成）
//   4. localStorage 键族        -> 变体派生键（存档隔离）
//   5. CSS :root 主题变量       -> variant.theme.root 指定的键
//   6. <title>                  -> variant.title
// 原则：基础源码只读；产物自包含可独立运行；连续构建产物一致（meta 不含时间戳）。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn, execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..', '..')
const BASE_DIR = path.join(REPO, 'workspace', 'game-clone', 'standalone', 'antpixelpuzzle')
const GT_ROOT = path.join(REPO, 'workspace', 'game-template')

function parseArgs(argv) {
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const has = k => argv.includes(k)
  return { val, has }
}
const { val, has } = parseArgs(process.argv.slice(2))
const variantId = val('--variant')
const solveOnly = has('--solve')
if (!variantId) { console.error('用法: node build-variant.mjs --variant <id> [--solve] [--base <基础源码目录>] [--skip-solve]'); process.exit(1) }

const varDir = path.join(GT_ROOT, 'variants', variantId)
const outDir = path.join(GT_ROOT, 'builds', variantId)
const variant = JSON.parse(fs.readFileSync(path.join(varDir, 'variant.json'), 'utf8'))
const levelsMod = await import(pathToFileURL(path.join(varDir, 'levels.variant.mjs')).href)
const LEVELS = levelsMod.LEVELS
if (!Array.isArray(LEVELS) || !LEVELS.length) { console.error('levels.variant.mjs 未导出非空 LEVELS 数组'); process.exit(1) }

// 存档键族派生：主键 + cc-* 附属键，全部加变体前缀（与原作完全隔离）
const K = variant.saveKey
const KEYS = { 'crumb-colony-v2': `${K}-v2`, 'cc-imported': `${K}-imported`, 'cc-att': `${K}-att`, 'cc-pid': `${K}-pid`, 'cc-music': `${K}-music`, 'crumb-colony-lang': `${K}-lang` }

// ---------- 结构定位：唯一文本锚（GTA-3 实测：括号平衡状态机会被 840 关海量嵌套中的
// 正则/除法边界误判，改用「声明头 + 后续唯一 banner 回退最近 ];」的组合锚，稳定且快） ----------
function locateByAnchor(html, declHead, tailAnchor) {
  const start = html.indexOf(declHead)
  if (start < 0) throw new Error(`找不到声明 ${declHead}`)
  const tail = html.indexOf(tailAnchor, start)
  if (tail < 0) throw new Error(`找不到尾锚 ${tailAnchor}`)
  const end = html.lastIndexOf('];', tail)
  if (end < start) throw new Error(`声明 ${declHead} 结尾异常`)
  return [start, end + 2] // 含 ];
}

// ---------- JS 序列化：函数 -> 源码文本（在原游戏作用域执行） ----------
// 对象方法简写的 toString() 返回 "build() {...}"，作属性值需转函数表达式；async 方法同理
function fnSrc(fn) {
  const s = fn.toString()
  const m = /^(async\s+)?([A-Za-z_$][\w$]*)\s*\(/.exec(s)
  if (m && m[2] !== 'function') return (m[1] || '') + 'function ' + s.slice((m[1] || '').length)
  return s
}
function serializeJS(v, indent = '') {
  if (typeof v === 'function') return fnSrc(v)
  if (typeof v === 'string') return JSON.stringify(v)
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v)
  if (Array.isArray(v)) {
    if (!v.length) return '[]'
    const items = v.map(x => indent + '  ' + serializeJS(x, indent + '  '))
    return '[\n' + items.join(',\n') + '\n' + indent + ']'
  }
  const keys = Object.keys(v)
  if (!keys.length) return '{}'
  const lines = keys.map(k => indent + '  ' + (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)) + ': ' + serializeJS(v[k], indent + '  '))
  return '{\n' + lines.join(',\n') + '\n' + indent + '}'
}

// ---------- 解生成（smartPlay 搜索 + 真实回放校验） ----------
async function loadChromium() {
  const paths = [process.cwd(), path.join(REPO, 'workspace', 'common'), REPO]
  const req = createRequire(path.join(REPO, 'package.json'))
  const entry = req.resolve('playwright', { paths })
  const mod = await import(pathToFileURL(entry).href)
  return mod.chromium ?? (mod.default && mod.default.chromium)
}

async function solveLevels() {
  const SERVE = path.join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs')
  const port = 8939
  const server = spawn(process.execPath, [SERVE, '--dir', BASE_DIR, '--port', String(port), '--no-open'], { stdio: 'ignore' })
  const kill = () => { try { process.platform === 'win32' ? execSync(`taskkill //F //T //PID ${server.pid}`, { stdio: 'ignore' }) : server.kill('SIGKILL') } catch { } }
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/index.html`)).ok) break } catch { } await new Promise(r => setTimeout(r, 500)) }
    const chromium = await loadChromium()
    const browser = await chromium.launch({ headless: true })
    const LEVELS_SRC = '(' + serializeJS(LEVELS) + ')'

    // 页面准备：原作页 + 变体 FOODS 注入（求解环境即变体环境）
    const makePage = async () => {
      const ctx = await browser.newContext()
      const page = await ctx.newPage()
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' })
      await page.waitForFunction(() => typeof FOODS !== 'undefined' && typeof boot === 'function', null, { timeout: 30000 })
      return { ctx, page }
    }

    // 已知坑（GTA-4 Batch 2）：同页面连续多关 loadLevel 会污染后续关卡的 tray 生成
    // （全局词法变量无变化，泄漏点未定位——规避：每关全新 browser context，确定性恢复）
    // 解生成两段式：① smartPlay 外层复刻（fastSim look-ahead 搜完整固定解）→ ② 真实引擎回放校验
    // （fastSim 偏乐观，原作 verify 纪律：候选解必须真实回放通过才算 SOLVED；失败换 seed 重搜）
    const solveOne = async (n, seedOverride) => {
      const { ctx, page } = await makePage()
      const r = await page.evaluate(({ n, seedOverride, LEVELS_SRC }) => {
        const VL = eval(LEVELS_SRC)
        FOODS.length = VL.length
        for (let i = 0; i < VL.length; i++) FOODS[i] = VL[i]
        const sp = speed, snd = Sound.on
        quietFx = true; Sound.on = false; replaying = true; speed = 30
        let seq = null, win = false, err = null, fp = null, tries = 0, solveMs = 0, verifyMs = 0
        const t0 = performance.now()
        // 真实引擎单关回放（同 TURBO 驱动）
        const turboReplay = (seqArr) => {
          const win0 = () => { if (over) return left === 0; return false }
          let s2 = 0, it2 = 0, stopped2 = 'end', w = false
          const fps = []
          for (let k = 0; k < 12; k++) { loadLevel(n - 1, true); layout(); const f = levelPrint(LV); if (fps.length && fps[fps.length - 1] === f) break; fps.push(f) }  // fp 稳定化
          while (it2 < 200000) {
            it2++
            if (over) { w = left === 0; break }
            if (idleNow()) {
              if (s2 < seqArr.length) {
                const before = LV.cols.flat().length
                takeBox(seqArr[s2], 0)
                if (LV.cols.flat().length === before) { stopped2 = 'refused'; break }
                s2++
              } else { stopped2 = 'stalled'; break }
            }
            advance(1 / 60)
          }
          if (it2 >= 200000) stopped2 = 'itcap'
          return { win: w, stopped: stopped2, taps: s2 }
        }
        // smartPlay 外层复刻：从初始 cols 全局重跑，prefix 逐步累积为完整固定解
        const smartPlayExtract = (E, cols0, S, R = 6) => {
          const prefix = []
          for (let step = 0; step < 200; step++) {
            let opts = null; const st = {}
            const done = fastSim(E, cols0, S, ctx => { opts = ctx.options.slice(); return null }, SOLVE_RND, prefix, st)
            if (done) return { win: true, prefix }
            if (!opts || !opts.length) return { win: false, prefix }
            let best = opts[0], bw = -1
            for (const o of opts) {
              let w = 0
              for (let t = 0; t < R; t++) if (fastSim(E, cols0, S, POLICY.sensible, SOLVE_RND, [...prefix, o])) w++
              if (w > bw) { bw = w; best = o }
              if (bw === R) break
            }
            prefix.push(best)
          }
          return { win: false, prefix }
        }
        try {
          const seeds = [seedOverride, 777, 1544, 2311, 3088, 3855]
          for (const sd of seeds) {
            tries++
            if (sd != null) FOODS[n - 1].diff.seed = sd
            const fps = []
            for (let k = 0; k < 12; k++) { loadLevel(n - 1, true); layout(); const f = levelPrint(LV); if (fps.length && fps[fps.length - 1] === f) break; fps.push(f) }  // fp 稳定化
            fp = fps[fps.length - 1]
            const s0 = performance.now()
            const cand = smartPlayExtract(LV.E, LV.cols, LV.baseSlots, 6)
            solveMs += performance.now() - s0
            if (!(cand.win && cand.prefix.length > 0)) { err = 'seed=' + sd + ' fastSim 未能通关'; continue }
            const s1 = performance.now()
            const rep = turboReplay(cand.prefix)
            verifyMs += performance.now() - s1
            if (rep.win) { seq = cand.prefix; win = true; break }
            err = 'seed=' + sd + ' 真实回放 ' + rep.stopped + '（taps ' + rep.taps + '/' + cand.prefix.length + '）'
          }
        } catch (e) { err = String(e) }
        finally { clearTimeout(winTimer); quietFx = false; Sound.on = snd; replaying = false; speed = sp }
        return { seq, win, err, fp, tries, effectiveSeed: FOODS[n - 1].diff.seed, solveMs: Math.round(solveMs), verifyMs: Math.round(verifyMs), totalMs: Math.round(performance.now() - t0) }
      }, { n, seedOverride, LEVELS_SRC })
      await ctx.close()
      return r
    }
    const out = {}, fps = {}, statsPerLevel = {}, seedUpdates = []
    for (let n = 1; n <= LEVELS.length; n++) {
      const r = await solveOne(n, undefined)
      const win = r.win && r.seq && r.seq.length > 0
      out[String(n)] = win ? r.seq.join('') : ''
      fps[String(n)] = r.fp
      if (r.tries > 1) console.log('  [debug] L' + n + ' effectiveSeed=' + r.effectiveSeed + ' levelsSeed=' + LEVELS[n - 1].diff.seed)
      if (r.effectiveSeed != null && r.effectiveSeed !== LEVELS[n - 1].diff.seed) {
        seedUpdates.push({ n, id: LEVELS[n - 1].id, seed: r.effectiveSeed })
        LEVELS[n - 1].diff.seed = r.effectiveSeed
      }
      statsPerLevel[String(n)] = { taps: win ? r.seq.length : 0, tries: r.tries, solveMs: r.solveMs, verifyMs: r.verifyMs, totalMs: r.totalMs }
      console.log(`  解 L${n}: ${win ? r.seq.length + ' 步' : 'FAIL ' + r.err}（尝试 ${r.tries}，solve ${(r.solveMs / 1000).toFixed(1)}s + verify ${(r.verifyMs / 1000).toFixed(1)}s，指纹 ${r.fp}）`)
      if (!win) throw new Error(`第 ${n} 关解生成失败：${r.err}`)
    }
    await browser.close()
    return { solutions: out, fingerprints: fps, statsPerLevel, seedUpdates }
  } finally { kill() }
}

// ---------- 合成 ----------
function compose(solutions) {
  const html = fs.readFileSync(path.join(BASE_DIR, 'index.html'), 'utf8')
  const beforeSha = crypto.createHash('sha256').update(html).digest('hex')
  let out = html
  const stats = {}

  // 1. FOODS 替换（尾锚：LEVEL GENERATION banner，全文件唯一）+ 机制开关注入（原作逃生口，白名单校验）
  const ALLOWED_SWITCHES = ['bellOff', 'blastOff', 'bogoOff', 'bridgeOff', 'frostOff', 'magnetOff', 'mergeOff', 'refundOff', 'uturnOff', 'zipOff']
  const mechStmts = Object.entries(variant.mechSwitches || {})
  for (const [k] of mechStmts) if (!ALLOWED_SWITCHES.includes(k)) throw new Error(`未知机制开关 FOODS.${k}（可用：${ALLOWED_SWITCHES.join(',')}）`)
  const [fs_, fe_] = locateByAnchor(out, 'const FOODS=', '/* ================= LEVEL GENERATION')
  const foodsSrc = 'const FOODS=' + serializeJS(LEVELS) + ';' + mechStmts.map(([k, v]) => `FOODS.${k}=${serializeJS(v)}`).join('')
  out = out.slice(0, fs_) + foodsSrc + out.slice(fe_)
  stats.foodsReplaced = { from: fe_ - fs_, to: foodsSrc.length, switches: Object.keys(variant.mechSwitches || {}) }

  // 2. CHAPTERS 替换（尾锚：Level thumbnails 注释；一章 20 关，末章收尾）
  const n = LEVELS.length
  const chapters = []
  for (let c = 0; c < Math.ceil(n / 20); c++) chapters.push({ key: `chapter.${c + 1}`, from: c * 20, to: Math.min(n, (c + 1) * 20) - 1 })
  const [cs_, ce_] = locateByAnchor(out, 'const CHAPTERS=', '// Level thumbnails are drawn')
  const chapSrc = 'const CHAPTERS=' + serializeJS(chapters) + ';'
  out = out.slice(0, cs_) + chapSrc + out.slice(ce_)
  stats.chaptersReplaced = { count: chapters.length }

  // 3. SOLVED 替换（inline-3 单行脚本，窄正则已在 GTA-2 验证唯一性）
  if (!/window\.SOLVED=\{[\s\S]*?\};/.test(out)) throw new Error('找不到 window.SOLVED 注入点')
  const solSrc = 'window.SOLVED=' + serializeJS(solutions || {}) + ';'
  out = out.replace(/window\.SOLVED=\{[\s\S]*?\};/, solSrc)
  stats.solvedLen = solSrc.length

  // 3.5 每日池替换（必填契约：缺失即报错；池内 id 必须存在于变体关卡，否则 dailyCard 炸 boot——GTA-3 实测）
  if (!variant.dailyPools || !variant.dailyPools.easy) throw new Error('variant.json 缺少 dailyPools.easy（原作池 slug 在变体 FOODS 中不存在，会炸 boot）')
  const ids = new Set(LEVELS.map(F => F.id))
  for (const [k, pool] of Object.entries(variant.dailyPools)) {
    const missing = pool.filter(id => !ids.has(id))
    if (missing.length) throw new Error(`dailyPools.${k} 中的关卡 id 不存在于变体关卡：${missing.join(',')}`)
    const name = k === 'easy' ? 'DAILY_EASY' : 'DAILY_HARD'
    const re = new RegExp('const ' + name + '=\\[[^\\]]*\\];')
    if (!re.test(out)) throw new Error(`找不到 ${name} 池注入点`)
    out = out.replace(re, `const ${name}=` + serializeJS(pool) + ';')
    stats['pool_' + name] = pool.length
  }

  // 4. 存档键族替换（全量字面量）
  stats.keys = {}
  for (const [orig, nk] of Object.entries(KEYS)) {
    const re = new RegExp(orig.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g')
    let c = 0; out = out.replace(re, () => { c++; return nk })
    stats.keys[orig] = { to: nk, count: c }
  }

  // 5. CSS :root 主题变量（:root 块内为纯变量声明无嵌套，首个 } 即块尾）
  if (variant.theme && variant.theme.root) {
    const rs = out.indexOf(':root')
    const re_ = out.indexOf('}', rs)
    if (rs < 0 || re_ < 0) throw new Error('找不到 :root 块')
    let root = out.slice(rs, re_)
    for (const [k, v] of Object.entries(variant.theme.root)) {
      const line = new RegExp(`(--${k}):[^;]+;`)
      if (line.test(root)) { root = root.replace(line, `$1:${v};`); stats.theme = (stats.theme || 0) + 1 }
      else throw new Error(`:root 中找不到变量 --${k}`)
    }
    out = out.slice(0, rs) + root + out.slice(re_)
  }

  // 6. i18n 短语替换（zh-CN 文案表 + HTML 静态文案全域生效；demo 变体用短语级，精确键级留给完整变体）
  if (variant.i18n && variant.i18n.text) {
    stats.i18n = {}
    for (const [oldS, newS] of Object.entries(variant.i18n.text)) {
      const re = new RegExp(oldS.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g')
      let c = 0; out = out.replace(re, () => { c++; return newS })
      stats.i18n[oldS] = { to: newS, count: c }
    }
  }

  // 6.5 groundCache 地面主题色（buildGround 硬编码 hex，唯一性检查后替换）
  if (variant.theme && variant.theme.ground) {
    stats.ground = {}
    for (const [oldH, newH] of Object.entries(variant.theme.ground)) {
      const re = new RegExp(oldH.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g')
      const c = (out.match(re) || []).length
      if (!c) throw new Error(`主题色 ${oldH} 在基础源码中未出现（基础源码变更需重校准）`)
      out = out.replace(re, () => newH)
      stats.ground[oldH] = { to: newH, count: c }
    }
  }

  // 6.8 变体自定义 CSS 注入（GTA-5 Batch 2：parade 底色/微信入口隐藏等视觉隔离）
  if (variant.theme && variant.theme.injectCss) {
    out = out.replace('</head>', `<style>/* variant inject */ ${variant.theme.injectCss}</style></head>`)
    stats.injectCss = variant.theme.injectCss.length
  }

  // 7. 标题 + 原作身份/外联隔离（GTA-4 Batch 0：SEO meta、结构化数据、统计与广告全清）
  if (variant.title) {
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${variant.title}</title>`)
    out = out.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${variant.title}">`)
  }
  const isoBefore = out.length
  out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')      // ld+json VideoGame/FAQ（原作身份）
  out = out.replace(/<script async src="https:\/\/www\.googletagmanager\.com[^>]*><\/script>\s*/g, '')  // gtag 外联
  out = out.replace(/<script>window\.dataLayer[\s\S]*?<\/script>\s*/g, '')                     // gtag consent
  out = out.replace(/<script>window\.ADS_MODE='game';<\/script><script defer src="\/assets\/ads[^<]*<\/script>\s*/g, '') // 广告
  out = out.replace(/<link rel="canonical"[^>]*>\s*/g, '')
  out = out.replace(/<meta property="og:[^>]*>\s*/g, '')
  out = out.replace(/<meta name="twitter:[^>]*>\s*/g, '')
  stats.isolationRemovedBytes = isoBefore - out.length

  // 语法自校验：主脚本能通过 vm 解析（不执行）
  const sm = out.match(/<script>([\s\S]*?)<\/script>/g) || []
  let mainScript = null
  for (const blk of sm) { const body = blk.slice(8, -9); if (body.length > 500000) { mainScript = body; break } }
  if (!mainScript) throw new Error('产物中找不到主脚本')
  try { new vm.Script(mainScript, { filename: 'variant-main.js' }) } catch (e) { throw new Error('合成产物主脚本语法错误: ' + e.message) }

  const afterSha = crypto.createHash('sha256').update(out).digest('hex')
  return { out, beforeSha, afterSha, stats }
}

// ---------- SEO 章节缩略图（每章首关 drawArt 截图） ----------
async function solveLevelsThumbs() {
  const SERVE = path.join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs')
  const port = 8943
  const server = spawn(process.execPath, [SERVE, '--dir', outDir, '--port', String(port), '--no-open'], { stdio: 'ignore' })
  const kill = () => { try { process.platform === 'win32' ? execSync(`taskkill //F //T //PID ${server.pid}`, { stdio: 'ignore' }) : server.kill('SIGKILL') } catch { } }
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/index.html`)).ok) break } catch { } await new Promise(r => setTimeout(r, 500)) }
    const chromium = await loadChromium()
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' })
    await page.waitForFunction(() => typeof FOODS !== 'undefined' && typeof boot === 'function', null, { timeout: 30000 })
    const thumbs = await page.evaluate((nLevels) => {
      const out = {}
      for (let ch = 0; ch < Math.ceil(nLevels / 20); ch++) {
        const li = ch * 20
        if (li >= FOODS.length) break
        const cv = document.createElement('canvas')
        drawArt(cv, FOODS[li], 8)
        out[String(li + 1) + '.png'] = cv.toDataURL('image/png')
      }
      return out
    }, LEVELS.length)
    await browser.close()
    return thumbs
  } finally { kill() }
}

// ---------- 主流程 ----------
async function main() {
  const baseShaNow = crypto.createHash('sha256').update(fs.readFileSync(path.join(BASE_DIR, 'index.html'))).digest('hex')

  // seed 写回：solve 的 seed 重试生效后，levels.variant.mjs 必须同步（产物 tray 与解同源）
  const applySeedUpdates = (updates) => {
    if (!updates || !updates.length) return
    const lines = fs.readFileSync(path.join(varDir, 'levels.variant.mjs'), 'utf8').split('\n')
    for (const u of updates) {
      let hit = -1
      for (let i = 0; i < lines.length; i++) if (lines[i].includes("id: '" + u.id + "'")) { hit = i; break }
      if (hit < 0) throw new Error('写回 seed 失败：找不到 ' + u.id + ' 条目')
      if (!lines[hit].includes('seed:')) throw new Error('写回 seed 失败：' + u.id + ' 条目行内无 seed 字段')
      lines[hit] = lines[hit].replace(/seed:\s*\d+/, 'seed: ' + u.seed)
      console.log(`  seed 写回 L${u.n} ${u.id} -> ${u.seed}`)
    }
    fs.writeFileSync(path.join(varDir, 'levels.variant.mjs'), lines.join('\n'))
    for (const u of updates) LEVELS[u.n - 1].diff.seed = u.seed
  }

  // 解序列：已有 solution.json 用之（含逐关指纹）；否则 --solve 生成
  let solutions = null, fingerprints = {}, solveStats = null
  const solFile = path.join(varDir, 'solution.json')
  if (fs.existsSync(solFile)) {
    const solData = JSON.parse(fs.readFileSync(solFile, 'utf8'))
    solutions = solData.solutions || solData; fingerprints = solData.fingerprints || {}
    applySeedUpdates(solData.seedUpdates)
    console.log(`解序列：读取 ${path.basename(solFile)}（${Object.keys(solutions).length} 关，${Object.keys(fingerprints).length} 条指纹）`)
  } else if (solveOnly || !has('--skip-solve')) {
    console.log('解序列：smartPlay 搜索中（真实游戏环境加载关卡 → fastSim look-ahead 搜索 → turbo 全量确认）...')
    const r = await solveLevels(); solutions = r.solutions; fingerprints = r.fingerprints; solveStats = r.statsPerLevel
    fs.writeFileSync(solFile, JSON.stringify({ solutions, fingerprints, statsPerLevel: solveStats, seedUpdates: r.seedUpdates }, null, 1)); console.log(`  已写入 ${path.basename(solFile)}`)
    applySeedUpdates(r.seedUpdates)
  }
  else console.log('解序列：--skip-solve，SOLVED 置空（仅用于结构试验，不可游玩验证）')

  const { out, beforeSha, afterSha, stats } = compose(solutions)
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'index.html'), out)
  // 启动壳（与 game-clone 产物约定一致，产物自包含可独立运行）
  fs.writeFileSync(path.join(outDir, '_local.html'),
    `<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><title>${variant.title || variant.id}（本地离线版）</title>\n<style>html,body{margin:0;height:100%;background:${variant.theme?.root?.soil || '#211811'};overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>\n<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>\n`)
  const meta = {
    variant: variant.id, baseDir: path.relative(REPO, BASE_DIR),
    baseSha256: baseShaNow,            // 基础源码指纹（validate 核对只读性）
    levels: LEVELS.length,
    solutionKeys: Object.keys(solutions || {}).length,
    solveStats: solveStats, // 口径：仅本次构建执行 solve 时有值；读取分支为 null（权威= solution.json.statsPerLevel）
    levelFingerprints: fingerprints,   // 逐关 levelPrint（解序列与关卡版本的绑定追溯）
    compose: stats,
    outputSha256: afterSha,
    levelsFingerprintSource: 'levels.variant.mjs@' + crypto.createHash('sha256').update(fs.readFileSync(path.join(varDir, 'levels.variant.mjs'))).digest('hex').slice(0, 12),
    variantJsonSource: crypto.createHash('sha256').update(fs.readFileSync(path.join(varDir, 'variant.json'))).digest('hex').slice(0, 12),
  }

  // 资源闭包：运行必需资源复制（白名单式，避免 SEO 内页链接误报）+ 完整性检查
  fs.cpSync(path.join(BASE_DIR, 'fonts.css'), path.join(outDir, 'fonts.css'))
  fs.cpSync(path.join(BASE_DIR, 'fonts'), path.join(outDir, 'fonts'), { recursive: true })
  if (fs.existsSync(path.join(BASE_DIR, 'img', 'minigame-qr.png'))) {
    fs.mkdirSync(path.join(outDir, 'img'), { recursive: true })
    fs.cpSync(path.join(BASE_DIR, 'img', 'minigame-qr.png'), path.join(outDir, 'img', 'minigame-qr.png'))
  }
  const missing = []
  if (!fs.existsSync(path.join(outDir, 'fonts.css'))) missing.push('fonts.css')
  const cssRefs = [...new Set([...fs.readFileSync(path.join(outDir, 'fonts.css'), 'utf8').matchAll(/\.\/fonts\/[^)]+/g)].map(m => m[0]))]
  for (const ref of cssRefs) if (!fs.existsSync(path.join(outDir, ref))) missing.push(ref)
  if (out.includes('/img/minigame-qr.png') && !fs.existsSync(path.join(outDir, 'img', 'minigame-qr.png'))) missing.push('/img/minigame-qr.png')
  if (missing.length) throw new Error('产物资源闭包不完整，缺失：' + missing.join(', '))
  stats.resourcesClosed = { fonts: fs.readdirSync(path.join(outDir, 'fonts')).length, cssRefs: cssRefs.length }

  // SEO 章节缩略图：img/levels/<20k+1>.png（每章首关 drawArt 截图，原作同规格）
  if (!has('--no-thumbs')) {
    fs.mkdirSync(path.join(outDir, 'img', 'levels'), { recursive: true })
    const thumbs = await solveLevelsThumbs()
    for (const [name, dataUrl] of Object.entries(thumbs)) {
      fs.writeFileSync(path.join(outDir, 'img', 'levels', name), Buffer.from(dataUrl.split(',')[1], 'base64'))
    }
    stats.thumbs = Object.keys(thumbs).length
  }

  fs.writeFileSync(path.join(outDir, 'build-meta.json'), JSON.stringify(meta, null, 1))

  // 资源包 manifest：产物全部文件清单 + SHA256（validate 校验漂移）
  {
    const manifest = {}
    const walk = (dir, rel) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const fp = path.join(dir, e.name), rp = rel ? rel + '/' + e.name : e.name
        if (e.isDirectory()) { if (rp !== 'validation') walk(fp, rp); continue }
        if (rp === 'resources-manifest.json' || rp.startsWith('.reference')) continue
        manifest['/' + rp.split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex')
      }
    }
    walk(outDir, '')
    fs.writeFileSync(path.join(outDir, 'resources-manifest.json'), JSON.stringify(manifest, null, 1))
    stats.manifestFiles = Object.keys(manifest).length
  }

  console.log(`构建完成 → ${path.relative(REPO, outDir)}`)
  console.log(`  关卡 ${LEVELS.length} · 解 ${meta.solutionKeys} · 基础源码 SHA ${baseShaNow.slice(0, 12)} · 产物 SHA ${afterSha.slice(0, 12)} · 资源闭包 ${cssRefs.length} 字体引用完整`)
  process.exit(0)
}

main().catch(e => { console.error(e.message || e); process.exit(1) })
