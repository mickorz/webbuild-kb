// TapTap Play 平台采集适配器：模式 B 静态源码下载
//
// 平台结构（实测 dq286q-kintsugi-atelier）：
//   门户页    https://play.taptap.com/p/<slug>            SPA 壳，点「开玩」后插 iframe
//   游戏本体  https://games.tap.dev/<uid>/<hash>/         Vite 构建静态页（独立域，无需登录）
//     入口    index.html → ./assets/slice-*.js（含 import 清单）→ ./assets/main-*.js
//     引擎    three.js（three-core / three-renderer 两个 chunk，程序化建模，无 glb/ktx 资产）
//     资源    audio/*.mp3、*.webp、mark.svg（引用时 "/public/..." 前缀在服务器上不存在，实际就在根）
//   平台 SDK  ./xd-i18n.js（同域）+ 门户 postMessage（xd_* 参数握手）
//
// 判定：模式 B（同域静态资源）。难点只有一个：游戏本体地址不在门户 HTML 里（SPA），
// 必须用 ego 在真实浏览器点「开玩」后读 iframe src。
import { captureStatic } from '../common/standalone.mjs'
import { resolve } from 'node:path'

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }

const pageUrl = val('--url')
if (!pageUrl) { console.error('用法: node scripts/playtaptap/capture-game.mjs --url https://play.taptap.com/p/<slug> [--out <目录>] [--game <本体URL>]'); process.exit(1) }

const slug = val('--slug') || (pageUrl.match(/\/p\/([a-z0-9-]+)/i)?.[1] ?? 'taptap-game')
let entryUrl = val('--game')

if (!entryUrl) {
  // 门户 HTML 是 SPA，fetch 拿不到游戏地址；用 ego 真实浏览器点「开玩」读 iframe src
  console.log('门户页是 SPA，用 ego 浏览器点「开玩」获取游戏本体地址…')
  const script = `
const task = await taskSpace('taptap game src')
const page = (await task.pages())[0] || await task.newPage()
await page.goto(${JSON.stringify(pageUrl)}, { timeout: 60000 }).catch(() => null)
await new Promise(r => setTimeout(r, 8000))
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button, a, div')].find(x => ['开玩', 'Play', 'play'].includes(x.textContent.trim()))
  if (el) el.click()
}).catch(() => null)
await new Promise(r => setTimeout(r, 12000))
const src = await page.evaluate(() => document.querySelector('iframe')?.src || 'NONE')
console.log('SRC ' + src)
await task.finish({ keep: [] })
`
  const { execSync } = await import('node:child_process')
  const out = execSync('ego-browser nodejs', { input: script, encoding: 'utf8', timeout: 120000 })
  const m = out.match(/^SRC (\S+)/m)
  if (!m || m[1] === 'NONE') { console.error('未能拿到游戏 iframe 地址（门户可能改版或加载慢）；可手动点「开玩」后把 iframe src 传 --game'); process.exit(2) }
  entryUrl = m[1].split('?')[0] + '/'   // 去掉 xd 握手参数，保留干净入口
  if (!entryUrl.endsWith('/')) entryUrl += '/'
}

const out = resolve(val('--out') || `../../workspace/game-clone/playtaptap/${slug}`)
console.log(`TapTap Play: 门户 ${pageUrl} → 本体 ${entryUrl}`)

await captureStatic({
  entryUrl,
  out,
  platform: 'playtaptap',
  source: pageUrl,
  extraAssets: [],
  extraHosts: [],
})
