#!/usr/bin/env node
// 批量站点复刻入口：一次处理多个站点 URL。
//   阶段 1：登录检测（ego 浏览器逐个打开）→ 需要登录的站点 **一次性在同一个 ego 空间打开多个登录页** 并 handOff，
//           用户在 ego 窗口里一次性把所有登录做完
//   阶段 2：--resume 接管登录空间 → 校验已登录 → 每个站点导出 ls-dump.json → 关空间
//   阶段 3：为每个站点建目录（workspace/<site> 或 workspace-game/<site>）并抓入口页（capture-shards --ego），
//           可选自动 reload-replay 起回放
//
// 用法（仓库根或任意目录）：
//   node .claude/skills/uiforge-site-clone/scripts/batch-clone.mjs --urls ./sites.txt [--root workspace|workspace-game]
//   # 若提示需要登录：在 ego 浏览器里把所有登录页登完，再执行
//   node .claude/skills/uiforge-site-clone/scripts/batch-clone.mjs --urls ./sites.txt --root workspace --resume
//
// sites.txt 每行一个站点：
//   https://example.com/
//   site-name https://example.com/       # 可选：自定义站点目录名（默认取域名第一段）
// 选项：--root <目录>（默认 workspace；游戏站传 workspace-game）  --resume  --skip-login-check  --no-replay  --state <文件>
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = (() => {
  let d = HERE
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, 'preview/register.mjs'))) return d
    const up = dirname(d)
    if (up === d) break
    d = up
  }
  return resolve(HERE, '..', '..', '..')
})()
const egoCmd = process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

const argv = process.argv.slice(2)
const val = n => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : null }
const has = n => argv.includes(n)
const urlsFile = val('--urls')
if (!urlsFile || !existsSync(urlsFile)) {
  console.error('用法: node batch-clone.mjs --urls <站点清单> [--root workspace|workspace-game] [--resume] [--no-replay]')
  process.exit(1)
}
const ROOT = resolve(val('--root') || join(REPO, 'workspace'))
const STATE = resolve(val('--state') || '.batch-login.json')
const resume = has('--resume')
const skipLoginCheck = has('--skip-login-check')
const noReplay = has('--no-replay')

const slugify = s => {
  let host = ''
  try { host = new URL(s).host } catch { host = s }
  host = host.replace(/^www\./, '').split(':')[0]
  const first = host.split('.').filter(x => x && x !== 'localhost')[0] || host
  return first.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'site'
}

// —— 解析站点清单 ——
const entries = []
const usedNames = new Set()
for (const line of readFileSync(urlsFile, 'utf8').split(/\r?\n/)) {
  const s = line.trim()
  if (!s || s.startsWith('#')) continue
  let name = null, url = null
  const toks = s.split(/\s+/)
  if (toks.length >= 2) {
    if (/^https?:\/\//i.test(toks[0])) { url = toks[0]; name = toks[1] } else { name = toks[0]; url = toks[1] }
  } else url = s
  if (!/^https?:\/\//i.test(url || '')) continue
  let site = (name || slugify(url)).toLowerCase()
  if (usedNames.has(site)) { let n = 2; while (usedNames.has(site + '-' + n)) n++; site = site + '-' + n }
  usedNames.add(site)
  entries.push({ site, url })
}
if (!entries.length) { console.error('清单里没有有效 URL'); process.exit(1) }
console.log(`批量站点：${entries.length} 个 → 根目录 ${ROOT}`)
for (const e of entries) console.log(`  - ${e.site}: ${e.url}`)

function runEgo(script, marker) {
  const r = spawnSync(egoCmd, ['nodejs'], { input: script, encoding: 'utf8', maxBuffer: 1 << 26 })
  const out = `${r.stdout || ''}${r.stderr || ''}`
  const line = out.split(/\r?\n/).reverse().find(l => l.includes(marker))
  if (!line) throw new Error('ego-browser 调用失败: ' + (out.trim().slice(0, 500) || `exit ${r.status}`))
  return JSON.parse(line.slice(line.indexOf(marker) + marker.length))
}

/** 在页面里做登录态判定（与 ego 脚本内联使用，保持同一份逻辑） */
const PAGE_LOGIN_CHECK = `
const check = () => {
  const vis = el => { try { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' } catch { return false } };
  const pw = [...document.querySelectorAll('input[type=password]')].filter(vis).length;
  const text = (document.body && document.body.innerText || '').slice(0, 3000);
  const path = location.pathname + location.search;
  const loginUrl = /(^|\\/)(login|signin|sign-in|sign_in|auth)(\\/|$|\\?)/i.test(location.pathname);
  const gate = !!window.__TOY_LOGIN_GATE__ || /请先登录|先登录再来|登录提示|please log ?in|sign in to continue|登录后/i.test(text);
  const titleLogin = /^(登录|用户登录|login|sign in|log in)/i.test((document.title || '').trim());
  const reasons = [];
  if (pw) reasons.push('password-input');
  if (loginUrl) reasons.push('login-url');
  if (gate) reasons.push('login-gate');
  if (titleLogin) reasons.push('login-title');
  return { needsLogin: reasons.length > 0, reasons, title: document.title, url: location.href };
};
`

let loginOpened = false

// —— 阶段 1：登录检测 / 提示用户统一登录 ——
if (!resume && !skipLoginCheck) {
  console.log('\n[1/3] 检查登录墙（ego 浏览器逐个打开）...')
  const info = runEgo(`
const P = ${JSON.stringify({ entries })}
${PAGE_LOGIN_CHECK}
const task = await taskSpace('batch-login-check-' + Date.now())
const pages = []
for (let i = 0; i < P.entries.length; i++) {
  const e = P.entries[i]
  let page
  if (i === 0) page = task.page('p1') || await task.newPage()
  else page = await task.newPage()
  let res = { needsLogin: false, reasons: ['goto-failed'], title: '', url: e.url }
  try {
    await page.goto(e.url, { timeout: 45000 })
    await page.waitForTimeout(2500)
    res = await page.evaluate(check)
  } catch (err) { res.error = String(err && err.message || err).slice(0, 120) }
  pages.push({ site: e.site, url: e.url, label: page.label, ...res })
}
const need = pages.filter(p => p.needsLogin)
for (const p of pages) {
  if (!p.needsLogin) { try { const pg = task.page(p.label); if (pg) await pg.close() } catch {} }
}
if (!need.length) {
  await task.finish({ keep: [] })
  console.log('BATCH_LOGIN_JSON ' + JSON.stringify({ needLogin: false, pages }))
} else {
  const kept = []
  for (const p of need) { const pg = task.page(p.label); kept.push({ site: p.site, url: p.url, pageUrl: await pg.url(), title: await pg.title(), label: p.label }) }
  await task.handOff()
  console.log('BATCH_LOGIN_JSON ' + JSON.stringify({ needLogin: true, spaceId: task.spaceId, kept, pages }))
}
`, 'BATCH_LOGIN_JSON ')

  writeFileSync(STATE, JSON.stringify({ spaceId: info.spaceId || null, needLogin: !!info.needLogin, entries: info.pages, kept: info.kept || [], urlsFile, root: ROOT }, null, 2))
  for (const p of info.pages || []) {
    console.log(`  ${p.needsLogin ? '需要登录' : '无需登录'}  ${p.site}  (${p.title || p.url})${p.needsLogin ? '  ← ' + (p.reasons || []).join(',') : ''}`)
  }
  if (info.needLogin) {
    // 登录空间目前是 handOff 状态（页面已保留供用户登录）
    console.log(`\n[需要登录] 以下站点已在 ego 浏览器打开登录页（一次性完成所有登录）：`)
    for (const k of info.kept) console.log(`  - ${k.site}: ${k.pageUrl}  (${k.title})`)
    console.log(`\n请在 ego 浏览器窗口里把这些登录页全部登录完，然后执行：`)
    console.log(`  node ${join(HERE, 'batch-clone.mjs').replace(REPO + '\\', '').replace(REPO + '/', '')} --urls ${urlsFile} --root ${ROOT} --resume`)
    console.log('（登录态保存在 ego profile 内；完成后会继续抓取各站点入口页）\n')
    process.exit(4)
  }
}

// —— 阶段 2：--resume 接管登录空间，校验、导出 ls-dump.json、关空间 ——
if (resume) {
  if (!existsSync(STATE)) { console.error('没有找到 .batch-login.json，先不带 --resume 运行一次'); process.exit(1) }
  const st = JSON.parse(readFileSync(STATE, 'utf8'))
  if (!st.needLogin) {
    console.log('[2/3] 无待完成登录，跳过')
  } else {
    console.log('\n[2/3] 接管登录空间，校验登录态...')
    const sites = st.kept.map(k => ({ site: k.site, url: k.url }))
    const lsOut = {}
    for (const s of sites) { mkdirSync(join(ROOT, s.site), { recursive: true }); lsOut[s.site] = join(ROOT, s.site, 'ls-dump.json') }
    const info = runEgo(`
const P = ${JSON.stringify({ spaceId: st.spaceId, sites, lsOut })}
${PAGE_LOGIN_CHECK}
const fs = await import('node:fs/promises')
const entry = (await listTaskSpaces()).find(s => s.id === P.spaceId)
if (!entry) { console.log('BATCH_LOGIN_JSON ' + JSON.stringify({ error: 'space 不存在: ' + P.spaceId })); }
else {
  const task = entry.ownership === 'agentDelegatedToUser' ? await takeOverTaskSpace(P.spaceId) : await taskSpace(P.spaceId)
  const tabs = await task.tabs()
  const results = []
  for (const t of tabs) {
    let page
    try { page = t.label ? task.page(t.label) : await task.adopt(t.page) } catch { continue }
    let info = { needsLogin: false, reasons: ['unknown'], title: '', url: '' }
    try { info = await page.evaluate(check) } catch {}
    // 用最初登记的站点 URL 的 host 匹配 site
    let site = null
    try { const h = new URL(info.url || t.url || '').host; site = (P.sites.find(s => { try { return new URL(s.url).host === h } catch { return false } }) || {}).site || null } catch {}
    if (!site) {
      // 兜底按顺序取未分配项
      const left = P.sites.find(s => !results.some(r => r.site === s.site))
      site = left ? left.site : 'site-' + results.length
    }
    let ls = {}, ss = {}, cookie = ''
    if (!info.needsLogin) {
      try { const snap = await page.evaluate(() => ({ ls: Object.fromEntries(Object.entries(localStorage)), ss: Object.fromEntries(Object.entries(sessionStorage)), cookie: document.cookie })); ls = snap.ls; ss = snap.ss; cookie = snap.cookie } catch {}
      if (Object.keys(ls).length) { await fs.writeFile(P.lsOut[site], JSON.stringify(ls, null, 2)) }
    }
    results.push({ site, needsLogin: info.needsLogin, reasons: info.reasons, title: info.title, url: info.url, lsKeys: Object.keys(ls).length, cookieNames: cookie ? cookie.split(/;\\s*/).map(c => c.split('=')[0]).filter(Boolean) : [] })
  }
  const still = results.filter(r => r.needsLogin)
  if (still.length) {
    await task.handOff()
    console.log('BATCH_LOGIN_JSON ' + JSON.stringify({ still: still.map(r => r.site), results }))
  } else {
    await task.finish({ keep: [] })
    console.log('BATCH_LOGIN_JSON ' + JSON.stringify({ ok: true, results }))
  }
}
`, 'BATCH_LOGIN_JSON ')

    if (info.error) { console.error('resume 失败: ' + info.error); process.exit(1) }
    if (info.still && info.still.length) {
      console.log('\n[仍未登录] 这些站点还没检测到登录态：' + info.still.join(', '))
      console.log('请在 ego 浏览器里重新登录（登录空间已交还控制权），完成后再执行 --resume')
      process.exit(4)
    }
    for (const r of info.results || []) {
      console.log(`  ${r.site}: ${r.needsLogin ? '仍需登录' : '已登录'}  ${r.url || ''}（localStorage 键 ${r.lsKeys}）`)
    }
    rmSync(STATE, { force: true })
  }
}

// —— 阶段 3：抓各站点入口页 ——
console.log('\n[3/3] 抓取各站点入口页...')
const CAPTURE = join(HERE, 'capture-shards.mjs')
const RELOAD = join(HERE, 'reload-replay.mjs')
const results = []
mkdirSync(ROOT, { recursive: true })
for (const e of entries) {
  const siteDir = join(ROOT, e.site)
  const archiveDir = join(siteDir, 'archive-' + e.site)
  mkdirSync(siteDir, { recursive: true })
  const urlFile = join(siteDir, `urls-batch-${e.site}.txt`)
  writeFileSync(urlFile, e.url + '\n')
  console.log(`\n→ ${e.site} (${e.url})`)
  const r = spawnSync(process.execPath, [CAPTURE, '--urls', urlFile, '--out-dir', archiveDir, '--ego', '--per-url', '--shards', '1', '--explore'], {
    cwd: siteDir, encoding: 'utf8', maxBuffer: 1 << 24, timeout: 30 * 60 * 1000,
  })
  const ok = r.status === 0
  console.log((r.stdout || '').split(/\r?\n/).slice(-3).join('\n'))
  if (r.stderr) console.error((r.stderr || '').split(/\r?\n/).slice(-3).join('\n'))
  results.push({ site: e.site, url: e.url, ok, dir: archiveDir })
  if (ok && !noReplay) {
    const rr = spawnSync(process.execPath, [RELOAD, '--site', e.site], { encoding: 'utf8', timeout: 120000 })
    const line = ((rr.stdout || '') + (rr.stderr || '')).split(/\r?\n/).filter(Boolean).slice(-2).join(' | ')
    if (line) console.log('  回放: ' + line)
  }
}

console.log('\n批量入口抓取完成：')
for (const r of results) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.site}  ${r.dir}${r.ok ? '' : '  ← 看上面日志'}`)
console.log('\n后续每个站点按 skill 常规流程继续：fill-routes/verify-replay/reload-replay（详见 clone-flow.md）')
const allOk = results.every(r => r.ok)
process.exit(allOk ? 0 : 2)
