// Unity WebGL 专用采集。
//
// Unity-on-portal 的结构与 Godot 完全不同：
//   1 游戏 iframe（如 unity/unity2020/<slug>.html）只是个**空壳**，HTML 里没有任何构建文件引用；
//   2 真实地址由门户通过 postMessage 注入到 iframe 的 window.config.unityConfig：
//        loaderOptions.unityLoaderUrl / dataUrl / frameworkUrl / codeUrl / wasmUrl / streamingAssetsUrl
//   3 构建产物常在**另一个域**（crazygames：html 在 game-files，Build/* 在 files）；
//   4 文件多为 .br/.gz 压缩体，离线服务必须发对应 Content-Encoding，否则 loader 解不开。
//
// 做法：先从运行时 window.config 读精确 URL，再逐一直连下载；同时挂响应监听兜底（漏掉的文件）。
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** 从运行时 config 里收集构建文件 URL */
export function collectFromConfig(cfg) {
  const urls = []
  const push = v => { if (typeof v === 'string' && v && !urls.includes(v)) urls.push(v) }
  if (!cfg || typeof cfg !== 'object') return urls
  for (const k of ['dataUrl', 'frameworkUrl', 'codeUrl', 'wasmUrl', 'streamingAssetsUrl', 'symbolsUrl']) push(cfg[k])
  if (cfg.loaderOptions && typeof cfg.loaderOptions === 'object') push(cfg.loaderOptions.unityLoaderUrl)
  if (cfg.astcDataUrl) push(cfg.astcDataUrl)
  // 渐进式加载（baseUrl + primaryDataUrls）
  if (Array.isArray(cfg.primaryDataUrls)) for (const u of cfg.primaryDataUrls) push(u)
  if (Array.isArray(cfg.secondaryDataUrls)) for (const u of cfg.secondaryDataUrls) push(u)
  return urls
}

/** 压缩方式（离线必须带 Content-Encoding） */
export function compressionOf(urlPath) {
  if (/\.br(\?|$)/.test(urlPath)) return 'br'
  if (/\.gz(\?|$)/.test(urlPath)) return 'gzip'
  return null
}

export async function capture(ctx) {
  const { page, frame, out, saveBuffer, log, fetchInFrame, fetchDirect, relativePath, baseUrl, cdnHosts } = ctx
  const savedByListener = new Set()

  // 兜底：Unity loader 触发的大文件请求按 CDN 规则落盘（多域已由 relativePath 处理）
  if (!ctx.recorderAttached) page.on('response', async r => {
    try {
      const rel = relativePath(r.url(), { cdnHosts, stripVersion: true , basePath: ctx.basePath })
      if (!rel || ctx.isSaved(rel) || savedByListener.has(rel)) return
      if (r.status() >= 400) return
      if ((r.headers()['content-type'] || '').includes('html')) return
      let body = await r.body().catch(() => null)
      if (!body) body = await fetchInFrame(frame, r.url()).catch(() => null)
      if (!body) return
      savedByListener.add(rel)
      saveBuffer(rel.replace(/^\//, ''), body)
    } catch {}
  })

  // 1) 从运行时配置读精确地址（门户注入的 window.config）
  const cfg = await frame.evaluate(() => {
    const c = window.config
    if (!c) return null
    return { unityConfig: c.unityConfig || null, loaderOptions: c.loaderOptions || null, keys: Object.keys(c) }
  }).catch(() => null)
  const unityCfg = cfg && cfg.unityConfig ? { ...cfg.unityConfig, loaderOptions: cfg.loaderOptions } : null
  const urls = collectFromConfig(unityCfg)
  log('  Unity 运行时配置:', cfg ? 'keys=' + cfg.keys.join(',') : '(未就绪)', '| 构建 URL', urls.length, '个')

  // 2) 逐个下载（先直连：.br/.wasm 动辄十几 MB，iframe base64 太慢）
  const compression = {}
  const okAbs = []            // 成功下载的绝对 URL（用于推导构建目录）
  const failedNames = []      // 失败的 basename（稍后用 buildBase 重试）
  for (const u of urls) {
    let abs
    try { abs = new URL(u, frame.url()).href } catch { continue }
    const rel = relativePath(abs, { cdnHosts, stripVersion: true , basePath: ctx.basePath })
    const name = (rel || '/' + abs.split('/').pop()).replace(/^\//, '')
    if (ctx.isSaved('/' + name)) continue
    let body = null
    for (let attempt = 0; attempt < 3 && !body; attempt++) {
      body = (await fetchDirect(abs)) || (await fetchInFrame(frame, abs))
      if (!body) { log('  重试', name, '第' + (attempt + 1) + '次'); await new Promise(r => setTimeout(r, 1500)) }
    }
    if (!body) { failedNames.push(abs); log('  缺失（取不到）', name); if (process.env.DEBUG_UNITY) console.log('[unity] failed abs', abs.slice(0, 120)); continue }
    okAbs.push(abs)
    saveBuffer(name, body)
    const enc = compressionOf(abs)
    if (enc) compression[name] = enc
  }

  // 2.5) 相对路径兜底：配置里的 dataUrl 可能写成 './Build/x'，按 frame URL 解析会指错域。
  // 用「已成功的绝对 URL」推导构建目录，再用它拼回绝对地址重试一次。
  if (failedNames.length && okAbs.length) {
    const buildBase = okAbs.find(x => /\/Build\//.test(x))
      ? okAbs.find(x => /\/Build\//.test(x)).replace(/[^/]*$/, '')
      : null
    if (buildBase) {
      for (const failed of failedNames) {
        const base = failed.split('/').pop()
        const abs = buildBase + base
        const name = (relativePath(abs, { cdnHosts, stripVersion: true, basePath: ctx.basePath }) || '/Build/' + base).replace(/^\//, '')
        if (ctx.isSaved('/' + name)) continue
        if (process.env.DEBUG_UNITY) console.log('[unity] retry', abs.slice(0, 120))
        const body = (await fetchDirect(abs)) || (await fetchInFrame(frame, abs))
        if (!body) { if (process.env.DEBUG_UNITY) console.log('[unity] retry FAILED', abs.slice(0, 120)); continue }
        saveBuffer(name, body)
        const enc = compressionOf(abs)
        if (enc) compression[name] = enc
        log('  相对路径兜底成功:', name)
      }
    }
  }

  // 3) 游戏 html（空壳本身也要落盘，离线启动靠它）
  if (!ctx.isSaved('/index.html')) {
    const html = await fetchInFrame(frame, frame.url(), true).catch(() => null)
    if (html) saveBuffer('index.html', Buffer.from(html))
  }

  // 4) Unity 专用启动壳：空壳靠父页 postMessage 拿配置，且地址必须改成本地路径
  if (unityCfg) {
    const localOf = u => {
      let abs
      try { abs = new URL(u, frame.url()).href } catch { return u }
      const rel = relativePath(abs, { cdnHosts, stripVersion: true , basePath: ctx.basePath })
      return rel ? '.' + rel : u
    }
    // 递归把落在 CDN 域上的字符串换成本地路径（配置层级因模板而异，逐字段匹配不可靠）
    const isRemote = v => typeof v === 'string' && /^https?:\/\//.test(v) && cdnHosts.some(h => v.includes(h))
    const deepLocalize = v => {
      if (Array.isArray(v)) return v.map(deepLocalize)
      if (v && typeof v === 'object') {
        const o = {}
        for (const [k, val] of Object.entries(v)) o[k] = deepLocalize(val)
        return o
      }
      if (isRemote(v)) return localOf(v)
      return v
    }
    // 配置可能分散在 unityConfig 与 loaderOptions（含 loaderOptions.unityConfigOptions）两处，
    // 统一递归处理，避免漏掉某个层级里残留的远端 URL。
    const cfg2 = deepLocalize({ ...unityCfg })
    const loaderOptions = deepLocalize({ ...(cfg && cfg.loaderOptions ? cfg.loaderOptions : {}) })
    // baseUrl 指向远端构建目录的「前缀」（不是文件），直接收敛成相对根
    const fixBase = o => {
      if (!o || typeof o !== 'object') return
      for (const [k, val] of Object.entries(o)) {
        if (k === 'baseUrl' && typeof val === 'string' && /^https?:/.test(val)) o[k] = '.'
        else fixBase(val)
      }
    }
    fixBase(cfg2); fixBase(loaderOptions)

    const payload = JSON.stringify({ type: 'unity2020config', unityConfig: cfg2, loaderOptions, isOfflineGaming: true })
    writeFileSync(join(out, '_local.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${ctx.slug || 'game'}（本地离线版）</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe id="f" src="./index.html" allow="autoplay; fullscreen; gamepad"></iframe>
<script>
// Unity 空壳由父页注入配置：先发 config，等它 ready 再发 loadGame
var FRAME = document.getElementById('f');
var CFG = ${payload};
function send(msg) { try { FRAME.contentWindow.postMessage(msg, '*'); } catch (e) {} }
window.addEventListener('message', function (e) {
  var t = e.data && e.data.type;
  if (t === 'unity2020ready') { send(CFG); setTimeout(function () { send({ type: 'loadGame' }); }, 300); }
  if (t === 'loadProgress' && window.console) { /* 进度可忽略 */ }
});
</script></body></html>
`)
    ctx.launcherWritten = true
    ctx.extraCapture = { ...(ctx.extraCapture || {}), unityConfigLocalized: cfg2 }
    log('  已生成 Unity 启动壳（配置注入本地化）')
  }

  if (Object.keys(compression).length) {
    ctx.extraCapture = { compression }
    log('  Unity 压缩产物:', Object.keys(compression).length, '个（服务端需发 Content-Encoding）')
  }
}
