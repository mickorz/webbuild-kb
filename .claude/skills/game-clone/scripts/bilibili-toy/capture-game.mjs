#!/usr/bin/env node
// bilibili Toy 采集入口（来源类型：门户登录壳 + 独立域静态 SPA）。
// 只下游戏本体源码，不下门户网页。
//
// 必做处理链（b 站类型游戏都要照做）：
//   1) 登录检查：b 站 Toy 门户页有登录墙（未登录只显示「登录提示」）→ ego 浏览器检查登录态；
//      未登录就开 ego 空间 handOff 给用户，提示去 ego 浏览器完成登录，退出码 3；登录后重跑本命令
//   2) 候选域探测：www.bebox.net → www.bilibilitoy.com（备用域，主域连接可能被重置）
//   3) 静态源码下载：common/standalone.mjs
//      - 入口 HTML + 同域资源递归落盘
//      - 外部 SDK（toy-sdk.js @ s1.hdslb.com）本地化 + 引用改写
//      - 剥掉「顶层打开就跳回原站」的防嵌用重定向（否则直接开 index.html 会跳 bilibili.com）
//      - 过滤 SPA 兜底页 / 引擎探针误判
//
// 用法：
//   node scripts/bilibili-toy/capture-game.mjs --url https://www.bilibili.com/toy/<slug>/index.html \
//     --out ../../workspace/game-clone/standalone/<slug>
// 选项：--slug <名字> --skip-login-check --out <目录>
import { captureStatic } from '../common/standalone.mjs'
import { checkBilibiliLogin, cleanupLoginSpaces, openLoginSpace } from './login-check.mjs'
import { resolveGameEntry } from './origin-resolve.mjs'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)

const portalUrl = val('--url')
if (!portalUrl) {
  console.error('用法: node scripts/bilibili-toy/capture-game.mjs --url https://www.bilibili.com/toy/<slug>/index.html --out <目录>')
  process.exit(1)
}
const out = val('--out') || './game-local'
let slug = val('--slug')
if (!slug) {
  const m = /\/toy\/([^/?#]+)/.exec(portalUrl)
  if (!m) { console.error('无法从 URL 解析 toy slug，请用 --slug 指定'); process.exit(1) }
  slug = m[1]
}

// —— 1) 登录检查（ego 浏览器） ——
if (!has('--skip-login-check')) {
  try {
    const login = checkBilibiliLogin({ portalUrl })
    if (!login.loggedIn) {
      const info = openLoginSpace({ portalUrl })
      console.log(`\n[bilibili 登录墙] 需要先登录 bilibili 才能进入 Toy 页。`)
      console.log(`  已在 ego 浏览器打开登录空间：space #${info.spaceId} "${info.name}" · ${info.title}`)
      console.log(`  请在 ego 浏览器窗口里完成登录，登录完成后重新运行本命令：`)
      console.log(`  node scripts/bilibili-toy/capture-game.mjs --url ${portalUrl} --out ${out}\n`)
      process.exit(3)
    }
    console.log(`  bilibili 登录态：已登录${login.uname ? '（' + login.uname + '）' : ''}`)
    cleanupLoginSpaces()
  } catch (e) {
    console.log('[警告] 登录检测失败（ego-browser 不可用？）:', e.message)
    console.log('  可加 --skip-login-check 跳过（只下静态源码，不需要登录态）')
  }
}

// —— 2) 候选域探测拿到游戏本体入口 ——
let resolved
try {
  resolved = await resolveGameEntry({ slug, portalUrl })
} catch (e) {
  console.error(e.message)
  process.exit(2)
}
for (const t of resolved.tried) console.log(`  候选域 ${t.cand} → ${t.result}`)
console.log(`  游戏本体入口：${resolved.entryUrl}`)

// —— 3) 静态源码下载 + SDK 本地化 + 顶层跳转剥离 ——
console.log(`bilibili-toy 静态源码下载：${slug} → ${out}`)
await captureStatic({
  entryUrl: resolved.entryUrl,
  out,
  platform: 'bilibili-toy',
  source: portalUrl,
  extraAssets: ['https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'],
  extraHosts: ['s1.hdslb.com'],
  referer: portalUrl,
  notes: `bilibili Toy《${slug}》游戏本体源码（门户页 www.bilibili.com/toy/${slug} 是登录壳/iframe 壳，未抓取）；` +
    `游戏本体来自候选域 ${resolved.entryUrl}；静态构建 SPA 资源递归落盘，外部引用（toy-sdk.js 等）已本地化并改写；` +
    `顶层防嵌跳转已剥离；bilibili 登录态只用于过 Toy 页登录墙，离线运行不需要`,
})
console.log(`完成。本地验证：node scripts/common/serve-game.mjs --dir ${out} --port 8911`)
