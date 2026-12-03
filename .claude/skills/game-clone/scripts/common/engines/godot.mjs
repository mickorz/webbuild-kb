// Godot 专用采集：按 index.html 里的 GODOT_CONFIG 精确取文件，不做长时间等待。
//
// 为什么需要专用路径：Godot 的必需文件（index.wasm / index.pck）是引擎启动时一次性请求的，
// 而 index.audio.worklet.js 这类侧车要等音频初始化——通用录制器只能靠「等 + 点」碰运气，
// 既慢又不完整。这里直接读配置清单，逐个小请求补齐，通常 5~10 秒完成。
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'

/** 从 index.html 文本里解析 Godot 导出配置 */
export function parseGodotConfig(html) {
  const out = { executable: 'index', files: [], hasThreads: false }
  const m = /GODOT_CONFIG\s*=\s*(\{[\s\S]*?\});/.exec(html)
  if (m) {
    try {
      const cfg = JSON.parse(m[1])
      if (cfg.executable) out.executable = cfg.executable
      // 只有配置显式开启线程时才存在 *.worker.js
      out.hasThreads = cfg.threads === true || cfg.threads === 'true'
      if (cfg.fileSizes && typeof cfg.fileSizes === 'object') out.files = Object.keys(cfg.fileSizes)
      // Godot 4 也有 "mainPack" / "ensureCrossOriginIsolationHeaders" 等字段
      if (cfg.mainPack && !out.files.length) out.files.push(cfg.mainPack)
      out.config = cfg
    } catch {}
  }
  if (!out.files.length) {
    // 配置解析失败时，退回按命名推测（Godot 导出件名 = executable）
    out.files = [out.executable + '.pck', out.executable + '.wasm', out.executable + '.js']
  }
  return out
}

/**
 * @param {object} ctx 由 capture-core 提供：
 *   { frame, out, baseUrl, saveBuffer, log, extraAssets, fetchInFrame }
 */
export async function capture(ctx) {
  const { frame, out, baseUrl, saveBuffer, log, extraAssets, fetchInFrame, fetchDirect } = ctx
  // 先直连（快），失败再回 iframe；大文件差异明显
  const get = async (url, asText = false) => {
    const name = url.split('/').pop()
    if (!asText) {
      const t0 = Date.now()
      const direct = await fetchDirect(url)
      if (direct) { log('    direct', name, (Date.now() - t0) + 'ms'); return direct }
      log('    direct 失败，改走 iframe', name, (Date.now() - t0) + 'ms')
    }
    const t1 = Date.now()
    const body = await fetchInFrame(frame, url, asText)
    log('    iframe', name, (Date.now() - t1) + 'ms')
    return body
  }

  // 1) 取游戏自身的 index.html（同源，能拿到完整配置）
  const html = await fetchInFrame(frame, baseUrl + 'index.html', true).catch(() => null)
  const cfg = parseGodotConfig(html || '')
  log('Godot 配置: executable=' + cfg.executable + ' files=' + JSON.stringify(cfg.files.slice(0, 8)))

  // 2) 游戏目录入口 + 配置列出的文件
  saveBuffer('index.html', await get(baseUrl + 'index.html'))
  const names = new Set([...cfg.files])
  // 引擎引导脚本与侧车（Godot 目录里固定存在，但不在 fileSizes 内）
  names.add(cfg.executable + '.js')
  // worker 只在启用 threads 的导出里存在；不启用时探它是纯浪费（线上 404，回退还会挂住）
  if (cfg.hasThreads) names.add(cfg.executable + '.worker.js')
  // 音频 worklet：只在音频初始化时请求，离线必需，直接补
  for (const n of [cfg.executable + '.audio.worklet.js', cfg.executable + '.audio.position.worklet.js']) names.add(n)

  for (const name of names) {
    if (await hasSaved(name)) continue
    const body = await get(baseUrl + name)
    if (!body) { log('  缺失（取不到）', name); continue }
    saveBuffer(name, body)
  }

  // 3) 平台附加资源（SDK 等）
  for (const asset of extraAssets || []) {
    const name = new URL(asset).pathname.split('/').pop()
    if (!name || await hasSaved(name)) continue
    const body = await get(asset)
    if (body) saveBuffer(name, body)
  }

  async function hasSaved() { return false } // saveBuffer 内部已去重，这里不再判断
}
