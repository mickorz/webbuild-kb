#!/usr/bin/env node
// 路由完整性闭环：抓 → 合并 → 重注入登录态种子 → 复查，直到「页面里出现的站内链接全部有归档」。
// 解决的问题：capture-all/手写 urls.txt 只能覆盖你想到的页面，站点其它路由在回放时一律 204 空白
// （用户视角就是「这些链接没复刻」）。这里把审计-补抓-合并-重注入做成一个反复执行的循环。
//
// 用法（在 workspace/<站点>/ 下执行，archive 需已存在且有 index.json）:
//   node <skill>/scripts/fill-routes.mjs --archive ./archive-<站点> [--ego] [--state ./auth.json] \
//     [--concurrency 4] [--max-rounds 4] [--sitemap] [--host picwish.cn]
//
//   --ego           补抓走 ego-browser（登录站在 ego-login.mjs 登录后必须加这个；登录态在 ego profile，无需 --state）
//   --sitemap       额外把 /sitemap.xml 的 <loc> 列表当作目标全集（内容站/博客站推荐，一次抓到 0 缺口）
//   --concurrency   并行浏览器数（默认 min(config.maxConcurrentEgoPages, 4)，每 URL 约 1 分钟）
//   --max-rounds    最多补几轮（默认 4；每轮都会诞生新链接，内容站可能多轮）
//
// 退出码: 0 缺口为 0 / 2 仍有缺口（超出轮次或抓取失败）/ 1 参数或环境问题
import { existsSync, readFileSync, readdirSync, writeFileSync, cpSync, rmSync, mkdirSync } from 'node:fs'
import { execFile, spawnSync } from 'node:child_process'
import { join, relative, dirname, resolve, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'
import { maxEgoPages, cleanupEnabled } from './lib/ego-config.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

const archive = resolve(val('--archive') || './archive')
const state = val('--state')
const concurrency = Math.max(1, Number(val('--concurrency') || Math.min(maxEgoPages(), 4)))
const maxRounds = Math.max(1, Number(val('--max-rounds') || 4))
const useSitemap = has('--sitemap')
const reloginCmd = val('--relogin')
const batchSize = Math.max(0, Number(val('--batch') || 0))
const headed = has('--headed')   // 站点的反爬/行为上报在 headless 下会缺数据时用   // 每轮最多抓几条（配合 --relogin 应对会话短的站）
const ego = has('--ego')         // 登录站固定用 ego-browser（项目规则：浏览器任务一律走 ego-lite）

if (!existsSync(join(archive, 'index.json'))) { console.error(`归档不存在或缺 index.json: ${archive}`); process.exit(1) }

// 向上找仓库根（thirdparties/UIForge 所在），UIForge 工具与注入脚本都从那里解析
function findRepoRoot(start) {
  let d = start
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, 'thirdparties/UIForge/tools/uiforge-archive.mjs'))) return d
    const up = dirname(d)
    if (up === d) break
    d = up
  }
  return null
}
const REPO = findRepoRoot(process.cwd()) || findRepoRoot(HERE)
if (!REPO) { console.error('找不到仓库根（thirdparties/UIForge/tools/uiforge-archive.mjs）；请在仓库内的 workspace/<站点>/ 下运行'); process.exit(1) }
const TOOL = join(REPO, 'thirdparties/UIForge/tools/uiforge-archive.mjs')
const INJECT = join(REPO, '.claude/skills/uiforge-site-clone/scripts/inject-auth-seed.mjs')

// playwright 解析：UIForge 工具靠 NODE_PATH 找 playwright（workspace/common 共享依赖；workspace-game/<site> 也要能找到）
const PLAYWRIGHT_DIR = [join(process.cwd(), '..', 'common'), join(process.cwd(), 'common'), join(process.cwd(), '..', 'workspace', 'common'), join(process.cwd(), '..', '..', 'workspace', 'common'), process.cwd()]
  .find(d => existsSync(join(d, 'node_modules', 'playwright')))
const CHILD_ENV = {
  ...process.env,
  ...(PLAYWRIGHT_DIR ? { NODE_PATH: [PLAYWRIGHT_DIR, process.env.NODE_PATH].filter(Boolean).join(delimiter) } : {}),
}

const idx0 = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const host = val('--host') || (() => { try { return new URL(idx0.origin).host } catch { return null } })()
if (!host) { console.error('无法确定站点域名，请用 --host 指定'); process.exit(1) }

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])

// —— 覆盖率审计：归档里所有 HTML 的站内 href 是否都有着落 ——
function audit() {
  const siteDir = join(archive, 'files', host)
  if (!existsSync(siteDir)) return { html: 0, missing: [], captured: new Set() }
  const htmls = walk(siteDir).filter(f => f.endsWith('.html'))
  const norm = p => p.replace(/\/$/, '') || '/'
  const captured = new Set()
  for (const f of htmls) {
    const r = relative(siteDir, f).split('\\').join('/')
    const route = '/' + (r === 'index.html' ? '' : r.replace(/\.html$/, ''))
    captured.add(route)
    captured.add(route + '.html')
    // 目录式布局 <path>/index.html → 路由 <path> 与 <path>/（站点链接多为尾斜杠形式）
    if (route.endsWith('/index')) {
      const dir = route.slice(0, -'/index'.length) || '/'
      captured.add(dir)
      captured.add(dir === '/' ? '/' : dir + '/')
    }
  }
  const missing = new Map()
  for (const f of htmls) {
    const relPath = relative(siteDir, f).split('\\').join('/')
    const src = readFileSync(f, 'utf8')
    const re = /href="([^"]+)"/g
    let m
    while ((m = re.exec(src))) {
      const h = m[1]
      if (!h || h.startsWith('#') || h.startsWith('javascript:') || h.startsWith('mailto:')) continue
      let u
      try { u = new URL(h, `https://${host}/${relPath}`) } catch { continue }
      if (u.host !== host) continue
      if (/\.(php|xml|txt|css|js|pdf|png|jpe?g|webp|svg|ico)$/i.test(u.pathname)) continue
      const p = u.pathname
      if (captured.has(p) || captured.has(norm(p)) || captured.has(norm(p) + '.html')) continue
      missing.set(p, (missing.get(p) || 0) + 1)
    }
  }
  return { html: htmls.length, missing: [...missing.keys()].sort(), captured }
}

async function sitemapRoutes(captured) {
  const url = `https://${host}/sitemap.xml`
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) })
    if (!r.ok) return []
    const xml = await r.text()
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
    const out = []
    for (const loc of locs) {
      let u
      try { u = new URL(loc) } catch { continue }
      if (u.host !== host) continue
      const p = u.pathname
      if (captured.has(p) || captured.has(p.replace(/\.html$/, ''))) continue
      out.push(p)
    }
    console.log(`sitemap: ${locs.length} 条 <loc>，其中未归档 ${out.length} 条`)
    return [...new Set(out)]
  } catch (e) {
    console.log(`sitemap 读取失败（跳过）: ${e.message}`)
    return []
  }
}

// —— 单批抓取（并行分片） —— 返回全部子分片目录数组
function runCapture(urls, round) {
  const groups = Array.from({ length: Math.min(concurrency, urls.length) }, () => [])
  urls.forEach((u, i) => groups[i % groups.length].push(u))
  const parts = []   // 每个 URL 的独立子分片目录
  return Promise.all(groups.map((g, gi) => new Promise(res => {
    // uiforge-archive 每次运行会全量重写 out-dir 的 index.json：组内共用目录会丢掉
    // 前面所有 URL 的条目（merge 只能看到组内最后一个 URL），因此每个 URL 独立子分片
    const outs = g.map((_, i) => join(process.cwd(), `archive-fill-${round}-${gi}-${i}`))
    outs.forEach(o => rmSync(o, { recursive: true, force: true }))
    parts.push(...outs)
    const runOne = (i = 0) => {
      if (i >= g.length) return res()
      const args = [TOOL, g[i], '--out-dir', outs[i], '--explore']
      if (ego) args.push('--ego')   // 登录态在 ego profile；用 Playwright 抓会全部被重定向到 /login
      else {
        if (state && existsSync(state)) args.push('--storage-state', state)
        if (headed) args.push('--headed')
      }
      execFile(process.execPath, args, { env: CHILD_ENV, maxBuffer: 1 << 26 }, (err, stdout) => {
        // 单 URL 失败不中断本组；空子分片在 merge 时因无 index.json 自动跳过
        runOne(i + 1)
      })
    }
    console.log(`  分片 ${gi + 1}/${groups.length}: ${g.length} 个 URL → archive-fill-${round}-${gi}-*`)
    runOne()
  }))).then(() => parts)
}

function mergeParts(parts) {
  const mainPath = join(archive, 'index.json')
  const main = JSON.parse(readFileSync(mainPath, 'utf8'))
  const merged = new Map(main.entries.map(e => [e.key, e]))
  // 已占用的文件 → 避免 301 跳转路由把内容写进 index.html 之类的公共文件
  const fileOwner = new Map()
  for (const e of merged.values()) if (!fileOwner.has(e.file)) fileOwner.set(e.file, e.url)
  let added = 0, skipped = 0
  for (const p of parts) {
    if (!existsSync(join(p, 'index.json'))) continue
    const idx = JSON.parse(readFileSync(join(p, 'index.json'), 'utf8'))
    for (const e of idx.entries) {
      const owner = fileOwner.get(e.file)
      if (owner && owner !== e.url) {
        // 同一个文件被不同 URL 占用：HTML 是 SPA 各路由共用 shell（或 301 跳转页），
        // 直接丢会漏页面；改名为 <原名>__<路由> 保留，serve 的 byPath 用 entry.file 取值不受影响
        if ((e.ct || '').includes('html')) {
          const slug = (new URL(e.url).pathname.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'root').slice(0, 40)
          const renamed = e.file.replace(/(\.html)?$/, `__${slug}.html`)
          const srcPath = join(p, 'files', e.file)
          if (existsSync(srcPath)) {
            const destPath = join(archive, 'files', renamed)
            mkdirSync(dirname(destPath), { recursive: true })
            cpSync(srcPath, destPath)
            e.file = renamed
          } else { skipped++; continue }
        } else { skipped++; continue } // 非 HTML 同名资源内容一致，丢一份即可
      }
      if (!merged.has(e.key)) added++
      merged.set(e.key, e)
      fileOwner.set(e.file, e.url)
    }
    // 整目录 cpSync 会覆盖主档已有文件（曾把首页 index.html 覆盖成分片最后抓的页面，
    // 如跳转后的 ads 页），改为逐文件「主档没有才复制」
    if (existsSync(join(p, 'files'))) {
      for (const f of walk(join(p, 'files'))) {
        const rel = relative(join(p, 'files'), f)
        const dest = join(archive, 'files', rel)
        if (!existsSync(dest)) { mkdirSync(dirname(dest), { recursive: true }); cpSync(f, dest) }
      }
    }
    rmSync(p, { recursive: true, force: true })
  }
  main.entries = [...merged.values()]
  main.count = main.entries.length
  writeFileSync(mainPath, JSON.stringify(main, null, 2))
  if (skipped) console.log(`  合并时丢弃 ${skipped} 条同名非 HTML 资源`)
  return added
}

function injectSeeds() {
  if (!state || !existsSync(state)) return 0
  const siteDir = join(archive, 'files', host)
  if (!existsSync(siteDir)) return 0
  const htmls = walk(siteDir).filter(f => f.endsWith('.html'))
  let n = 0
  for (const f of htmls) {
    const entry = relative(siteDir, f).split('\\').join('/')
    const r = spawnSync(process.execPath, [INJECT, '--auth', state, '--files', join(archive, 'files'), '--entry', entry], { encoding: 'utf8' })
    if (r.status === 0 && /注入完成/.test(r.stdout || '')) n++
  }
  return n
}

console.log(`fill-routes: ${host} → ${archive}（并发 ${concurrency}，最多 ${maxRounds} 轮${ego ? '，ego 引擎' : ''}${useSitemap ? '，含 sitemap 全集' : ''}）`)
let a = audit()
console.log(`初始: ${a.html} 个 HTML 页，缺失路由 ${a.missing.length}`)
let target = a.missing
if (useSitemap) {
  const extra = await sitemapRoutes(a.captured)
  target = [...new Set([...target, ...extra])]
  console.log(`合并 sitemap 后目标 ${target.length} 条`)
}

const doRelogin = tag => {
  if (!reloginCmd) return
  const r = spawnSync(reloginCmd, { shell: true, encoding: 'utf8' })
  const last = (r.stdout || '').trim().split(/\r?\n/).slice(-1)[0] || ''
  console.log(`  重新登录(${tag}): ${r.status === 0 ? 'ok' : '失败'} ${last.slice(0, 80)}`)
}

for (let round = 1; round <= maxRounds && target.length; round++) {
  doRelogin(`第 ${round} 轮前`)
  const slice = batchSize ? target.slice(0, batchSize) : target
  console.log(`\n第 ${round} 轮：补抓 ${slice.length} 条路由（待补 ${target.length}）`)
  const parts = await runCapture(slice.map(p => `https://${host}${p}`), round)
  const added = mergeParts(parts)
  const injected = injectSeeds()
  a = audit()
  console.log(`  合并 +${added} 条 → 共 ${JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8')).count} 条；重注入种子 ${injected} 页；剩余缺失 ${a.missing.length}`)
  target = a.missing
  const home = join(archive, 'files', host, 'index.html')
  if (existsSync(home)) {
    const t = (readFileSync(home, 'utf8').match(/<title>([^<]*)/) || [])[1]
    if (t) console.log(`  首页标题: ${t.slice(0, 60)}`)
  }
}

const final = audit()
if (cleanupEnabled()) {
  // 收尾关掉残留 ego space（中断的批量抓取会把 space 留在后台继续吃 CPU）
  const cl = join(HERE, 'ego-cleanup.mjs')
  if (existsSync(cl)) {
    const r = spawnSync(process.execPath, [cl], { encoding: 'utf8' })
    const last = (r.stdout || '').trim().split(/\r?\n/).slice(-1)[0]
    if (last) console.log(`  ${last}`)
  }
}
if (final.missing.length === 0) {
  console.log(`\n完成：${final.html} 个 HTML 页，缺失路由 0。别忘了重启回放服务器（index.json 启动时一次性载入内存）。`)
  process.exit(0)
}
console.log(`\n仍有 ${final.missing.length} 条缺失（可加 --max-rounds 或 --sitemap 继续，也可手工判定是否值得抓）:`)
console.log(final.missing.slice(0, 40).map(p => `  https://${host}${p}`).join('\n'))
process.exit(2)
