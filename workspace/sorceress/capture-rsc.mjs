#!/usr/bin/env node
// 补抓 Next.js App Router 的 RSC 流（?_rsc=xxx + Accept: text/x-component）
//
// 问题：UIForge 采集时只录到了 HTML 文档，没录客户端导航用的 RSC 数据。
// 回放时 Next 客户端 hydration 后立刻请求 RSC，未命中 → error boundary
// 显示「This page couldn't load」（React error #412）。
//
// 做法：在 ego 里打开真站，对每个「有 HTML 但缺 RSC」的 pathname fetch 一次 RSC 流，
// 写进 files/ 并追加 index.json 条目。
//
// 用法（workspace/sorceress/ 下）：
//   ego-browser nodejs < capture-rsc.mjs            # 由 ego 注入 nodejs 运行时
//   RSC_LIMIT=10 ego-browser nodejs < capture-rsc.mjs
import fs from 'node:fs'

const ARCHIVE = 'E:/WorkProjects/webbuild-kb/workspace/sorceress/archive-sorceress'
const ORIGIN = 'https://sorceress.games'
const LIMIT = Number(process.env.RSC_LIMIT || 0)

const idx = JSON.parse(fs.readFileSync(ARCHIVE + '/index.json', 'utf8'))
const np = p => (p.length > 1 ? p.replace(/\/+$/, '') : p)
const hasRsc = new Set(
  idx.entries.filter(e => /x-component/.test(e.ct || '')).map(e => np(new URL(e.url).pathname))
)
const htmlPaths = [...new Set(
  idx.entries.filter(e => (e.ct || '').includes('html')).map(e => np(new URL(e.url).pathname))
)]
let todo = htmlPaths.filter(p => !hasRsc.has(p))
if (LIMIT) todo = todo.slice(0, LIMIT)
console.log('待补 RSC：' + todo.length + ' 页（已有 RSC ' + hasRsc.size + ' 页）')

const task = await taskSpace('capture rsc')
const page = (await task.pages())[0] || await task.newPage()
await page.goto(ORIGIN + '/', { timeout: 45000 }).catch(() => null)
await new Promise(r => setTimeout(r, 1200))

let ok = 0, fail = 0
for (const pathname of todo) {
  const res = await page
    .evaluate(async (u) => {
      const r = await fetch(u + '?_rsc=replayfix', {
        headers: { Accept: 'text/x-component', RSC: '1' },
      }).catch(() => null)
      if (!r) return { status: 0 }
      return { status: r.status, ct: r.headers.get('content-type'), body: await r.text() }
    }, pathname)
    .catch(e => ({ status: 0, err: String(e.message) }))

  if (res.status !== 200 || !/x-component/.test(res.ct || '')) {
    fail++
    console.log('  FAIL ' + pathname + ' ' + (res.status || res.err || ''))
    continue
  }
  const file = 'sorceress.games' + pathname + '.rsc'
  const abs = ARCHIVE + '/files/' + file
  fs.mkdirSync(abs.slice(0, abs.lastIndexOf('/')), { recursive: true })
  fs.writeFileSync(abs, res.body)
  const url = ORIGIN + pathname + '?_rsc=replayfix'
  if (!idx.entries.find(e => e.url === url)) {
    idx.entries.push({
      key: 'GET ' + url,
      method: 'GET',
      url,
      status: 200,
      headers: { 'content-type': 'text/x-component' },
      file,
      ct: 'text/x-component',
    })
  }
  ok++
  if (ok % 10 === 0) console.log('  ' + ok + '/' + todo.length)
}

idx.count = idx.entries.length
fs.writeFileSync(ARCHIVE + '/index.json', JSON.stringify(idx, null, 2))
console.log('补抓完成：ok=' + ok + ' fail=' + fail + ' → 条目 ' + idx.count)
await task.finish({ keep: [] })
