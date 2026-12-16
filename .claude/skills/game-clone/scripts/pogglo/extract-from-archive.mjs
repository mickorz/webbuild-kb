#!/usr/bin/env node
// pogglo 来源：从站点归档（workspace/pogglo/archive-pogglo）里把 play/<slug>/ 目录抽成独立离线游戏。
// pogglo 把游戏本体自托管在 https://pogglo.net/play/<slug>/ 下（Godot / Unity / Cocos / Three 等混合），
// UIForge 归档时会把这些文件原样落到 files/pogglo.net/play/<slug>/，抽出即可离线跑。
//
// 用法：
//   node scripts/pogglo/extract-from-archive.mjs \
//     --archive ../../workspace/pogglo/archive-pogglo \
//     --slug whats-in-the-ice \
//     --out ../../workspace/game-clone/pogglo/whats-in-the-ice
// 可一次多个 --slug。
import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve, basename, dirname } from 'node:path'
import { detectEngine } from '../common/detect.mjs'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])

const archive = resolve(val('--archive') || '../../workspace/pogglo/archive-pogglo')
const slugs = vals('--slug')
const outBase = val('--out')
if (!archive || !slugs.length) {
  console.error('用法: node scripts/pogglo/extract-from-archive.mjs --archive <archive-pogglo> --slug <slug> [--out <输出目录>]')
  process.exit(1)
}
if (!existsSync(join(archive, 'files', 'pogglo.net', 'play'))) {
  console.error('归档里没有 files/pogglo.net/play：', archive)
  process.exit(1)
}

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
const titleOf = html => (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || ''

for (const slug of slugs) {
  const srcDir = join(archive, 'files', 'pogglo.net', 'play', slug)
  if (!existsSync(srcDir)) { console.error(`跳过：归档中没有 ${slug}`); continue }
  const out = resolve(outBase || join(process.cwd(), slug))
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  cpSync(srcDir, out, { recursive: true })

  const files = walk(out).map(f => '/' + f.slice(out.length + 1).split('\\').join('/')).sort()
  const entryHtml = existsSync(join(out, 'index.html')) ? readFileSync(join(out, 'index.html'), 'utf8') : ''
  const title = titleOf(entryHtml) || slug
  writeFileSync(join(out, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#111;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>
`)
  const allFiles = ['/_local.html', ...files].sort()
  writeFileSync(join(out, '_manifest.json'), JSON.stringify(allFiles, null, 1))
  const bytes = allFiles.reduce((a, f) => { try { return a + statSync(join(out, f.slice(1))).size } catch { return a } }, 0)
  const engine = detectEngine(out, allFiles)
  writeFileSync(join(out, '_capture.json'), JSON.stringify({
    source: `https://pogglo.net/play/${slug}/`,
    platform: 'pogglo',
    slug,
    engine,
    engineProbe: { id: engine.id, evidence: engine.evidence },
    strategy: 'archive-extract',
    files: allFiles.length,
    bytes,
    extractedFrom: archive,
    notes: `从 pogglo 站点归档（${basename(archive)}）抽出 play/${slug}/ 游戏本体，独立落盘为离线版；验证需走 http（serve-game.mjs）`,
    verified: '',
  }, null, 1))
  console.log(`pogglo 抽取完成：${slug} → ${out}（${allFiles.length} 文件 ${(bytes / 1048576).toFixed(1)}MB，引擎 ${engine.id}）`)
}
