#!/usr/bin/env node
// 站点抓取状态库：每个抓过的网站「做完了什么 / 还差什么」
//
// 数据不新造 —— 全部从已有产物读：workspace/<站点>/archive-*/index.json（规模）、
// replay-report.md（体检）、detail-scope-report.md（详情层范围与用户选择）、
// preview/sites.json（是否登记）、登录态文件（种子/会话）。sync 幂等地重建这些列。
//
// 用法:
//   node preview/state.mjs sync              # 扫 workspace/* 刷新状态库（可反复跑）
//   node preview/state.mjs show [--site x]   # 总览表（没站名就全量）
//   node preview/state.mjs todo              # 只列「还没做完」的站点与缺口
//   node preview/state.mjs stages --site x   # 某站每个阶段的明细
//
// 库文件：preview/sites.db（随仓库入库，状态台账不是运行产物）
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')
const WORKSPACE = join(REPO, 'workspace')
const DB_PATH = join(HERE, 'sites.db')
const SITES_JSON = join(HERE, 'sites.json')

const argv = process.argv.slice(2)
const cmd = argv[0] || 'show'
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }

// —— 建表 ——
mkdirSync(HERE, { recursive: true })
const db = new DatabaseSync(DB_PATH)
db.exec(`
CREATE TABLE IF NOT EXISTS sites (
  name TEXT PRIMARY KEY,
  origin TEXT,
  entry TEXT,
  category TEXT,
  entries INTEGER,            -- 归档条目数（响应数）
  html_pages INTEGER,         -- 归档里的 HTML 页数
  scope_total INTEGER,        -- 站点全集页数（sitemap / 站内链接）
  scope_remaining INTEGER,    -- 还没抓的页数
  verify_routes INTEGER,
  verify_fail INTEGER,
  verify_warn INTEGER,
  registered INTEGER,         -- 是否登记进 preview/sites.json
  archive TEXT,               -- 归档目录（相对仓库）
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS stages (
  site TEXT,
  stage TEXT,                 -- skeleton / details / login / verify / register / closure
  state TEXT,                 -- done / partial / skipped / todo / unknown
  detail TEXT,
  updated_at TEXT,
  PRIMARY KEY (site, stage)
);
`)

// —— 读已有产物 ——
const findArchive = site => {
  const base = join(WORKSPACE, site)
  if (!existsSync(base)) return null
  const rows = []
  for (const d of readdirSync(base, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('archive')) continue
    const idx = join(base, d.name, 'index.json')
    if (existsSync(idx)) rows.push({ dir: join(base, d.name), mtime: statSync(idx).mtimeMs })
  }
  if (!rows.length) return null
  rows.sort((a, b) => b.mtime - a.mtime)
  return rows[0].dir
}

const readJson = p => { try { return JSON.parse(readFileSync(p, 'utf8')) } catch { return null } }
const readText = p => { try { return readFileSync(p, 'utf8') } catch { return null } }

// replay-report.md → 路由数 / FAIL / WARN
function parseVerify(site) {
  const t = readText(join(WORKSPACE, site, 'replay-report.md'))
  if (!t) return null
  const m = t.match(/路由数：(\d+)（FAIL (\d+) \/ WARN (\d+)/)
  if (!m) return null
  return { routes: +m[1], fail: +m[2], warn: +m[3] }
}

// detail-scope-report.md → 全集 / 待抓 / 用户选择
function parseScope(site) {
  const t = readText(join(WORKSPACE, site, 'detail-scope-report.md'))
  if (!t) return null
  const total = t.match(/去重后\s*(\d+)\s*条，未归档\s*(\d+)\s*条/)
  const wait = t.match(/待抓：\*\*(\d+)\*\*/)
  const pick = t.match(/## 用户选择\s*\n+(- [^\n]+)/)
  return {
    total: total ? +total[1] : null,
    remaining: wait ? +wait[1] : (total ? +total[2] : null),
    choice: pick ? pick[1].replace(/^-\s*/, '').slice(0, 200) : null,
  }
}

// 登录态载体：cookie 种子 / storageState / RSC 之类的补抓脚本
// 顺序有讲究：sorceress 既有 auth.json 又真的靠 prorcookies 注入的 cookie 种子，后者才是生效的那个
const loginMarker = site => {
  const base = join(WORKSPACE, site)
  if (existsSync(join(base, 'prorcookies.json'))) return 'prorcookies.json（JS 可见 cookie 种子）'
  for (const f of ['inject-cookies.mjs', 'inject-ls.json']) {
    if (existsSync(join(base, f))) return f
  }
  if (existsSync(join(base, 'auth.json'))) return 'auth.json（storageState）'
  return null
}

// —— sync ——
function sync() {
  const sites = (readJson(SITES_JSON) || []).map(s => s.name)
  const dirs = existsSync(WORKSPACE)
    ? readdirSync(WORKSPACE, { withFileTypes: true })
        .filter(d => d.isDirectory() && d.name !== 'common' && d.name !== 'game-clone' && !d.name.startsWith('game-'))
        .map(d => d.name)
    : []
  const all = [...new Set([...sites, ...dirs])].sort()

  const reg = new Map((readJson(SITES_JSON) || []).map(s => [s.name, s]))
  const now = new Date().toISOString()
  let n = 0

  const upSite = db.prepare(`INSERT INTO sites
    (name, origin, entry, category, entries, html_pages, scope_total, scope_remaining,
     verify_routes, verify_fail, verify_warn, registered, archive, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(name) DO UPDATE SET origin=excluded.origin, entry=excluded.entry,
      category=excluded.category, entries=excluded.entries, html_pages=excluded.html_pages,
      scope_total=excluded.scope_total, scope_remaining=excluded.scope_remaining,
      verify_routes=excluded.verify_routes, verify_fail=excluded.verify_fail,
      verify_warn=excluded.verify_warn, registered=excluded.registered,
      archive=excluded.archive, updated_at=excluded.updated_at`)
  const upStage = db.prepare(`INSERT INTO stages (site, stage, state, detail, updated_at)
    VALUES (?,?,?,?,?)
    ON CONFLICT(site, stage) DO UPDATE SET state=excluded.state, detail=excluded.detail, updated_at=excluded.updated_at`)

  for (const name of all) {
    const arch = findArchive(name)
    if (!arch) continue          // 没有归档目录 = 没抓过，不进库
    const idx = readJson(join(arch, 'index.json'))
    if (!idx) continue
    const entries = (idx.entries || []).length
    const html = (idx.entries || []).filter(e => (e.ct || '').includes('html')).length
    const verify = parseVerify(name)
    const scope = parseScope(name)
    const info = reg.get(name) || null

    upSite.run(
      name,
      idx.origin || info?.origin || null,
      info?.entry || null,
      info?.category || null,
      entries,
      html,
      scope?.total ?? null,
      scope?.remaining ?? null,
      verify?.routes ?? null,
      verify?.fail ?? null,
      verify?.warn ?? null,
      info ? 1 : 0,
      arch.replace(REPO, '').replace(/^[\\/]/, '').replace(/\\/g, '/'),
      now
    )

    // 阶段判定
    upStage.run(name, 'skeleton', html > 0 ? 'done' : 'todo', html + ' 个 HTML 页', now)

    let details = ['unknown', '未统计详情层规模']
    if (scope) {
      if (scope.choice && /全部跳过|跳$|停手|只到骨架/.test(scope.choice)) details = ['skipped', '用户选择跳过：' + scope.choice.slice(0, 80)]
      else if (scope.remaining === 0) details = ['done', '详情层已抓完']
      else if (scope.choice) details = ['partial', '范围：' + scope.choice.slice(0, 80) + '；仍剩 ' + scope.remaining + ' 页']
      else details = ['todo', '待抓 ' + scope.remaining + ' 页（还未问用户范围）']
    }
    upStage.run(name, 'details', details[0], details[1], now)

    const lm = loginMarker(name)
    upStage.run(name, 'login', lm ? 'done' : 'unknown', lm || '无登录态文件（公开站或未处理）', now)
    upStage.run(name, 'verify', !verify ? 'todo' : verify.fail === 0 ? 'done' : 'partial',
      verify ? `${verify.routes} 路由 / FAIL ${verify.fail} / WARN ${verify.warn}` : '未跑 verify-replay', now)
    upStage.run(name, 'register', info ? 'done' : 'todo', info ? '已登记 preview 分类 ' + (info.category || '未分类') : '未登记 preview/sites.json', now)
    // closure：用户已经决定「详情层到此为止」时，剩下的页不是缺口而是决定 —— 不能报 unknown 拉黑
    const decided = scope?.choice && /全部跳过|停手|只到骨架/.test(scope.choice)
    let closure
    if (scope?.remaining === 0) closure = ['done', '路由闭环，无缺口']
    else if (decided) closure = ['skipped', '用户已定范围，剩 ' + scope.remaining + ' 页不再抓']
    else if (scope) closure = ['todo', '剩 ' + scope.remaining + ' 页未归档']
    else closure = ['unknown', '未跑 audit-route-coverage / plan-detail-scope']
    upStage.run(name, 'closure', closure[0], closure[1], now)
    n++
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_stage_site ON stages(site)')
  console.log(`sync 完成：${n} 个站点写入 ${DB_PATH.replace(REPO, '.')}`)
}

// —— 查询 ——
const pad = (s, n) => String(s ?? '-').padEnd(n)
const padL = (s, n) => String(s ?? '-').padStart(n)

function show(siteFilter) {
  const rows = siteFilter
    ? db.prepare('SELECT * FROM sites WHERE name = ?').all(siteFilter)
    : db.prepare('SELECT * FROM sites ORDER BY name').all()
  if (!rows.length) { console.log('库里没有站点，先跑 sync'); return }
  console.log(pad('站点', 20) + padL('条目', 7) + padL('HTML', 7) + padL('缺失', 8) + padL('FAIL', 6) + padL('WARN', 6) + '  ' + pad('登记', 5) + '缺什么')
  for (const r of rows) {
    const todoStages = db.prepare("SELECT stage FROM stages WHERE site=? AND state IN ('todo','partial')").all(r.name).map(x => x.stage)
    console.log(
      pad(r.name, 20) + padL(r.entries, 7) + padL(r.html_pages, 7) + padL(r.scope_remaining ?? '-', 8) +
      padL(r.verify_fail ?? '-', 6) + padL(r.verify_warn ?? '-', 6) + '  ' + pad(r.registered ? 'yes' : 'no', 5) +
      (todoStages.length ? todoStages.join(',') : '（无）')
    )
  }
}

function todo() {
  const rows = db.prepare(`
    SELECT s.name, s.scope_remaining, s.verify_fail, s.registered, s.html_pages
    FROM sites s ORDER BY s.name`).all()
  let n = 0
  for (const r of rows) {
    const st = db.prepare("SELECT stage, state, detail FROM stages WHERE site=? AND state IN ('todo','partial') ORDER BY stage").all(r.name)
    if (!st.length) continue
    n++
    console.log('\n' + r.name + '（已抓 ' + r.html_pages + ' 页）')
    for (const x of st) console.log('  [' + x.state + '] ' + x.stage.padEnd(9) + ' ' + x.detail)
  }
  console.log(n ? `\n${n} 个站点还有未完成项` : '全部站点没有未完成项')
}

function stages(site) {
  if (!site) { console.error('用法: node preview/state.mjs stages --site <名>'); process.exit(1) }
  const rows = db.prepare('SELECT * FROM stages WHERE site=? ORDER BY stage').all(site)
  if (!rows.length) { console.log(site + ' 不在库里，先跑 sync'); return }
  console.log('阶段明细 — ' + site)
  for (const r of rows) console.log('  ' + r.stage.padEnd(9) + r.state.padEnd(9) + r.detail)
}

// —— 自检：不依赖已 sync 的数据，纯逻辑断言 ——
function demo() {
  const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1) } }
  // parseVerify 判据
  const v = '路由数：144（FAIL 21 / WARN 117 / ok 6）'
  const m = v.match(/路由数：(\d+)（FAIL (\d+) \/ WARN (\d+)/)
  assert(m && +m[1] === 144 && +m[2] === 21 && +m[3] === 117, 'verify 解析')
  // parseScope 判据
  const sc = '- 全集：外部清单 ./tiers/sitemap.txt（去重后 128162 条，未归档 128133 条）\n- 待抓：**128133** 页 / 2 个栏目'
  const t1 = sc.match(/去重后\s*(\d+)\s*条，未归档\s*(\d+)\s*条/)
  const t2 = sc.match(/待抓：\*\*(\d+)\*\*/)
  assert(+t1[1] === 128162 && +t1[2] === 128133 && +t2[1] === 128133, 'scope 解析')
  // 「全部跳过」判据
  assert(/全部跳过|停手|只到骨架/.test('用户选择「只到骨架，详情 128133 页全部跳过」'), 'skipped 判定')
  console.log('demo 全部通过')
}

if (cmd === 'demo') demo()
else if (cmd === 'sync') sync()
else if (cmd === 'show') show(val('--site'))
else if (cmd === 'todo') todo()
else if (cmd === 'stages') stages(val('--site'))
else { console.error('用法: node preview/state.mjs <sync|show|todo|stages|demo> [--site x]'); process.exit(1) }
