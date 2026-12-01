// 采集瞬间鉴权异常修补：用登录态浏览器真实请求，覆写 files/ 与 index.json 的 status
// 见 dev-docs/experience/uiforge-capture-time-api-auth-anomaly.md
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const req = createRequire(join(process.cwd(), 'package.json'))
const entry = req.resolve('playwright', { paths: [process.cwd(), join(process.cwd(), '..', 'common')] })
const m = await import(pathToFileURL(entry).href)
const chromium = m.chromium ?? m.default.chromium

const target = process.argv[2]
const idxPath = 'archive-picwish/index.json'
const idx = JSON.parse(readFileSync(idxPath, 'utf8'))

const b = await chromium.launch()
const ctx = await b.newContext({ storageState: 'auth.json' })
// 用 context.request 走真实登录态，绕开页面 CORS 限制
const r = await ctx.request.get(target, { timeout: 30000 })
const res = { status: r.status(), ct: r.headers()['content-type'], text: await r.text() }
console.log('real:', res.status, res.ct, res.text.slice(0, 200))
await b.close()

if (res.status >= 400) { console.log('真站也是错误状态，不改'); process.exit(0) }
const e = idx.entries.find(x => x.url === target)
if (!e) { console.log('归档没有该条目'); process.exit(0) }
writeFileSync(join('archive-picwish/files', e.file), res.text)
e.status = res.status
if (res.ct) { e.ct = res.ct; e.headers['content-type'] = res.ct }
writeFileSync(idxPath, JSON.stringify(idx, null, 2))
console.log('已覆写', e.file, '→ status', res.status)
