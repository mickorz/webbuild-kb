// bilibili Toy 游戏本体入口探测：门户页是登录/iframe 壳，真正游戏在独立域，且可能有备用域。
//   - 首选 https://www.bebox.net/toy/<slug>/index.html（toy-host.js 自己声明的线上 origin；实测可达）
//   - 备用 https://www.bilibilitoy.com/toy/<slug>/index.html（本机网络实测连接被重置）
// 依次探测，取第一个 HTTP 200 且是正常游戏 HTML（不是登录提示页）的入口。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export const BILIBILI_TOY_ORIGINS = ['https://www.bebox.net', 'https://www.bilibilitoy.com']

export async function resolveGameEntry({ slug, portalUrl, origins = BILIBILI_TOY_ORIGINS }) {
  const path = `/toy/${slug}/index.html`
  const headers = { 'user-agent': UA, referer: portalUrl }
  const tried = []
  for (const origin of origins) {
    const cand = origin + path
    try {
      const r = await fetch(cand, { headers, signal: AbortSignal.timeout(15000), redirect: 'follow' })
      if (!r.ok) { tried.push({ cand, result: 'HTTP ' + r.status }); continue }
      const ct = (r.headers.get('content-type') || '').toLowerCase()
      const body = await r.text()
      if (!ct.includes('html') || /__TOY_LOGIN_GATE__|先登录再来体验/.test(body)) {
        tried.push({ cand, result: '不是游戏页（登录墙/非 HTML）' })
        continue
      }
      tried.push({ cand, result: 'ok' })
      return { entryUrl: r.url || cand, tried }
    } catch (e) {
      tried.push({ cand, result: '不可达（' + e.message + '）' })
    }
  }
  const err = new Error('无法访问游戏本体（候选域都失败）：' + tried.map(t => `${t.cand} → ${t.result}`).join(' ; '))
  err.tried = tried
  throw err
}
