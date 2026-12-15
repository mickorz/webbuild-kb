#!/usr/bin/env node
// 详情层规模统计：把「还没抓的路由」按栏目分组数出来，给出页数与耗时估算，
// 并写出每组的 urls 清单 —— 用于在抓详情前用 ask_user_question 问用户抓多少。
//
// 用法（workspace/<站点>/ 下）：
//   node <skill>/scripts/plan-detail-scope.mjs --archive ./archive-<站点> [--per-page 20] [--top 8]
//     [--urls ./tiers/sitemap.txt]   用外部清单（如 sitemap）当全集，而不是「页面里引用的链接」
//     [--report ./detail-scope-report.md]  报告路径（默认 ./detail-scope-report.md）
//
//   --per-page  单页耗时秒数（ego 禁广告约 8，内容页实测 20~30；默认 20）
//   --top       打印前 N 组（默认 8）
//
// 产出：tiers/urls-detail-<组名>.txt + 终端表格 + **detail-scope-report.md 报告（每次必存，随仓库入库）**
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { maxEgoPages } from './lib/ego-config.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const archive = resolve(val('--archive') || './archive')
const perPage = Number(val('--per-page') || 20)
const top = Number(val('--top') || 8)
const cap = maxEgoPages()
const urlsFile = val('--urls')
const deep = argv.includes('--deep')
const reportPath = resolve(val('--report') || './detail-scope-report.md')

if (!existsSync(join(archive, 'index.json'))) { console.error(`归档不存在或缺 index.json: ${archive}`); process.exit(1) }

const r = spawnSync(process.execPath, [join(HERE, 'audit-route-coverage.mjs'), '--archive', archive, '--json'], { encoding: 'utf8' })
if (r.status !== 0 && !r.stdout) { console.error('审计失败：' + (r.stderr || '').slice(0, 400)); process.exit(1) }
const audit = JSON.parse(r.stdout)

const LOCALES = new Set(['zh', 'zh-tw', 'zh-cn', 'ja', 'ko', 'es', 'pt-br', 'de', 'fr', 'ar', 'ru', 'it', 'nl', 'tr', 'vi', 'th', 'id', 'pl', 'hi'])
// 按一级栏目分组（语言前缀折叠）：blog/…、studio/…、models/…
// 细节量要看二级路径时用 --deep
const groupOf = (url, deep = false) => {
  const seg = new URL(url).pathname.split('/').filter(Boolean)
  if (!seg.length) return '首页'
  const tail = LOCALES.has(seg[0]) ? seg.slice(1) : seg
  const loc = LOCALES.has(seg[0]) ? seg[0] + '/' : ''
  if (!tail.length) return loc || '首页'
  return deep
    ? `${loc}${tail.slice(0, 2).join('/')}/…`
    : `${loc}${tail[0]}/…`
}

const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const host = (() => { try { return new URL(idx.origin).host } catch { return null } })()

let missing = audit.missing
let universeLabel = '页面里引用的链接（audit-route-coverage）'
if (urlsFile) {
  if (!existsSync(urlsFile)) { console.error(`--urls 清单不存在: ${urlsFile}`); process.exit(1) }
  // 外部全集（典型是 sitemap）：扣掉已归档的，剩下的就是详情层
  const captured = new Set()
  for (const e of idx.entries || []) {
    if (!e.url) continue
    try { const x = new URL(e.url); captured.add(x.pathname + (x.search || '')) } catch {}
  }
  const list = [...new Set(readFileSync(urlsFile, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean))]
  missing = list.filter(u => {
    try { const x = new URL(u); return !captured.has(x.pathname + (x.search || '')) } catch { return false }
  })
  universeLabel = `外部清单 ${urlsFile}（去重后 ${list.length} 条，未归档 ${missing.length} 条）`
}

const groups = new Map()
for (const u of missing) {
  const g = groupOf(u, deep)
  if (!groups.has(g)) groups.set(g, [])
  groups.get(g).push(u)
}
const rows = [...groups.entries()].map(([g, urls]) => ({ g, n: urls.length, urls })).sort((a, b) => b.n - a.n)

const mins = n => (n * perPage / 60)   // perPage = 当前并发下的「每页实际耗时」
const fmt = m => m < 60 ? `${Math.ceil(m)} 分钟` : `${(m / 60).toFixed(1)} 小时`

mkdirSync('tiers', { recursive: true })
const slug = s => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'root'
for (const row of rows) {
  const f = join('tiers', `urls-detail-${slug(row.g)}.txt`)
  writeFileSync(f, row.urls.join('\n') + '\n')
  row.file = f
}

console.log(`归档 ${audit.html} 个 HTML 页，待抓 ${missing.length} 个 → ${rows.length} 个栏目（每页约 ${perPage}s（实测吞吐，含并发）；全集：${universeLabel}）\n`)
console.log('栏目'.padEnd(28) + '页数'.padStart(7) + '  预估'.padEnd(10) + '清单')
for (const row of rows.slice(0, top)) {
  console.log(row.g.padEnd(28) + String(row.n).padStart(7) + '  ' + fmt(mins(row.n)).padEnd(10) + row.file)
}
const rest = rows.slice(top).reduce((a, x) => a + x.n, 0)
if (rows.length > top) console.log(`${('…其余 ' + (rows.length - top) + ' 组').padEnd(28)}${String(rest).padStart(7)}  ${fmt(mins(rest))}`)

console.log('\n—— 现在必须停下来问用户（ask_user_question，选项示例）——')
console.log(`  ① 只抓骨架/框架层就够（推荐）—— 详情层 ${missing.length} 页全部跳过`)
rows.slice(0, 2).forEach((row, i) => console.log(`  ${'②③'[i] || '④'} 抓 ${row.g} 前 N 页 —— 共 ${row.n} 页，${fmt(mins(row.n))}（只抓前 N 页用 --max-count）`))
console.log(`  ${rows.length > 2 ? '④' : '③'} 全量 ${missing.length} 页 —— ${fmt(mins(missing.length))}`)
console.log('\n选定后用 capture-shards.mjs 抓对应清单：')
console.log(`  node <skill>/scripts/capture-shards.mjs --urls tiers/urls-detail-<组名>.txt --out-dir ${archive} --ego`)

// —— 报告（每次必存）——
const md = [
  `# 详情层规模报告 — ${host || archive}`,
  '',
  `- 生成时间：${new Date().toISOString()}`,
  `- 归档：\`${archive}\`（已归档 HTML ${audit.html} 页）`,
  `- 全集：${universeLabel}`,
  `- 待抓：**${missing.length}** 页 / ${rows.length} 个栏目`,
  `- 估算依据：并发上限 ${cap}（config.json maxConcurrentEgoPages），${perPage}s/页`,  
  '',
  '## 栏目表',
  '',
  '| 栏目 | 页数 | 预估 | 清单 |',
  '|---|---|---|---|',
  ...rows.map(r => `| \`${r.g}\` | ${r.n} | ${fmt(mins(r.n))} | \`${r.file}\` |`),
  `| **合计** | **${missing.length}** | **${fmt(mins(missing.length))}** | |`,
  '',
  '## 抓取范围选项（已用 ask_user_question 询问）',
  '',
  `1. 只到骨架/框架层，详情 ${missing.length} 页全部跳过`,
  ...[...rows.slice(0, 3).map((r, i) => `${i + 2}. 抓 \`${r.g}\` 前 N 页（共 ${r.n} 页，${fmt(mins(r.n))}）`)],
  `${rows.length > 3 ? rows.slice(0, 3).length + 2 : 5}. 全量 ${missing.length} 页（${fmt(mins(missing.length))}，需分多轮续抓）`,
  '',
  '## 用户选择',
  '',
  '（由会话回填：选中的范围 / 实际抓了多少页 / 是否停手）',
].join('\n')
writeFileSync(reportPath, md + '\n')
console.log(`\n报告已保存 → ${reportPath}`)
