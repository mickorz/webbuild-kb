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
//   node preview/register.mjs --site <名> [--title <标题>] [--entry </path>] [--start]
//   node preview/register.mjs --scan [--start]      # 扫 workspace/* 把所有站点补齐/刷新
//   node preview/register.mjs --site <名> --no-start # 只登记不起服务（默认行为）
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, openSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')
const WORKSPACE = join(REPO, 'workspace')
const SITES = join(HERE, 'sites.json')

const argv = process.argv.slice(2)
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

// —— 找归档：workspace/<site>/ 下含 index.json 的目录（优先同时有 serve.mjs，多个取最新的） ——
function findArchive(site) {
  const base = join(WORKSPACE, site)
  if (!existsSync(base)) return null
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
  const logFd = openSync(join(WORKSPACE, site, 'portless-serve.log'), 'a')
  // Windows 下 portless 是 .cmd，需要 shell；用单字符串命令避免 shell+args 的注入/弃用警告
  const cmd = 'portless ' + site + ' node serve.mjs'
  // windowsHide: 不弹新命令行窗口（每个站点一个，站点一多窗口爆炸）；日志仍写 portless-serve.log
  const child = spawn(cmd, { cwd: archiveDir, detached: true, shell: true, stdio: ['ignore', logFd, logFd], windowsHide: true })
  child.unref()
  return child.pid
}

const sites = (() => { try { return JSON.parse(readFileSync(SITES, 'utf8')) } catch { return [] } })()
const before = new Map(sites.map(s => [s.name, JSON.stringify(s)]))
const start = has('--start')
const targets = has('--scan') ? readdirSync(WORKSPACE, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : vals('--site')
if (!targets.length) {
  console.error('用法: node preview/register.mjs --site <名> [--start]  |  --scan [--start]')
  process.exit(1)
}

let changed = 0, started = 0, skipped = 0
for (const site of targets) {
  const arch = findArchive(site)
  if (!arch) { console.log('跳过 ' + site + ': workspace/' + site + ' 下没有含 index.json 的归档'); skipped++; continue }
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
  const entry = val('--entry') || s.entry
  const catArg = val('--category')
  const title = val('--title') || (existing && existing.title) || site
  const patch = {
    name: site,
    title,
    entry,
    tech: (existing && existing.tech) || ['（未登记）'],
    clone: s.entries + ' 条目 · ' + s.endpoints + ' API 端点',
    origin: s.origin || (existing && existing.origin) || '',
    replay: (existing && existing.replay) || (existsSync(join(arch.dir, 'serve.mjs')) ? 'serve.mjs 就绪' : '缺 serve.mjs'),
    note: (existing && existing.note) || '',
    category: catArg || (existing && existing.category) || '未分类',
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
