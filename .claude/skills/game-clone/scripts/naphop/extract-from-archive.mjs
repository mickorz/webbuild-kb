#!/usr/bin/env node
// naphop 来源：从站点归档（workspace-game/naphop/archive-naphop）把 /play/<slug> 抽成独立离线游戏。
//
// naphop 是 Next.js SPA 游戏门户：游戏本体是站点自带 JS bundle 渲染的 canvas/WebGL 小游戏，
// 资源在 assets.naphop.online/game-assets/<hash>/（已由归档 + download-game-assets.mjs 落盘）。
// 单个游戏包 = 该游戏页 HTML（origin 改写为根相对）+ 构建 chunk/media + game-assets + 录制的 API 响应，
// 由 common/serve-game.mjs 静态服务离线跑。
//
// 用法：
//   node scripts/naphop/extract-from-archive.mjs --archive <archive-naphop> --all --out-base ../../workspace/game-clone/naphop
//   node scripts/naphop/extract-from-archive.mjs --archive <archive-naphop> --slug lawn --out ../../workspace/game-clone/naphop/lawn
// 注意：单包内含全站 game-assets（~26MB，38 个游戏共享/懒加载，按名字静态切分不可靠），换来每包独立可移动。
import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve, dirname, sep } from 'node:path'
import { detectEngine } from '../common/detect.mjs'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const vals = n => argv.reduce((a, x, i) => (x === n && argv[i + 1] ? [...a, argv[i + 1]] : a), [])
const has = n => argv.includes(n)

const archive = resolve(val('--archive') || '../../workspace-game/naphop/archive-naphop')
const outBase = val('--out-base')
const outSingle = val('--out')
let slugs = vals('--slug')
if (has('--all')) {
  const dir = join(archive, 'files', 'naphop.online', 'play')
  slugs = [...new Set([...slugs, ...readdirSync(dir).filter(f => f.endsWith('.html')).map(f => f.replace(/\.html$/, ''))])].sort()
}
if (!slugs.length) {
  console.error('用法: node scripts/naphop/extract-from-archive.mjs --archive <archive> (--all | --slug <slug>...) [--out-base <dir> | --out <dir>]')
  process.exit(1)
}
const srcSite = join(archive, 'files', 'naphop.online')
const srcAssets = join(archive, 'files', 'assets.naphop.online')
if (!existsSync(join(srcSite, 'play'))) { console.error('归档里没有 files/naphop.online/play：', archive); process.exit(1) }

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
const titleOf = html => ((html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '').trim()

// 归档里的文本已 localize 到 https://naphop.localhost（含 RSC flight 里的 \u002e 转义形式）
// 独立包改用根相对路径，服务端根目录 = 包目录
const LOCAL = 'https://naphop.localhost'
const LOCAL_ESC = 'https:\\/\\/naphop\\u002elocalhost'
const LOCAL_ESC2 = 'https:\\/\\/naphop.localhost'
const unLocal = s => s.split(LOCAL_ESC).join('').split(LOCAL_ESC2).join('').split(LOCAL).join('')

// 录制的 API（/api/*、/public/*）：按 pathname 落成无扩展名静态文件（serve-game 不看 query、不看 method）
const idx = JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))
const apiEntries = new Map()
for (const e of idx.entries) {
  if (!e.url || !e.file) continue
  let u
  try { u = new URL(e.url) } catch { continue }
  if (!/^\/(api|public)\//.test(u.pathname)) continue
  if (!apiEntries.has(u.pathname)) apiEntries.set(u.pathname, e.file)
}

let done = 0
for (const slug of slugs) {
  const srcHtmlPath = join(srcSite, 'play', `${slug}.html`)
  if (!existsSync(srcHtmlPath)) { console.error(`跳过：归档中没有 play/${slug}.html`); continue }
  const out = outSingle ? resolve(outSingle) : resolve(join(outBase || process.cwd(), slug))
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })

  // 1) 游戏页 HTML（origin → 根相对）
  const html = unLocal(readFileSync(srcHtmlPath, 'utf8'))
  writeFileSync(join(out, 'index.html'), html)

  // 2) 构建产物（只取当前构建的 chunks/media，不含过期 immutable 目录）
  for (const sub of ['chunks', 'media']) {
    const src = join(srcSite, '_next', 'static', sub)
    if (existsSync(src)) cpSync(src, join(out, '_next', 'static', sub), { recursive: true })
  }

  // 3) 游戏资源（全站 game-assets，保证懒加载的模型/音频/worklet 都在）
  if (existsSync(join(srcAssets, 'game-assets'))) cpSync(join(srcAssets, 'game-assets'), join(out, 'game-assets'), { recursive: true })

  // 4) 录制的 API 响应（登录态 session、收藏、点赞、排行等）
  for (const [pathname, file] of apiEntries) {
    const dest = join(out, pathname.split('/').join(sep))
    if (existsSync(dest)) continue
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, unLocal(readFileSync(join(archive, 'files', file), 'utf8')))
  }
  // 5) 登录头像（session.avatar 指向 /a/<id>=s96-c，归档文件名是 <id>_s96-c.jpg 这类，做一次映射改写）
  const avatarSrc = join(archive, 'files', 'lh3.googleusercontent.com', 'a')
  if (existsSync(avatarSrc)) {
    cpSync(avatarSrc, join(out, 'a'), { recursive: true })
    const avatarFiles = readdirSync(join(out, 'a'))
    const sessionPath = join(out, 'api', 'auth', 'session')
    if (existsSync(sessionPath)) {
      const s = readFileSync(sessionPath, 'utf8').replace(/"avatar":"\/a\/([^"]+)"/g, (m, name) => {
        const key = name.split('=')[0]
        const hit = avatarFiles.find(f => f.startsWith(key))
        return hit ? `"avatar":"/a/${hit}"` : m
      })
      writeFileSync(sessionPath, s)
    }
  }

  // 6) 启动壳 + 清单 + 元数据
  writeFileSync(join(out, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${titleOf(html) || slug}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#111;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe></body></html>
`)
  const listed = walk(out).map(f => '/' + f.slice(out.length + 1).split(sep).join('/'))
  const allFiles = ['/_local.html', '/_manifest.json', '/_capture.json', ...listed].sort()
  const bytes = listed.reduce((a, f) => { try { return a + statSync(join(out, f.slice(1))).size } catch { return a } }, 0)
  const engine = detectEngine(out, listed)
  writeFileSync(join(out, '_manifest.json'), JSON.stringify(allFiles, null, 1))
  writeFileSync(join(out, '_capture.json'), JSON.stringify({
    source: `https://naphop.online/play/${slug}`,
    platform: 'naphop',
    slug,
    engine,
    engineProbe: { id: engine.id, evidence: engine.evidence },
    strategy: 'archive-extract',
    files: allFiles.length,
    bytes,
    extractedFrom: archive,
    notes: '从 naphop 站点归档抽出单游戏离线包（HTML origin 改写为根相对 + 构建 chunks/media + 全站 game-assets + 录制 API 静态响应）；验证走 http（serve-game.mjs）',
    verified: '',
  }, null, 1))
  done++
  console.log(`naphop 抽取：${slug} → ${out}（${allFiles.length} 文件 ${(bytes / 1048576).toFixed(1)}MB，引擎 ${engine.id}）`)
}
console.log(`全部完成：${done}/${slugs.length}`)
