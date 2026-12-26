// GamePix 平台采集适配器：模式 B 静态源码下载
//
// 平台结构（实测 play.gamepix.com/ant-carry-party/embed）：
//   门户页    https://play.gamepix.com/<slug>/embed    Vue 播放器壳（只加载自家 assets/js/app.js）
//   本体地址  不在 HTML 里：播放器先查 API 拿 gid + version，再拼
//              https://games.builds.gamepix.com/<gid>/<version>/index.html
//     查 API：https://api.gamepix.com/v3/games/ns/<slug>/player  （无需登录，直接 curl 可达）
//   引擎      Unity WebGL（index.html 内联 config 指向 Build/*.data/framework/wasm.unityweb，
//              文件头是 UnityWeb 压缩魔数 6b8d00556e697479，服务端不发 Content-Encoding，落盘原样可用）
//   平台 SDK  https://integration.gamepix.com/sdk/v3/gamepix.sdk.js（本地化到 vendor/）
//
// 所以不需要浏览器录制：API 解析出本体地址 → captureStatic 递归落盘。
import { captureStatic } from '../common/standalone.mjs'
import { resolve } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const vals = n => argv.reduce((acc, a, i) => (a === n && argv[i + 1] ? [...acc, argv[i + 1]] : acc), [])

const pageUrl = val('--url')
if (!pageUrl) { console.error('用法: node scripts/gamepix/capture-game.mjs --url https://play.gamepix.com/<slug>/embed [--out <目录>] [--game <本体URL>] [--extra-path <相对路径>]'); process.exit(1) }

const slug = val('--slug') || (pageUrl.match(/gamepix\.com\/([a-z0-9-]+)/i)?.[1] ?? 'gamepix-game')
let entryUrl = val('--game')

if (!entryUrl) {
  const api = `https://api.gamepix.com/v3/games/ns/${slug}/player`
  const r = await fetch(api, { headers: { origin: 'https://play.gamepix.com', referer: 'https://play.gamepix.com/' } })
  if (!r.ok) { console.error(`GamePix API 不可达: ${api} → HTTP ${r.status}`); process.exit(2) }
  const info = await r.json()
  if (!info.gameId || !info.version) { console.error('GamePix API 缺 gameId/version: ' + JSON.stringify(info).slice(0, 200)); process.exit(2) }
  entryUrl = `https://games.builds.gamepix.com/${info.gameId}/${info.version}/index.html`
  console.log(`GamePix 本体：${info.title || slug}（gid ${info.gameId} / version ${info.version}）`)
}

const out = resolve(val('--out') || `../../workspace/game-clone/gamepix/${slug}`)
console.log(`GamePix: 门户 ${pageUrl} → 本体 ${entryUrl}`)

// Unity Addressables：运行时才去拉 StreamingAssets/aa/ 的 catalog + 全部 bundle（bundle 名只在 catalog.bin 里，静态扫不出来）
const entryBase = new URL('.', entryUrl).href
const headers = { 'user-agent': 'Mozilla/5.0', referer: 'https://play.gamepix.com/' }
const extraPaths = vals('--extra-path')   // 本地跑出 404 后补传：--extra-path StreamingAssets/Levels/xxx.txt
const cat = await fetch(entryBase + 'StreamingAssets/aa/catalog.bin', { headers }).catch(() => null)
if (cat && cat.ok) {
  extraPaths.push('StreamingAssets/aa/settings.json', 'StreamingAssets/aa/catalog.hash', 'StreamingAssets/aa/catalog.bin')
  const names = new Set(Buffer.from(await cat.arrayBuffer()).toString('latin1').match(/[A-Za-z0-9_.-]+\.bundle/g) || [])
  for (const n of names) extraPaths.push('StreamingAssets/aa/WebGL/' + n)
  console.log(`  发现 Addressables 构建：${names.size} 个 bundle`)
}

await captureStatic({
  entryUrl,
  out,
  platform: 'gamepix',
  source: pageUrl,
  title: val('--title') || undefined,
  referer: 'https://play.gamepix.com/',
  // 平台 SDK：离线跑不通也不阻塞（页面里调用都做了 typeof 守卫），但本地化掉更干净
  extraAssets: ['https://integration.gamepix.com/sdk/', ...vals('--extra-assets')],
  extraHosts: ['integration.gamepix.com', ...vals('--extra-hosts')],
  extraPaths,
  notes: 'GamePix 门户壳 + 独立构建域；本体由 API 解析 gid/version 拼出后静态下载',
})
console.log(`完成。本地验证：node scripts/common/serve-game.mjs --dir ${out} --port 8911`)
