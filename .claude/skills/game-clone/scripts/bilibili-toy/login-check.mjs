// bilibili Toy 登录墙处理：检查 bilibili 登录态（ego 浏览器 profile），未登录时开 ego 空间 handOff 给用户。
// b 站 Toy 门户页（www.bilibili.com/toy/<slug>/index.html）未登录只返回「登录提示」页。
import { spawnSync } from 'node:child_process'

export const egoCmdOf = () => process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

export function runEgo(script, marker, egoCmd = egoCmdOf()) {
  const r = spawnSync(egoCmd, ['nodejs'], { input: script, encoding: 'utf8', maxBuffer: 1 << 26 })
  const output = `${r.stdout || ''}${r.stderr || ''}`
  const line = output.split(/\r?\n/).reverse().find(l => l.includes(marker))
  if (!line) throw new Error('ego-browser 调用失败: ' + (output.trim().slice(0, 500) || `exit ${r.status}`))
  return JSON.parse(line.slice(line.indexOf(marker) + marker.length))
}

/** 用 ego 浏览器打开门户页，判断是否已登录 bilibili（nav.isLogin 优先，DOM 登录提示页兜底） */
export function checkBilibiliLogin({ portalUrl, egoCmd = egoCmdOf() }) {
  const info = runEgo(`
const P = ${JSON.stringify({ portalUrl })}
const task = await taskSpace('bilibili-toy-check-' + Date.now())
const page = task.page('p1') || await task.newPage()
await page.goto(P.portalUrl, { timeout: 60000 })
await page.waitForTimeout(3500)
const r = await page.evaluate(async () => {
  let nav = null
  try { const res = await fetch('https://api.bilibili.com/x/web-interface/nav', { credentials: 'include' }); nav = await res.json() } catch {}
  return {
    title: document.title,
    gate: !!window.__TOY_LOGIN_GATE__ || (document.body.innerText || '').includes('先登录再来体验'),
    isLogin: nav && nav.data ? !!nav.data.isLogin : null,
    uname: nav && nav.data ? (nav.data.uname || '') : '',
    toyFrame: [...document.querySelectorAll('iframe')].map(f => f.src).find(s => /bilibilitoy|bebox/.test(s)) || null,
  }
})
await task.finish({ keep: [] })
console.log('BILI_LOGIN_JSON ' + JSON.stringify(r))
`, 'BILI_LOGIN_JSON ', egoCmd)
  info.loggedIn = info.isLogin === true || (info.isLogin === null && !info.gate && !/登录提示/.test(info.title || ''))
  return info
}

/** 登录成功后关掉之前交接给用户的 bilibili-login 空间（省资源；不动用户自己的 space） */
export function cleanupLoginSpaces({ egoCmd = egoCmdOf() } = {}) {
  try {
    return runEgo(`
const spaces = await listTaskSpaces()
const stale = spaces.filter(s => /^bilibili-login/.test(s.name || '') && s.ownership !== 'user')
for (const s of stale) {
  try {
    const t = s.ownership === 'agentDelegatedToUser' ? await takeOverTaskSpace(s.id) : await taskSpace(s.id)
    await t.finish({ keep: [] })
  } catch {}
}
console.log('BILI_CLEAN_JSON ' + JSON.stringify({ closed: stale.length }))
`, 'BILI_CLEAN_JSON ', egoCmd)
  } catch { return { closed: 0 } }
}

/** 未登录时开一个 ego 空间打开门户页并 handOff 给用户手动登录 */
export function openLoginSpace({ portalUrl, egoCmd = egoCmdOf() }) {
  return runEgo(`
const P = ${JSON.stringify({ portalUrl })}
const spaces = await listTaskSpaces()
let name = 'bilibili-login', n = 1
while (spaces.some(s => (s.name || '') === name)) name = 'bilibili-login-' + (++n)
const task = await taskSpace(name)
const page = task.page('p1') || await task.newPage()
await page.goto(P.portalUrl, { timeout: 60000 })
await page.waitForTimeout(2000)
const out = { spaceId: task.spaceId, name, url: await page.url(), title: await page.title() }
await task.handOff()
console.log('BILI_LOGIN_OPEN_JSON ' + JSON.stringify(out))
`, 'BILI_LOGIN_OPEN_JSON ', egoCmd)
}
