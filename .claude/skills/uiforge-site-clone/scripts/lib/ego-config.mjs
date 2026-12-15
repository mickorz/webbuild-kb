// 读取 skill 级配置（../config.json）：ego-lite 并发页面上限等。
// env UIFORGE_MAX_EGO_PAGES 可临时覆盖；缺配置/非法值时回落到 3（保守）。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CONFIG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'config.json')

export function loadConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
  } catch {
    return {}
  }
}

export function maxEgoPages() {
  const raw = process.env.UIFORGE_MAX_EGO_PAGES ?? loadConfig().maxConcurrentEgoPages
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return 3
  return Math.min(16, Math.floor(n))
}

export function cleanupEnabled() {
  const cfg = loadConfig()
  return cfg.cleanupEgoSpacesAfterCapture !== false
}
