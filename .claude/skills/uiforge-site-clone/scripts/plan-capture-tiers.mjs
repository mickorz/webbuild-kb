#!/usr/bin/env node
// 大站抓取分级：统计 sitemap 规模并分层，产出「骨架层」「主题层」「详情层」三份 URL 清单。
//
// 用法（在 workspace/<站点>/ 下）:
//   node <skill>/scripts/plan-capture-tiers.mjs --start https://site/
//   node <skill>/scripts/plan-capture-tiers.mjs --urls urls.txt      # 已有清单，只能靠结构启发式
//   node <skill>/scripts/plan-capture-tiers.mjs --start https://site/ --sample 3 --out ./tiers
//
// 分层依据（优先级从高到低）:
//   1. 子 sitemap 名字（main/categories/tags → 骨架或主题；games*/posts*/news* → 详情）—— 最准
//   2. URL 深度（≤ --skeleton-depth 视为骨架）
//   3. 一级路径关键词（tags|categories|collections… → 主题层）
//
// 输出: <out>/urls-skeleton.txt、urls-theme.txt、urls-detail.txt、tier-report.md
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const start = val('--start')
const urlsFile = val('--urls')
const outDir = val('--out') || '.'
const sample = Number(val('--sample') || 3)
const maxDepth = Number(val('--skeleton-depth') || 1)
const keepShallow = argv.includes('--keep-shallow')

if (!start && !urlsFile) { console.error('用法: --start <URL> 或 --urls <清单文件>'); process.exit(1) }

/* ---------- 收集 URL（带来源子 sitemap 名） ---------- */
async function fetchText(url) {
  const r = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; uiforge-tier/1.0)', accept: 'text/xml,application/xml,text/html' },
    signal: AbortSignal.timeout(30000),
  })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.text()
}
const locs = xml => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1])
const nameOfSitemap = u => { try { return new URL(u).pathname.split('/').pop().replace(/\.xml.*$/, '') } catch { return '' } }

async function collect() {
  if (urlsFile) {
    if (!existsSync(urlsFile)) throw new Error(`找不到 ${urlsFile}`)
    return readFileSync(urlsFile, 'utf8').split('\n').map(s => s.trim()).filter(Boolean).map(url => ({ url, source: null }))
  }
  const sitemapUrl = new URL('/sitemap.xml', new URL(start)).href
  let xml
  try { xml = await fetchText(sitemapUrl) } catch (e) {
    throw new Error(`读 sitemap 失败: ${e.message}（Cloudflare 站请在浏览器内取 sitemap，导出清单后用 --urls）`)
  }
  const list = locs(xml).filter(u => !/\.xml(\?|$)/i.test(u))
  const subs = locs(xml).filter(u => /\.xml(\?|$)/i.test(u))
  if (!subs.length) return list.map(url => ({ url, source: 'main' }))
  const out = []
  for (const s of subs) {
    const src = nameOfSitemap(s)
    try {
      const t = await fetchText(s)
      for (const u of locs(t)) if (!/\.xml(\?|$)/i.test(u)) out.push({ url: u, source: src })
    } catch (e) { console.error(`  跳过子 sitemap ${s}: ${e.message}`) }
  }
  return out
}

const items = await collect()
if (!items.length) { console.error('没拿到任何 URL'); process.exit(1) }
const urls = items.map(i => i.url)
const sourceOf = new Map(items.map(i => [i.url, i.source]))

/* ---------- 分层 ---------- */
const segs = u => { try { return new URL(u).pathname.split('/').filter(Boolean) } catch { return [] } }
const depthOf = u => segs(u).length
const prefixOf = u => segs(u)[0] || '(root)'
const isThemeName = s => /^(tags?|categories?|category|topics?|genre|genres|collections?|lists?|browse|catalog)\b/i.test(s || '')
const isDetailName = s => /^(games?|posts?|news|articles?|items?|products?|episodes?|chapters?)\b/i.test(s || '')
const sourceDetail = src => isDetailName(src) || /\d+$/.test(src || '')   // games_1、posts_2…
const sourceTheme = src => isThemeName(src)

const skeleton = [], theme = [], detail = []
const haveSource = items.some(i => i.source)

// 结构启发式：根路径单页（/slug/）大量出现 = 详情页布局
const byPrefix = new Map()
for (const u of urls) { const p = prefixOf(u); if (!byPrefix.has(p)) byPrefix.set(p, []); byPrefix.get(p).push(u) }
const singletonShallowList = [...byPrefix.values()].filter(l => l.length === 1 && depthOf(l[0]) <= maxDepth).map(l => l[0])
const maxSkeleton = Number(val('--max-skeleton') || 200)
// 浅层单页默认当作导航分类（留在骨架）；只有超过 maxSkeleton 才截断（无子 sitemap 来源时适用）
const overflowShallow = (haveSource || keepShallow) ? new Set() : new Set(singletonShallowList.slice(maxSkeleton))

for (const [prefix, list] of byPrefix) {
  const shallow = list.filter(u => depthOf(u) <= maxDepth)
  const deep = list.filter(u => depthOf(u) > maxDepth)

  for (const u of shallow) {
    const src = sourceOf.get(u)
    if (src && sourceDetail(src)) { detail.push(u); continue }                  // 子 sitemap 明确是详情集合
    if (overflowShallow.has(u)) { detail.push(u); continue }                    // 浅层单页超过骨架上限，按详情处理
    skeleton.push(u)                                                           // 其余浅层页进骨架
  }
  for (const u of deep) {
    const src = sourceOf.get(u)
    if (src && sourceDetail(src)) { detail.push(u); continue }
    if (src && sourceTheme(src)) { theme.push(u); continue }
    if (isThemeName(prefix)) { theme.push(u); continue }
    detail.push(u)
  }
  // 骨架里每个栏目保留 sample 个代表页（便于验收时看到真实内容）
  const samples = deep.filter(u => {
    const src = sourceOf.get(u)
    return !(src && sourceDetail(src)) && !isThemeName(prefix)
  }).slice(0, sample)
  for (const u of samples) if (!skeleton.includes(u)) skeleton.push(u)
}

const uniq = a => [...new Set(a)]
const write = (name, list) => writeFileSync(join(outDir, name), uniq(list).join('\n') + (list.length ? '\n' : ''))
mkdirSync(outDir, { recursive: true })
write('urls-skeleton.txt', skeleton)
write('urls-theme.txt', theme)
write('urls-detail.txt', detail)

const srcRows = [...new Set(items.map(i => i.source).filter(Boolean))]
const srcCount = new Map()
for (const i of items) { const k = i.source || '(unknown)'; srcCount.set(k, (srcCount.get(k) || 0) + 1) }
const rows = [...byPrefix.entries()].sort((a, b) => b[1].length - a[1].length)

const report = [
  `# 抓取分级报告`, ``, `- 来源: ${urlsFile || start}`, `- URL 总数: **${urls.length}**`,
  `- 一级路径分组: ${byPrefix.size}`, `- 子 sitemap: ${srcRows.length ? srcRows.join('、') : '无（仅结构启发式）'}`, ``,
  `## 三层清单`, ``,
  `| 层 | 文件 | 页数 | 说明 |`, `|---|---|---|---|`,
  `| 骨架 | urls-skeleton.txt | ${uniq(skeleton).length} | 浅层导航页 + 每栏目 ${sample} 个代表页 |`,
  `| 主题 | urls-theme.txt | ${uniq(theme).length} | tags/categories 等列表层 |`,
  `| 详情 | urls-detail.txt | ${uniq(detail).length} | 内容详情页 |`, ``,
  `## 按来源子 sitemap`, ``,
  `| 子 sitemap | 页数 |`, `|---|---|`,
  ...[...srcCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `| ${k} | ${v} |`), ``,
  `## 按一级路径（前 20）`, ``, `| 前缀 | 页数 |`, `|---|---|`,
  ...rows.slice(0, 20).map(([p, l]) => `| ${p} | ${l.length} |`), ``,
  `## 建议流程`, ``,
  `1. 先抓 \`urls-skeleton.txt\`（通常几十到一两百页）→ 起回放**交给用户验收**；`,
  `2. 验收通过后抓 \`urls-theme.txt\`（站点主体导航层）；`,
  `3. \`urls-detail.txt\` 仅在用户明确要求时抓，先问要哪些前缀/多少页。`, ``,
  `> 粗估耗时：浏览器抓取每页 20~50 秒（Cloudflare 站更慢）。用 页数 × 每页耗时 ÷ 并发 估算；>500 页先跟用户确认范围。`,
  overflowShallow.size ? `\n> 浅层单页超过骨架上限（${maxSkeleton}），多出的 ${overflowShallow.size} 个已归入详情层；要全部纳入骨架请加 --keep-shallow。` : '',
].join('\n')
writeFileSync(join(outDir, 'tier-report.md'), report)

console.log(`URL 总数 ${urls.length}，分 ${byPrefix.size} 组，子 sitemap ${srcRows.length} 个`)
console.log(`  骨架 ${uniq(skeleton).length} 页 → ${join(outDir, 'urls-skeleton.txt')}`)
console.log(`  主题 ${uniq(theme).length} 页 → ${join(outDir, 'urls-theme.txt')}`)
console.log(`  详情 ${uniq(detail).length} 页 → ${join(outDir, 'urls-detail.txt')}`)
console.log(`  报告 → ${join(outDir, 'tier-report.md')}`)
if (urls.length > 500) console.log(`\n注意：${urls.length} 页属于大站，建议先只抓骨架并等用户验收（见 tier-report.md）`)
