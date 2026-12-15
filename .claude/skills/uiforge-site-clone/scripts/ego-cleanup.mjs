#!/usr/bin/env node
// 关闭残留的 ego-lite TaskSpace：抓取被中断（Ctrl-C / timeout / 崩溃）时 UIForge 的 batch
// finally 没跑到，space 会留在后台继续占 CPU。这里按名字前缀收敛，不碰用户自己的 space。
//
// 用法：node <skill>/scripts/ego-cleanup.mjs [--all-agent] [--dry-run]
//   --all-agent   关闭所有 agent 拥有的 space（默认只关 uiforge-* / ego-capture* 前缀）
//   --dry-run     只打印，不关闭
import { spawnSync } from 'node:child_process'

const argv = process.argv.slice(2)
const allAgent = argv.includes('--all-agent')
const dryRun = argv.includes('--dry-run')
const egoCmd = process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

const script = `
const NAME_RE = ${allAgent ? '/.*/' : '/^(uiforge-|ego-capture)/'}
const spaces = await listTaskSpaces()
const targets = spaces.filter(s => s.ownership !== 'user' && NAME_RE.test(s.name || ''))
const closed = []
for (const s of targets) {
  if (${dryRun}) { closed.push(Object.assign({}, s, { closed: false })); continue }
  try {
    const task = await taskSpace(s.id)
    await task.finish({ keep: [] })
    closed.push(Object.assign({}, s, { closed: true }))
  } catch (e) {
    closed.push(Object.assign({}, s, { closed: false, error: String(e && e.message || e) }))
  }
}
console.log('EGO_CLEANUP ' + JSON.stringify({ total: spaces.length, targets: closed }))
`

const r = spawnSync(egoCmd, ['nodejs'], { input: script, encoding: 'utf8', maxBuffer: 1 << 24 })
const out = `${r.stdout || ''}${r.stderr || ''}`
const line = out.split(/\r?\n/).find(l => l.includes('EGO_CLEANUP'))
if (!line) {
  console.error('ego-cleanup 失败（ego-browser 不可用？）：')
  console.error(out.trim().slice(0, 800) || `exit ${r.status}`)
  process.exit(r.status || 1)
}
const info = JSON.parse(line.slice(line.indexOf('{')))
const closed = info.targets.filter(t => t.closed).length
console.log(`ego-cleanup: 共 ${info.total} 个 space，命中 ${info.targets.length} 个，关闭 ${closed} 个${dryRun ? '（dry-run）' : ''}`)
for (const t of info.targets) {
  console.log(`  ${t.closed ? 'closed' : dryRun ? 'would-close' : 'FAILED'}  #${t.id} ${t.name || '(unnamed)'} ${t.recentTabTitles ? '· ' + t.recentTabTitles.join(', ').slice(0, 60) : ''}${t.error ? ' · ' + t.error : ''}`)
}
