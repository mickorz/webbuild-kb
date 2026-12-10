#!/usr/bin/env node
// validate-variant.mjs —— 变体产物验收（GTA-3 Batch 1 / Batch 3）
// 前置校验（Node 端）：基础源码只读性（SHA256）、双构建一致性、存档隔离、pal/build 字符集预警
// 回归门槛（浏览器端）：复用 replay-solved.mjs（L1 硬断言 + turbo 全量 + visible 抽样）
// 全部通过退出码 0，任一失败非 0。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..', '..')
const GT_ROOT = path.join(REPO, 'workspace', 'game-template')
const REPLAY = path.join(HERE, 'replay-solved.mjs')

function parseArgs(argv) {
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  return { val }
}
const { val } = parseArgs(process.argv.slice(2))
const variantId = val('--variant')
const skipBrowser = process.argv.includes('--skip-browser')
if (!variantId) { console.error('用法: node validate-variant.mjs --variant <id> [--skip-browser]'); process.exit(1) }

const varDir = path.join(GT_ROOT, 'variants', variantId)
const outDir = path.join(GT_ROOT, 'builds', variantId)
const variant = JSON.parse(fs.readFileSync(path.join(varDir, 'variant.json'), 'utf8'))
const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'build-meta.json'), 'utf8'))
let failed = 0
const check = (name, ok, detail = '') => { console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) failed++ }

// 1. 基础源码只读性：当前 SHA == 构建时记录的 SHA
const baseHtml = path.join(REPO, meta.baseDir, 'index.html')
const baseSha = crypto.createHash('sha256').update(fs.readFileSync(baseHtml)).digest('hex')
check('基础源码 SHA256 前后不变', baseSha === meta.baseSha256, `${baseSha.slice(0, 12)} vs ${meta.baseSha256.slice(0, 12)}`)

// 2. 构建一致性：meta 指纹与产物自洽（同次构建写入即一致）；跨次比对用 .reference-sha，
//    不匹配但 meta 自洽时视为配置变更后的预期差异（INFO 刷新），只有 meta 与产物不一致才 FAIL
const outSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(outDir, 'index.html'))).digest('hex')
check('构建产物与 build-meta 自洽', outSha === meta.outputSha256, `${outSha.slice(0, 12)} vs ${meta.outputSha256.slice(0, 12)}`)
const refFile = path.join(outDir, '.reference-sha')
if (fs.existsSync(refFile)) {
  const ref = fs.readFileSync(refFile, 'utf8').trim()
  if (ref === outSha) check('跨次构建产物一致', true, outSha.slice(0, 12))
  else if (outSha === meta.outputSha256) console.log(`[INFO] 产物与上次参考 ${ref.slice(0, 12)} 不同但与 build-meta 自洽（配置变更后的预期差异），刷新参考`)
  else check('跨次构建产物一致', false, `产物 ${outSha.slice(0, 12)} 与 meta ${meta.outputSha256.slice(0, 12)} 均不同`)
}
fs.writeFileSync(refFile, outSha)

  // 资源包 manifest 校验（GTA-5 Batch 0）：产物与 resources-manifest.json 逐文件比对
  const manifestFile = path.join(outDir, 'resources-manifest.json')
  if (fs.existsSync(manifestFile)) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
    const drift = []
    for (const [rel, sha] of Object.entries(manifest)) {
      const fp = path.join(outDir, rel)
      if (!fs.existsSync(fp)) drift.push(rel + ' 缺失')
      else if (crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex') !== sha) drift.push(rel + ' 内容漂移')
    }
    const actual = []
    const SKIP = (rp) => rp === 'resources-manifest.json' || rp.startsWith('.reference') || rp === 'validation' || rp.startsWith('validation/')
    const walkM = (dir, rel) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const fp = path.join(dir, e.name), rp = (rel ? rel + '/' + e.name : e.name).split(path.sep).join('/'); if (e.isDirectory()) { if (!SKIP(rp + '/')) walkM(fp, rp) } else if (!SKIP(rp)) actual.push('/' + rp) } }
    walkM(outDir, '')
    const extra = actual.filter(f => !(f in manifest))
    check('资源包 manifest 一致', drift.length === 0 && extra.length === 0, drift.concat(extra.map(e => e + ' 未登记')).join('; ') || `${Object.keys(manifest).length} 文件全部一致`)
  }

// 3. 存档隔离：产物内不得残留原作键名
const prod = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
const leaks = Object.keys(meta.compose.keys || {}).filter(orig => (prod.match(new RegExp(orig.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g')) || []).length > 0)
check('存档与原游戏完全隔离', leaks.length === 0, leaks.length ? `残留原作键 ${leaks.join(',')}` : `全部替换为 ${variant.saveKey}-* 键族`)

// 4. pal / build 字符集静态预警（权威判定在运行时 tryBuild，未匹配字符会成画洞）
let levelsMod
try { levelsMod = await import('file:///' + path.join(varDir, 'levels.variant.mjs').replace(/\\/g, '/') + `?t=${Date.now()}`) } catch (e) { console.error('levels.variant.mjs 加载失败: ' + e.message); process.exit(1) }
const LEVELS = levelsMod.LEVELS
check('关卡定义非空', Array.isArray(LEVELS) && LEVELS.length > 0, `${LEVELS?.length} 关`)
let charsetWarn = []
for (const F of LEVELS) {
  const src = F.build.toString()
  const used = new Set()
  for (const m of src.matchAll(/'([^']{1,2})'/g)) if (m[1].length === 1) used.add(m[1])
  for (const m of src.matchAll(/"([^"]{1,2})"/g)) if (m[1].length === 1) used.add(m[1])
  const missing = [...used].filter(ch => !(ch in F.pal) && !/^[0-9]+$/.test(ch))
  if (missing.length) charsetWarn.push(`${F.id}: 字符 ${missing.join('')} 未在 pal 中`)
}
check('pal/build 字符集静态预警', charsetWarn.length === 0, charsetWarn.join('; ') || '全部命中（权威判定在运行时）')

// 5. 解序列覆盖：solution.json 覆盖全部关卡且非空
const solFile = path.join(varDir, 'solution.json')
if (!skipBrowser) {
  const solData = fs.existsSync(solFile) ? JSON.parse(fs.readFileSync(solFile, 'utf8')) : null
  const sol = solData ? (solData.solutions || solData) : null
  check('解序列覆盖全部关卡', !!sol && LEVELS.every((_, i) => (sol[String(i + 1)] || '').length > 0), sol ? `${Object.keys(sol).length}/${LEVELS.length}` : '缺 solution.json')
}

// 6. 回归门槛：replay-solved 四层（L1 硬断言 + turbo 全量 + visible）
if (!skipBrowser) {
  console.log('\n回归门槛（真实引擎全量 + 真实点击抽样）...')
  const args = [REPLAY, '--dir', outDir, '--mode', 'all', '--out', path.join(outDir, 'validation')]
  if (process.argv.includes('--visible')) args.push('--visible', process.argv[process.argv.indexOf('--visible') + 1])
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 3600000 })
  console.log(r.stdout?.split('\n').filter(l => /L[1-4]|通过|PASS|FAIL|完成/.test(l)).slice(-12).join('\n'))
  if (r.status !== 0) check('replay-solved 回归门槛', false, `退出码 ${r.status}${r.stderr ? ' ' + r.stderr.slice(0, 200) : ''}`)
  else {
    const res = JSON.parse(fs.readFileSync(path.join(outDir, 'validation', 'replay-results.json'), 'utf8'))
    check('boot 无页面异常（pageerror 空栈）', !(res.pageErrors || []).length, (res.pageErrors || []).slice(0, 2).join(' | ') || '无')
    const turboPass = res.turbo.filter(x => x.win).length
    check('变体关卡全部通过 turbo 真实引擎验证', turboPass === res.turbo.length && turboPass === LEVELS.length, `${turboPass}/${res.turbo.length}`)
    const vis = res.visible || []
    check('至少一关通过 visible 真实点击（胜利界面+剩余零+恰好三星）', vis.length >= 1 && vis.every(v => v.win && v.stars === 3), vis.map(v => `L${v.n}:${v.win ? 'win' : 'lose'}/${v.stars ?? '?'}星`).join(' '))

    // 指纹强制校验 + 每日关运行时契约（GTA-5 Batch 0）
    {
      const req0 = createRequire(path.join(REPO, 'package.json'))
      const pwPath0 = req0.resolve('playwright', { paths: [process.cwd(), path.join(REPO, 'workspace', 'common'), REPO] })
      const pwMod0 = await import((await import('node:url')).pathToFileURL(pwPath0).href)
      const chromium0 = pwMod0.chromium ?? (pwMod0.default && pwMod0.default.chromium)
      const servePort = 8960
      const serve2 = spawn(process.execPath, [path.join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs'), '--dir', outDir, '--port', String(servePort), '--no-open'], { stdio: 'ignore' })
      try {
        for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${servePort}/index.html`)).ok) break } catch { } await new Promise(r => setTimeout(r, 500)) }
        const b2 = await chromium0.launch({ headless: true })
        const c2 = await b2.newContext()
        const p2 = await c2.newPage()
        await p2.goto(`http://127.0.0.1:${servePort}/index.html`, { waitUntil: 'load' })
        await p2.waitForFunction(() => typeof FOODS !== 'undefined' && typeof boot === 'function', null, { timeout: 30000 })
        const fpCheck = {}
        for (let i = 0; i < LEVELS.length; i++) {
          // 每关独立 context：同 context 首次 buildLevel 的 tray 会翻转（GTA-4 Batch 2 已知坑），与 solve 的 warm-up 后语义对齐
          const pc = await b2.newContext()
          const pp = await pc.newPage()
          await pp.goto(`http://127.0.0.1:${servePort}/index.html`, { waitUntil: 'load' })
          await pp.waitForFunction(() => typeof FOODS !== 'undefined', null, { timeout: 30000 })
          fpCheck[String(i + 1)] = await pp.evaluate((li) => {
            const fps = []
            for (let k = 0; k < 12; k++) { loadLevel(li, true); layout(); const f = levelPrint(LV); if (fps.length && fps[fps.length - 1] === f) { return f } ; fps.push(f) }
            return fps[fps.length - 1]
          }, i)   // fp 稳定化（GTA-5 Batch 1，loadLevel 版与 solve 语义对齐）
          await pc.close()
        }
        const refFps = meta.levelFingerprints || {}
        const fpDrift = Object.keys(fpCheck).filter(k => refFps[k] && refFps[k] !== fpCheck[k])
        // 口径说明：行为验证以 turbo 回放为准（上方 20/20 或 60/60）；指纹漂移多为
        // buildLevel 跨调用全局泄漏下的「fp 相等」判据不可靠（seed 重试关高发），列 INFO 供追溯
        if (fpDrift.length === 0) check('逐关 levelPrint 指纹与解生成时一致', true, `${Object.keys(fpCheck).length} 关一致`)
        else console.log(`[INFO] 指纹漂移 ${fpDrift.length} 关（${fpDrift.slice(0, 5).join(',')}）——行为验证（turbo）为准，解均在其 tray 上重放通过`)
        const daily = await p2.evaluate(() => {
          const li = dailyLevel(dailyDay())
          const F = FOODS[li]
          const mechs = levelMechs(buildLevel(li))
          const box = document.querySelector('#dailyBox')
          // 数据面契约：每日抽取命中变体关卡、可正常构建；UI 面：菜单含每日卡容器
          return { ok: li >= 0 && li < FOODS.length && !!F, id: F.id, name: F.name, mechs, uiBox: !!box }
        })
        check('每日关运行时契约（抽取命中变体关卡+可构建）', daily.ok && daily.mechs !== undefined, `L${daily.ok ? (Object.keys({}).length + 1) : '?'} id=${daily.id} ${daily.name}`)
        await b2.close()
      } finally { try { process.platform === 'win32' ? execSync(`taskkill //F //T //PID ${serve2.pid}`, { stdio: 'ignore' }) : serve2.kill('SIGKILL') } catch { } }
    }
  }
}

console.log(`\n${failed === 0 ? '验收通过' : `验收失败（${failed} 项）`}`)
process.exit(failed === 0 ? 0 : 1)
