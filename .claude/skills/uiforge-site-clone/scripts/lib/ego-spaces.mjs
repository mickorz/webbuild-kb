// ego-lite space 清点/关闭：给抓取脚本做「并发页面数闸门」用。
// 只能通过 spawn `ego-browser nodejs` 访问 ego 运行时（listTaskSpaces / taskSpace）。
// 页面数用 recentTabTitles.length 作为代理：我们的抓取一个 space 只开一个 Page，代理即准确值。
import { spawnSync } from 'node:child_process'

const egoCmd = process.env.EGO_BROWSER_CMD || (process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser')

function runEgo(script) {
  const r = spawnSync(egoCmd, ['nodejs'], { input: script, encoding: 'utf8', maxBuffer: 1 << 24 })
  const out = `${r.stdout || ''}${r.stderr || ''}`
  const line = out.split(/\r?\n/).reverse().find(l => l.includes('EGO_JSON'))
  if (!line) throw new Error('ego-browser 调用失败: ' + (out.trim().slice(0, 400) || `exit ${r.status}`))
  return JSON.parse(line.slice(line.indexOf('EGO_JSON') + 8))
}

// 列出 agent 拥有的 space（用户自己的 space 永远不碰）
export function listAgentSpaces() {
  const info = runEgo(`
const spaces = await listTaskSpaces()
const agent = spaces.filter(s => s.ownership !== 'user')
console.log('EGO_JSON ' + JSON.stringify({
  total: spaces.length,
  agent: agent.map(s => ({ id: s.id, name: s.name || '', pages: Math.max(1, (s.recentTabTitles || []).length), titles: (s.recentTabTitles || []).slice(0, 2) })),
}))
`)
  info.agentPages = info.agent.reduce((a, s) => a + s.pages, 0)
  return info
}

// 关闭指定 space（finish 会关掉它们的全部 Page）
export function closeSpaces(ids) {
  if (!ids.length) return []
  const info = runEgo(`
const ids = ${JSON.stringify(ids)}
const done = []
for (const id of ids) {
  try { const t = await taskSpace(id); await t.finish({ keep: [] }); done.push({ id, closed: true }) }
  catch (e) { done.push({ id, closed: false, error: String((e && e.message) || e).slice(0, 120) }) }
}
console.log('EGO_JSON ' + JSON.stringify({ done }))
`)
  return info.done
}
