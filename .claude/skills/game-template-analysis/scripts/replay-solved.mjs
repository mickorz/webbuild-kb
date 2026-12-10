#!/usr/bin/env node
// replay-solved.mjs —— SOLVED 自动化回归（GTA-2）
// 四层验证：
//   static  L1 静态完整性：SOLVED 覆盖 1..N、序列字符只含 0-3、与 FOODS 数量对齐
//   fast    L2 规则模拟回归：游戏自带 fastSim（rules-only）全量回放 SOLVED
//   turbo   L3 真实引擎回归：镜像 playOutG（游戏自己的回放原语）驱动真实 advance/step/bite，全量
//   visible L4 真实点击抽样：.box.front 真实 DOM 点击 + 胜利界面断言 + 截图（代表关卡样本）
//   compare 汇总：模拟通过/真实失败 等四类分类（模拟器与真实运行分歧定位）
// 用法：
//   node replay-solved.mjs --dir <游戏目录> [--mode all|static|fast|turbo|visible]
//       [--from 1] [--to N] [--stop-on-fail] [--headed] [--visible N] [--out <目录>] [--port 8930]
// 原则：不改原始游戏源码；独立浏览器上下文（全新 incognito，不碰真实存档）；逐关记录，失败可定位。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, execSync } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SKILL = path.dirname(HERE)               // .claude/skills/game-template-analysis
const REPO = path.resolve(SKILL, '..', '..', '..')
const SERVE = path.join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs')

function parseArgs(argv) {
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const has = k => argv.includes(k)
  return { val, has }
}
const { val, has } = parseArgs(process.argv.slice(2))
const gameDir = path.resolve(val('--dir') || path.join(REPO, 'workspace/game-clone/standalone/antpixelpuzzle'))
const slug = path.basename(gameDir)
const mode = val('--mode') || 'all'
const from = parseInt(val('--from') || '1', 10)
const to = parseInt(val('--to') || '0', 10) // 0 = 自动（SOLVED 覆盖数）
const outDir = path.resolve(val('--out') || path.join(REPO, 'dev-examples/game-template-analysis', slug, 'out'))
const port = parseInt(val('--port') || '8930', 10)
const visibleN = parseInt(val('--visible') || '10', 10)
const stopOnFail = has('--stop-on-fail')
const headed = has('--headed')

fs.mkdirSync(outDir, { recursive: true })
fs.mkdirSync(path.join(outDir, 'screenshots'), { recursive: true })
const t0 = Date.now()
const log = (...a) => console.log(...a)

// ---------- L1 静态层 ----------
function staticLayer() {
  const html = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8')
  const m = html.match(/window\.SOLVED=(\{[\s\S]*?\});/)
  if (!m) throw new Error('index.html 中找不到 window.SOLVED')
  const SOLVED = JSON.parse(m[1])
  // FOODS 条目数：方法简写 build(){ 与序列化形态 build: function [name]( 都兼容
  const chunkCount = (html.match(/build\(\)\{|build:\s*function[^({]*\(/g) || []).length
  const keys = Object.keys(SOLVED).map(Number).sort((a, b) => a - b)
  const problems = []
  const max = keys[keys.length - 1] || 0
  for (let n = 1; n <= max; n++) if (!(n in SOLVED)) problems.push(`缺号 ${n}`)
  for (const k of keys) {
    const s = SOLVED[k]
    if (typeof s !== 'string' || !/^[0-3]+$/.test(s) || !s.length) problems.push(`第${k}关序列非法: ${JSON.stringify(String(s).slice(0, 20))}`)
  }
  // 硬断言（GTA-2 验收后补）：数量一致性不再是展示项，不一致直接报错拒验
  if (chunkCount !== keys.length) throw new Error(`L1 硬断言失败：SOLVED ${keys.length} 条 ≠ FOODS ${chunkCount} 条（关卡增删后解序列未同步）`)
  if (problems.length) throw new Error(`L1 硬断言失败：${problems.slice(0, 5).join('; ')}`)
  return {
    solvedCount: keys.length, maxKey: max, foodsCountStatic: chunkCount,
    contiguous: problems.length === 0, problems,
    solvable: (n) => (SOLVED[String(n)] || ''),
  }
}

// ---------- playwright 解析（与 game-clone capture-core 同法） ----------
async function loadChromium() {
  const { createRequire } = await import('node:module')
  const { join, dirname } = await import('node:path')
  const paths = [process.cwd()]
  let dir = process.cwd()
  for (let i = 0; i < 8; i++) { paths.push(join(dir, 'common'), join(dir, 'workspace', 'common')); const up = dirname(dir); if (up === dir) break; dir = up }
  const req = createRequire(join(process.cwd(), 'package.json'))
  let entry
  try { entry = req.resolve('playwright', { paths }) } catch { return null }
  const mod = await import(await import('node:url').then(u => u.pathToFileURL(entry).href))
  return mod.chromium ?? (mod.default && mod.default.chromium)
}

// ---------- 本地服务 ----------
function startServer() {
  const child = spawn(process.execPath, [SERVE, '--dir', gameDir, '--port', String(port), '--no-open'], { stdio: 'ignore', detached: false })
  const kill = () => { try { process.platform === 'win32' ? execSync(`taskkill //F //T //PID ${child.pid}`, { stdio: 'ignore' }) : child.kill('SIGKILL') } catch { } }
  return { child, kill }
}
async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/index.html`); if (r.ok) return true } catch { }
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('本地服务 60s 未就绪')
}

// ---------- 页面驱动（turbo 镜像 playOutG 的核心，带插桩） ----------
// 注意：必须传真函数（Playwright 会序列化函数体后带参调用；传字符串只会被当表达式求值）
// speed=30：实测与 playOutG 的 speed=3 结果逐位一致（win/taps/left/槽位指纹全等，见 05 文档）——
// 游戏确定性基于 TICK（整格时钟）而非墙钟，speed 只改每次 advance 消耗的 tick 数，不改结局。
const TURBO_FN = (ns) => ns.map(n => {
  const seq = (SOLVED[String(n)] || '').split('').map(Number);
  const sp = speed, snd = Sound.on;
  quietFx = true; Sound.on = false; replaying = true; speed = 30;
  const t0p = performance.now();
  let win = false, s = 0, it = 0, stopped = 'end', refusedAt = -1, err = null;
  let final = null;
  try {
  // fp 稳定化（GTA-5 Batch 1）：buildLevel 输出依赖 context 操作历史（loadLevel/fastSim 均泄漏），
  // 循环 loadLevel 直到 levelPrint 连续两次一致（上限 12 次），此后 tray 对本 context 稳定
  const stabilize = (n) => {
    const fps = []
    for (let k = 0; k < 12; k++) {
      loadLevel(n - 1, true); layout()
      const f = levelPrint(LV)
      if (fps.length && fps[fps.length - 1] === f) return { fp: f, k: k + 1 }
      fps.push(f)
    }
    return { fp: fps[fps.length - 1] || '', k: 12, unstable: true }
  }

    stabilize(n - 1 + 1)
    const fp = levelPrint(LV); void fp
    loadLevel(n - 1, true); layout();
    while (it < 200000) {
      it++;
      if (over) { win = left === 0; break; }
      if (idleNow()) {
        if (s < seq.length) {
          const before = LV.cols.flat().length;
          try { takeBox(seq[s], 0); } catch (e) { err = String(e); stopped = 'throw'; break; }
          if (LV.cols.flat().length === before) { refusedAt = s; stopped = 'refused'; break; }
          s++;
        } else { stopped = 'stalled'; break; }
      }
      advance(1 / 60);
      if ((it & 511) === 0 && performance.now() - t0p > 20000) { stopped = 'timeout'; break; }
    }
    if (it >= 200000 && stopped === 'end') stopped = 'itcap';
    final = { left, colored: LV.colored, slots: slots.slice(0, slotCount).map(x => x.box ? { c: x.box.c, n: x.box.n } : null), cols: LV.cols.map(c => c.length), total0: LV.cols.flat().length + 0, seqLen: seq.length };
  } catch (e) { err = String(e); stopped = stopped === 'end' ? 'throw' : stopped; }
  finally { clearTimeout(winTimer); quietFx = false; Sound.on = snd; replaying = false; speed = sp; }
  return { n, win, taps: s, seqLen: seq.length, iterations: it, stopped, refusedAt, err, final };
});

const FAST_FN = (ns) => ns.map(n => {
  const seq = (SOLVED[String(n)] || '').split('').map(Number);
  try {
    const L = buildLevel(n - 1);
    const mechs = levelMechs(L);
    // prefix=seq：fastSim 按固定列序列走（step<prefix.length 时直接取 prefix[step]）
    const win = fastSim(L.E, L.cols, L.baseSlots, () => null, SOLVE_RND, seq, null, null);
    return { n, win, seqLen: seq.length, mechs, W: L.W, H: L.H, slots: L.baseSlots };
  } catch (e) { return { n, error: String(e), win: false, mechs: [], seqLen: 0 }; }
});

const MECHS_FN = () => DAILY_MECHS.map((m, i) => ({ m, i }));

// ---------- 可见层（真实点击） ----------
async function visibleLayer(browser, port, sample, results) {
  // 三合一（GTA-5 Batch 2）：fresh context → 真实 UI 进关 → 当前 tray 上运行时求解 → 真实点击执行 → 三星断言
  // 注意：每次 loadLevel 产生不同 tray（跨调用泄漏，GTA-4 已知坑）——解必须在「点击时」的 tray 上求解，
  // 因此 openLevel 后不做任何 loadLevel，直接在当前 LV 上 smartPlay 求解并点击
  for (const n of sample) {
    const rec = { n, mode: 'visible', took: 0, seqLen: 0, win: null, durationMs: 0, screenshot: null, err: null, stars: null }
    const t1 = Date.now()
    let seq = []
    let ctx = null, page = null
    try {
      ctx = await browser.newContext({ viewport: { width: 1524, height: 700 } })
      page = await ctx.newPage()
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' })
      await page.waitForFunction(() => typeof FOODS !== 'undefined' && typeof boot === 'function', null, { timeout: 30000 })
      await page.waitForTimeout(1500)
      await page.evaluate((n) => { openLevel(n - 1) }, n)
      await page.waitForTimeout(1200)
      for (let i = 0; i < 10 && !(await page.evaluate(() => document.querySelector('#introBox').hidden)); i++) {
        await page.click('#introOk'); await page.waitForTimeout(200)
      }
      await page.evaluate(() => { if (speed === 1) document.querySelector('#speedBtn').click(); })
      await page.evaluate(() => { if (speed === 2) document.querySelector('#speedBtn').click(); })
      // 当前 tray 上运行时求解（点击即验证，无回放环节——回放会换 tray）
      seq = await page.evaluate((n) => {
        const sp = speed, snd = Sound.on
        quietFx = true; Sound.on = false; replaying = true; speed = 30
        let seq = null, err = null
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
          const r = smartPlayExtract(LV.E, LV.cols, LV.baseSlots, 6)
          if (!(r.win && r.prefix.length > 0)) err = 'smartPlay 未通关（当前 tray 无 fastSim 可通解）'
          else seq = r.prefix
        } catch (e) { err = String(e) }
        finally { clearTimeout(winTimer); quietFx = false; Sound.on = snd; replaying = false; speed = sp }
        if (err) throw new Error(err)
        return seq
      }, n)
      rec.seqLen = seq.length
      // 真实点击执行解序列
      for (const ci of seq) {
        await page.waitForFunction(() => over || idleNow(), null, { timeout: 180000, polling: 250 })
        if (await page.evaluate(() => over)) break
        await page.click(`#tray .tcol:nth-child(${ci + 1}) .box.front`, { timeout: 10000 })
        rec.took++
      }
      await page.waitForFunction(() => over && (!document.querySelector('#winBox').hidden || !document.querySelector('#loseBox').hidden), null, { timeout: 180000, polling: 250 })
      const state = await page.evaluate(() => ({ over, left, winShown: !document.querySelector('#winBox').hidden, loseShown: !document.querySelector('#loseBox').hidden, stars: document.querySelector('#winStars') ? document.querySelector('#winStars').textContent : '' }))
      rec.win = state.winShown && !state.loseShown && state.left === 0 && (state.stars.match(/★/g) || []).length === 3
      rec.stars = (state.stars.match(/★/g) || []).length
      rec.state = state
      const shot = path.join(outDir, 'screenshots', `visible-${String(n).padStart(3, '0')}-${rec.win ? 'win' : 'lose'}.png`)
      await page.screenshot({ path: shot })
      rec.screenshot = path.relative(outDir, shot)
      await ctx.close()
    } catch (e) {
      rec.err = String(e).slice(0, 300)
      try { if (page) await page.screenshot({ path: path.join(outDir, 'screenshots', `visible-${String(n).padStart(3, '0')}-error.png`) }) } catch { }
      try { await ctx.close() } catch { }
    }
    rec.durationMs = Date.now() - t1
    results.push(rec)
    console.log(`  [visible] 第${n}关 ${rec.win === null ? 'ERROR' : rec.win ? 'WIN/' + rec.stars + '星' : 'LOSE'} (${rec.took}/${rec.seqLen} taps, ${(rec.durationMs / 1000).toFixed(0)}s)${rec.err ? ' ' + rec.err.slice(0, 120) : ''}`)
    if (stopOnFail && (rec.err || rec.win === false)) break
  }
}

// ---------- 主流程 ----------
async function main() {
  log(`SOLVED 自动化回归 · 游戏: ${slug} · 模式: ${mode} · 范围: ${from}-${to || 'auto'}`)
  const st = staticLayer()
  const N = to || st.maxKey
  log(`L1 静态: SOLVED ${st.solvedCount} 条 / 最大 ${st.maxKey} / FOODS(chunk口径) ${st.foodsCountStatic} ${st.contiguous ? '覆盖完整' : '有问题: ' + st.problems.slice(0, 5).join('; ')}`)
  const results = { static: { solvedCount: st.solvedCount, maxKey: st.maxKey, foodsCountStatic: st.foodsCountStatic, contiguous: st.contiguous, problems: st.problems }, fast: [], turbo: [], visible: [], compare: null }
  if (st.problems.length) fs.writeFileSync(path.join(outDir, 'failures.json'), JSON.stringify({ static: st.problems }, null, 1))

  if (mode === 'static') { writeOutputs(results); return }
  if (st.contiguous === false && st.problems.length > 20) { log('静态层问题过多，中止'); writeOutputs(results); return }

  const chromium = await loadChromium()
  if (!chromium) { console.error('找不到 playwright。请在装有它的目录执行：npm i -D playwright && npx playwright install chromium'); process.exit(1) }
  const server = startServer()
  try {
    await waitServer()
    const browser = await chromium.launch({ headless: !headed })
    const context = await browser.newContext({ viewport: { width: 1524, height: 700 } })  // 全新上下文：不碰真实存档
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)))
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' })
    await page.waitForFunction(() => typeof FOODS !== 'undefined' && typeof boot === 'function', null, { timeout: 30000 })
    const foodsLen = await page.evaluate(() => FOODS.length)
    results.static.foodsCountRuntime = foodsLen
    if (foodsLen !== st.solvedCount) throw new Error(`L1 硬断言失败：运行时 FOODS.length ${foodsLen} ≠ SOLVED ${st.solvedCount}（验证器不能对不完整的资产报通过）`)
    log(`页面就绪：FOODS.length=${foodsLen}（与 SOLVED 一致，硬断言通过）`)
    const levels = []
    for (let n = from; n <= Math.min(N, st.maxKey); n++) levels.push(n)

    let mechsMap = null
    // L2 fast 全量
    if (mode === 'all' || mode === 'fast') {
      log(`L2 fastSim 规则模拟（${levels.length} 关）...`)
      const t1 = Date.now()
      for (let i = 0; i < levels.length; i += 20) {
        const batch = levels.slice(i, i + 20)
        const rs = await page.evaluate(FAST_FN, batch)
        for (const r of rs) results.fast.push(r)
        if ((i % 100) === 0 || i + 20 >= levels.length) log(`  fast ${Math.min(i + 20, levels.length)}/${levels.length}`)
      }
      const fails = results.fast.filter(r => !r.win)
      log(`\r  fast 完成：${results.fast.length - fails.length}/${results.fast.length} 通过，耗时 ${((Date.now() - t1) / 1000).toFixed(1)}s`)
      mechsMap = {}
      for (const r of results.fast) if (r.mechs) for (const m of r.mechs) (mechsMap[m] = mechsMap[m] || []).push(r.n)
      results.fastMechsMap = mechsMap
    }

    // L3 turbo 真实引擎全量（每关 fresh context：变体关卡走 deal 随机 tray，
    // 跨关全局泄漏会污染 tray（GTA-4 Batch 2 实测）；原作关多为 fromLayout 固定 tray 不受影响）
    if (mode === 'all' || mode === 'turbo') {
      log(`L3 turbo 真实引擎回放（${levels.length} 关，每关独立 context）...`)
      const t1 = Date.now()
      // 每关 fresh context：变体关卡走 deal 随机 tray，跨关全局泄漏会污染 tray（GTA-4 Batch 2 实测）；
      // 原作关多为 fromLayout 固定 tray 不受影响
      for (let i = 0; i < levels.length; i++) {
        const n = levels[i]
        let r
        try {
          const ctx = await browser.newContext({ viewport: { width: 1524, height: 700 } })
          const p2 = await ctx.newPage()
          await p2.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' })
          await p2.waitForFunction(() => typeof FOODS !== 'undefined', null, { timeout: 30000 })
          r = (await p2.evaluate(TURBO_FN, [n]))[0]
          await ctx.close()
        } catch (e) { r = { n, win: false, stopped: 'eval-throw', err: String(e).slice(0, 200), taps: 0, seqLen: 0, iterations: 0, refusedAt: -1, final: null } }
        results.turbo.push(r)
        if ((i % 50) === 0 || i + 1 >= levels.length) log(`  turbo ${i + 1}/${levels.length} (${((Date.now() - t1) / 1000).toFixed(0)}s) 通过 ${results.turbo.filter(x => x.win).length}`)
        if (stopOnFail && !r.win) { log(`  --stop-on-fail：第 ${n} 关失败，停止`); break }
      }
      const fails = results.turbo.filter(r => !r.win)
      log(`  turbo 完成：${results.turbo.length - fails.length}/${results.turbo.length} 通过，耗时 ${((Date.now() - t1) / 1000).toFixed(1)}s`)
    }

    // L4 visible 真实点击抽样
    if (mode === 'all' || mode === 'visible') {
      if (!mechsMap) {
        mechsMap = await page.evaluate(() => { const map = {}; for (let i = 0; i < FOODS.length; i++) { try { const L = buildLevel(i); for (const m of levelMechs(L)) (map[m] = map[m] || []).push(i + 1) } catch { } } return map })
        results.fastMechsMap = mechsMap
      }
      // 代表样本：每机制首现关（避开前 4 关教学 coach），再补机制最多的组合关
      const mechsOrder = await page.evaluate(MECHS_FN)
      const sample = []
      for (const { m } of mechsOrder) {
        const cands = (mechsMap[m] || []).filter(n => n >= 5 && n >= from && n <= N)
        if (cands.length && !sample.includes(cands[0])) sample.push(cands[0])
      }
      const combos = levels.filter(n => n >= 5).map(n => ({ n, c: Object.entries(mechsMap).filter(([, a]) => a.includes(n)).length })).sort((a, b) => b.c - a.c).slice(0, 2)
      for (const c of combos) if (!sample.includes(c.n)) sample.push(c.n)
      const chosen = sample.slice(0, visibleN)
      log(`L4 visible 真实点击抽样（${chosen.length} 关：${chosen.join(', ')}）...`)
      await visibleLayer(browser, port, chosen, results.visible)
    }

    results.pageErrors = pageErrors
    await browser.close()
  } finally { server.kill() }

  // compare 分类
  if (results.fast.length && results.turbo.length) {
    const map = new Map(results.turbo.map(r => [r.n, r]))
    const cls = { passBoth: [], simOnly: [], realOnly: [], failBoth: [] }
    for (const f of results.fast) {
      const t = map.get(f.n)
      if (!t) continue
      if (f.win && t.win) cls.passBoth.push(f.n)
      else if (f.win && !t.win) cls.simOnly.push(f.n)
      else if (!f.win && t.win) cls.realOnly.push(f.n)
      else cls.failBoth.push(f.n)
    }
    results.compare = { passBoth: cls.passBoth.length, simOnly: cls.simOnly, realOnly: cls.realOnly, failBoth: cls.failBoth }
  }
  results.durationMs = Date.now() - t0
  writeOutputs(results)
  process.exit(0)
}

function writeOutputs(results) {
  fs.writeFileSync(path.join(outDir, 'replay-results.json'), JSON.stringify(results, null, 1))
  // failures.json：四层所有失败记录（含定位信息）
  const failures = []
  for (const r of results.fast || []) if (!r.win) failures.push({ layer: 'fast', n: r.n, seqLen: r.seqLen, err: r.error })
  for (const r of results.turbo || []) if (!r.win) failures.push({ layer: 'turbo', n: r.n, taps: r.taps, seqLen: r.seqLen, stopped: r.stopped, refusedAt: r.refusedAt, err: r.err, final: r.final })
  for (const r of results.visible || []) if (r.win === false || r.err) failures.push({ layer: 'visible', n: r.n, took: r.took, err: r.err, state: r.state, screenshot: r.screenshot })
  fs.writeFileSync(path.join(outDir, 'failures.json'), JSON.stringify(failures, null, 1))
  // replay-report.md
  const L = []
  L.push(`# SOLVED 自动化回归报告（${slug}）`, '')
  L.push(`时间：${new Date().toISOString()} · 总耗时 ${((results.durationMs || 0) / 1000).toFixed(1)}s`, '')
  L.push(`## L1 静态完整性`, '')
  L.push(`- SOLVED 条目：${results.static.solvedCount}（最大键 ${results.static.maxKey}）`)
  L.push(`- FOODS 数量（静态 chunk 口径 / 运行时）：${results.static.foodsCountStatic} / ${results.static.foodsCountRuntime ?? '未测'}`)
  L.push(`- 覆盖连续：${results.static.contiguous ? '是' : '否 ' + results.static.problems.slice(0, 10).join('; ')}`, '')
  if (results.fast?.length) {
    const pass = results.fast.filter(r => r.win).length
    L.push(`## L2 fastSim 规则模拟（全量）`, '', `通过 ${pass}/${results.fast.length}`, '')
  }
  if (results.turbo?.length) {
    const pass = results.turbo.filter(r => r.win).length
    const byStop = {}
    for (const r of results.turbo) if (!r.win) byStop[r.stopped] = (byStop[r.stopped] || 0) + 1
    L.push(`## L3 turbo 真实引擎回放（全量，镜像 playOutG）`, '', `通过 ${pass}/${results.turbo.length}` + (pass < results.turbo.length ? `，失败分类 ${JSON.stringify(byStop)}` : ''), '')
  }
  if (results.visible?.length) {
    const pass = results.visible.filter(r => r.win).length
    L.push(`## L4 visible 真实点击（抽样）`, '', `胜利界面断言通过 ${pass}/${results.visible.length}`, '')
  }
  if (results.compare) {
    L.push(`## 对照分类（fast vs turbo）`, '')
    L.push(`- 双通过：${results.compare.passBoth}`)
    L.push(`- 仅模拟通过（模拟器偏乐观，需人工看）：${results.compare.simOnly.join(', ') || '无'}`)
    L.push(`- 仅真实通过：${results.compare.realOnly.join(', ') || '无'}`)
    L.push(`- 双失败：${results.compare.failBoth.join(', ') || '无'}`, '')
  }
  if (results.pageErrors?.length) L.push(`## 页面异常（pageerror）`, '', ...results.pageErrors.slice(0, 20).map(e => `- ${e}`), '')
  fs.writeFileSync(path.join(outDir, 'replay-report.md'), L.join('\n'))
  log(`产物：${path.join(outDir, 'replay-results.json')} / failures.json / replay-report.md`)
}

main().catch(e => { console.error(e); process.exit(1) })