// 通用采集（无专用引擎适配时的兜底）：监听响应 + 点开始 + 模拟操作 + 侧车补齐。
// 适用于 Three.js / Phaser / PixiJS 这类「资源按需加载、没有导出清单」的游戏。
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'

export async function capture(ctx) {
  const { page, frame, cdnHost, stripVersion, relativePath, saveBuffer, log, wait, startTexts, extraAssets, fetchInFrame } = ctx

  // 0) 先把游戏文档本身入库：导航期的响应体常常读不到（body 已被消费），
  //    而记录器当时还拿不到 frame 做回退，所以这里主动取一次。
  if (!ctx.isSaved('/index.html')) {
    let html = await fetchInFrame(frame, frame.url(), true).catch(() => null)
    // 有些 SPA 的 index.html 极短或页内 fetch 返回空串（实测 matching-moments 抓到 0 字节），
    // 这时退回 Playwright 的 DOM 序列化，保证入口文件有内容。
    if (!html || html.length < 200) {
      const dom = await frame.content().catch(() => null)
      if (dom && dom.length > (html ? html.length : 0)) html = dom
    }
    if (html) saveBuffer('index.html', Buffer.from(html))
  }

  // 1) 边加载边存：核心已在 goto 前挂好记录器（recorderAttached），这里只在没有时兜底
  if (!ctx.recorderAttached) page.on('response', async r => {
    try {
      const rel = relativePath(r.url(), { cdnHost, stripVersion })
      if (!rel || ctx.isSaved(rel)) return
      if (r.status() >= 400) { log('  skip（HTTP ' + r.status() + '）', rel); return }
      let body = await r.body().catch(() => null)
      if (!body) {
        // 大二进制（wasm 等）body 可能读不到：在游戏 iframe 内用页面自身 fetch 再取一次
        body = await fetchInFrame(frame, r.url()).catch(() => null)
        if (body) log('  body 回退成功（iframe fetch）', rel)
      }
      if (!body) { log('  skip（响应体不可读）', rel); return }
      saveBuffer(rel === '/' ? 'index.html' : rel.replace(/^\//, ''), body)
    } catch {}
  })

  // 2) 点开始触发懒加载 + 模拟操作
  for (const txt of startTexts) {
    try { await frame.getByText(txt, { exact: false }).first().click({ timeout: 2000 }); log('  点击开始:', txt); break } catch {}
  }
  await page.waitForTimeout(wait)
  // 多轮交互：Cocos 的 asset bundle、Unity 的 StreamingAssets 往往要"再玩一下"才请求
  for (let round = 0; round < 3; round++) {
    await page.mouse.click(640, 400).catch(() => {})
    await page.mouse.click(500, 520).catch(() => {})
    await page.keyboard.press('KeyW').catch(() => {})
    await page.keyboard.press('Space').catch(() => {})
    await page.mouse.wheel(0, 600).catch(() => {})
    await page.waitForTimeout(Math.max(3000, Math.round(wait / 2)))
  }

  // 3) 侧车资源：从已落盘 html/js 里发现名字 + 按引擎文件基名补候选
  const stems = new Set()
  for (const p of ctx.savedList()) if (/\.(wasm|pck|data|unityweb)$/i.test(p)) stems.add(p.replace(/^\//, '').replace(/\.[^.]+$/, ''))
  const names = new Set()
  for (const f of ctx.savedList()) {
    if (!/\.(html|js)$/i.test(f)) continue
    const text = ctx.readSaved(f)
    for (const re of [/([\w.-]+\.worklet\.js)/g, /([\w.-]+\.(?:wasm|pck|data|unityweb))\b/g]) {
      for (const m of text.matchAll(re)) names.add(m[1])
    }
  }
  for (const stem of stems) {
    names.add(stem + '.audio.worklet.js')
    names.add(stem + '.audio.position.worklet.js')
  }
  for (const name of names) {
    if (!name || name.startsWith('.') || ctx.isSaved('/' + name)) continue
    const body = await fetchInFrame(frame, new URL(name, ctx.baseUrl).href).catch(() => null)
    if (!body) { log('  侧车缺失（取不到）', name); continue }
    saveBuffer(name, body)
    log('  saved sidecar', name)
  }
}
