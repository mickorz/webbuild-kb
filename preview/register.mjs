#!/usr/bin/env node
// 站点登记 + portless 路由：采集完成后一条命令把站点接入预览页与稳定域名
//
// portless 的「路由」不是配置而是一个进程（portless <名> node serve.mjs 本身就是路由），
// 所以本脚本做三件事：
//   1 定位该站的归档目录（含 index.json + serve.mjs），校验可启动
//   2 更新 preview/sites.json（条目数 / API 端点数 / 入口路径，幂等，保留人工字段）
//   3 可选 --start 立即用 portless 起回放（等同把路由注册上）
//
// 用法:
//   node preview/register.mjs --site <名> [--title <标题>] [--entry </path>] [--category <分类>] [--start]
//   分类用于预览页分组（工作台 / 游戏工作台 / 美术工作台 / 美术资源站 / skillhub / AI 网关 / 工具站 / 游戏站 / 游戏资讯 / 小游戏 / 演示站），未指定时保留原值
//   node preview/register.mjs --scan [--start]      # 扫 workspace/* 把所有站点补齐/刷新
//   node preview/register.mjs --games [--start]    # 扫 workspace/game-clone/<平台>/<游戏>/ 登记离线小游戏
//                                                  #   （目录约定见 game-clone skill；用 serve-game.mjs 提供服务）
//   node preview/register.mjs --site <名> --no-start # 只登记不起服务（默认行为）
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, openSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

// 定位全局 portless 的 cli.js，直接 node 执行，避免经 cmd.exe 多一层进程
function portlessCliJs() {
  try {
    const root = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', windowsHide: true, shell: true })
    const p = join((root.stdout || '').trim(), 'portless', 'dist', 'cli.js')
    if (existsSync(p)) return p
  } catch {}
  return null
}

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')
const WORKSPACE = join(REPO, 'workspace')
// 游戏站（门户）统一放 workspace-game/<站点>/；其它站放 workspace/<站点>/
const WORKSPACE_GAME = join(REPO, 'workspace-game')
const SITE_ROOTS = [WORKSPACE_GAME, WORKSPACE]
const siteRootOf = site => SITE_ROOTS.find(r => existsSync(join(r, site))) || null
const SITES = join(HERE, 'sites.json')

const argv = process.argv.slice(2)
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

// —— 找归档：<workspace[-game]>/<site>/ 下含 index.json 的目录（优先同时有 serve.mjs，多个取最新的） ——
function findArchive(site) {
  const root = siteRootOf(site)
  const base = root ? join(root, site) : null
  if (!base || !existsSync(base)) return null
  const rows = []
  const consider = dir => {
    const idx = join(dir, 'index.json')
    if (!existsSync(idx)) return
    const withServe = existsSync(join(dir, 'serve.mjs'))
    rows.push({ dir, withServe, mtime: statSync(idx).mtimeMs })
  }
  for (const d of readdirSync(base, { withFileTypes: true })) if (d.isDirectory()) consider(join(base, d.name))
  if (!rows.length) return null
  rows.sort((a, b) => (b.withServe - a.withServe) || (b.mtime - a.mtime))
  return rows[0]
}

// —— 归档统计：条目数 / 去重 API 端点数 / 入口路径 ——
function stats(archive) {
  const idx = JSON.parse(readFileSync(join(archive.dir, 'index.json'), 'utf8'))
  const origin = idx.origin || ''
  const entries = idx.entries || []
  const endpoints = new Set()
  let entry = '/'
  try {
    const p = new URL(idx.start).pathname
    if (p) entry = p
  } catch {}
  for (const e of entries) {
    let pathname = null
    try { pathname = new URL(e.url).pathname } catch { continue }
    if (pathname.includes('/api/') || /\.json$/.test(pathname)) endpoints.add(e.method + ' ' + pathname)
  }
  const html = entries.filter(e => (e.ct || '').includes('html'))
  if (entry === '/' && html.length && existsSync(join(archive.dir, 'files', html[0].file))) {
    try { entry = new URL(html[0].url).pathname || '/' } catch {}
  }
  return { entries: entries.length, endpoints: endpoints.size, entry, origin }
}

function startWithPortless(site, archiveDir) {
  const logFd = openSync(join(siteRootOf(site), site, 'portless-serve.log'), 'a')
  // Windows 下 portless 是 .cmd，需要 shell；用单字符串命令避免 shell+args 的注入/弃用警告
  const cmd = 'portless ' + site + ' node serve.mjs'
  // windowsHide: 不弹新命令行窗口（每个站点一个，站点一多窗口爆炸）；日志仍写 portless-serve.log
  const child = spawn(cmd, { cwd: archiveDir, detached: true, shell: true, stdio: ['ignore', logFd, logFd], windowsHide: true })
  child.unref()
  return child.pid
}

// —— 离线小游戏：workspace/game-clone/<平台>/<游戏>/（game-clone skill 的产物约定） ——
const GAMES_ROOT = join(WORKSPACE, 'game-clone')
const SERVE_GAME = join(REPO, '.claude', 'skills', 'game-clone', 'scripts', 'common', 'serve-game.mjs')

function scanGames() {
  if (!existsSync(GAMES_ROOT)) return []
  const out = []
  for (const plat of readdirSync(GAMES_ROOT, { withFileTypes: true })) {
    if (!plat.isDirectory()) continue
    const platDir = join(GAMES_ROOT, plat.name)
    for (const game of readdirSync(platDir, { withFileTypes: true })) {
      if (!game.isDirectory()) continue
      const dir = join(platDir, game.name)
      // 判定为游戏目录：必须有 index.html（游戏本体）；只有 _local.html 说明采集不完整
      if (!existsSync(join(dir, 'index.html'))) continue
      out.push({ platform: plat.name, slug: game.name, dir })
    }
  }
  return out
}

// 把仓库内的绝对路径转成「相对站点 serveDir」的 skill 脚本路径（统一用正斜杠）
function relSkillPath(fromDir) {
  return relative(fromDir, SERVE_GAME).split(String.fromCharCode(92)).join('/')
}

function registerGames() {
  const found = scanGames()
  if (!found.length) { console.log('未发现离线小游戏（期望 workspace/game-clone/<平台>/<游戏>/）'); return 0 }
  let changed = 0
  for (const g of found) {
    const name = 'game-' + g.slug
    // 读取抓取元信息（含引擎分类），有就写进 tech 与标题
    let cap = null
    try { cap = JSON.parse(readFileSync(join(g.dir, '_capture.json'), 'utf8')) } catch {}
    const engineName = cap && cap.engine ? cap.engine.name : null
    // 递归统计（Unity 的字节在 Build/ 子目录里，只算顶层会误报成 0.1 MB）
    let files = [], size = 0
    const walk = d => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name)
        if (e.isDirectory()) walk(p)
        else { files.push(e.name); try { size += statSync(p).size } catch {} }
      }
    }
    walk(g.dir)
    const entry = {
      name,
      title: g.slug + '（' + g.platform + (engineName ? ' · ' + engineName : '') + ' · 离线小游戏）',
      entry: '/',
      tech: ['H5 游戏', g.platform, ...(engineName ? [engineName] : [])],
      category: '小游戏',
      clone: files.length + ' 文件 · ' + (size / 1024 / 1024).toFixed(1) + ' MB',
      replay: 'serve-game.mjs（portless）',
      note: '来源目录 workspace/game-clone/' + g.platform + '/' + g.slug + (cap && cap.strategy ? ' · 采集策略 ' + cap.strategy : ''),
      ready: true,
      marker: '本地离线版',
      serveDir: 'workspace/game-clone/' + g.platform + '/' + g.slug,
      serveCmd: 'node ' + relSkillPath(g.dir) + ' --dir . --no-open'
    }
    const existing = sites.find(x => x.name === name)
    if (existing) { if (existing.serveCmd !== entry.serveCmd || existing.clone !== entry.clone) changed++; Object.assign(existing, entry) }
    else { sites.push(entry); changed++ }
    console.log('登记游戏:', name, '|', entry.clone, '|', entry.serveCmd)
  }
  return changed
}

const sites = (() => { try { return JSON.parse(readFileSync(SITES, 'utf8')) } catch { return [] } })()
const before = new Map(sites.map(s => [s.name, JSON.stringify(s)]))
const start = has('--start')
const gamesMode = has('--games')
const allSites = () => {
  const names = new Set()
  for (const root of SITE_ROOTS) {
    if (!existsSync(root)) continue
    for (const d of readdirSync(root, { withFileTypes: true })) if (d.isDirectory()) names.add(d.name)
  }
  return [...names]
}
const targets = gamesMode ? [] : (has('--scan') ? allSites() : vals('--site'))
if (!targets.length && !gamesMode) {
  console.error('用法: node preview/register.mjs --site <名> [--start]  |  --scan [--start]  |  --games [--start]')
  process.exit(1)
}

let changed = 0, started = 0, skipped = 0
if (gamesMode) {
  changed += registerGames()
  if (start) console.log('提示：--start 对游戏同样生效，逐个 portless 起来较慢；也可在预览页点卡片按需启动')
}
for (const site of targets) {
  const arch = findArchive(site)
  if (!arch) { console.log('跳过 ' + site + ': workspace/ 或 workspace-game/ 下没有含 index.json 的归档'); skipped++; continue }
  const s = stats(arch)
  const existing = sites.find(x => x.name === site) || null
  // 人工配置过的条目（自带 serveDir/serveCmd，如用复刻站代替归档）不自动覆盖统计与入口：
  // 本机可能存在半成品归档，自动刷新会把人工结论改坏。
  if (existing && existing.serveDir) {
    if (!existing.origin && s.origin) existing.origin = s.origin
    skipped++
    console.log(site + ': 保留人工配置（serveDir=' + existing.serveDir + '），不用归档统计覆盖')
    continue
  }
  // entry 优先级：显式 --entry > 已有登记的 entry > 自动推断。
  // 自动推断取 html[0] 的 pathname，归档合并/补抓后条目顺序一变 entry 就会漂移（如从 / 变成 /games/xxx/），
  // 因此已登记过的站点一律沿用原 entry（需变更时显式传 --entry）。
  const entry = val('--entry') || (existing && existing.entry) || s.entry
  const catArg = val('--category')
  const title = val('--title') || (existing && existing.title) || site
  // 归档若已做过引擎识别（detect-cli --archive / 采集时写入），把引擎并入标签
  let engineName = null
  try {
    const cap = JSON.parse(readFileSync(join(arch.dir, '_capture.json'), 'utf8'))
    engineName = cap && cap.engine ? cap.engine.name : null
  } catch {}

  // 归档在 workspace-game/ 下的站点 = 游戏站，自动归到「游戏站」分类（除非显式 --category / 已有非未分类值）
  const inGameRoot = arch.dir.startsWith(join(WORKSPACE_GAME, site) + (process.platform === 'win32' ? '\\' : '/')) || arch.dir.startsWith(join(WORKSPACE_GAME, site) + '/')
  const defaultCategory = inGameRoot ? '游戏站' : '未分类'
  const patch = {
    name: site,
    title,
    entry,
    tech: engineName ? ['H5 游戏', engineName] : ((existing && existing.tech) || ['（未登记）']),
    clone: s.entries + ' 条目 · ' + s.endpoints + ' API 端点',
    origin: s.origin || (existing && existing.origin) || '',
    replay: (existing && existing.replay) || (existsSync(join(arch.dir, 'serve.mjs')) ? 'serve.mjs 就绪' : '缺 serve.mjs'),
    note: (existing && existing.note) || '',
    category: catArg || (existing && existing.category && existing.category !== '未分类' ? existing.category : defaultCategory),
    ready: true
  }
  if (existing) Object.assign(existing, patch)
  else sites.push(patch)
  const now = JSON.stringify(sites.find(x => x.name === site))
  if (before.get(site) !== now) changed++

  if (start && existsSync(join(arch.dir, 'serve.mjs'))) {
    const pid = startWithPortless(site, arch.dir)
    started++
    console.log(site + ': 已启动 portless 路由 (pid ' + pid + ') → https://' + site + '.localhost' + entry)
  } else {
    console.log(site + ': 已登记（' + patch.clone + '，入口 ' + entry + '，归档 ' + arch.dir.replace(REPO + '\\', '').replace(REPO + '/', '') + '）')
  }
}

// 保持名称稳定顺序：已有站保持原顺序，新站追加
writeFileSync(SITES, JSON.stringify(sites, null, 2) + '\n')
console.log('\npreview/sites.json 已更新：变更 ' + changed + ' 项，启动 ' + started + ' 项，跳过 ' + skipped + ' 项')
if (!start) console.log('提示：加 --start 可立即用 portless 起回放；也可以在预览页点灰点卡片按需启动')
