// 运行时引擎探测：在游戏 iframe 内用几秒钟读出引擎特征，决定走哪条采集路径。
// 与 capture-core 里的 detectEngine()（抓完后按文件做最终判定）互补：
//   - detectEngineAtRuntime：抓之前，决定策略（快）
//   - detectEngine：抓之后，写进 _capture.json 作为事实记录（可复核）
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** 在 iframe 内读取 DOM + 已加载资源名，返回特征文本 */
async function readFrameSignals(frame) {
  return frame.evaluate(() => {
    const html = document.documentElement ? document.documentElement.outerHTML.slice(0, 300000) : ''
    let res = []
    try { res = performance.getEntriesByType('resource').map(e => String(e.name)) } catch {}
    return { html, res }
  }).catch(() => ({ html: '', res: [] }))
}

/**
 * 判定当前游戏 iframe 用什么引擎。
 * @returns {{id:string,name:string,evidence:string[],signals:{files:string[]}}}
 */
export async function detectEngineAtRuntime(frame) {
  const { html, res } = await readFrameSignals(frame)
  const files = res.map(u => { try { return new URL(u).pathname } catch { return u } })
  const lowFiles = files.map(f => f.toLowerCase())
  const hasFile = re => lowFiles.some(f => re.test(f))
  const hasText = re => re.test(html)
  const hit = (id, name, evidence) => ({ id, name, evidence, signals: { files: files.slice(0, 40) } })

  // Godot：index.html 里带 GODOT_CONFIG / .pck 请求，最可靠
  if (/GODOT_CONFIG|"mainPack"|"executable"/.test(html) || hasFile(/\.pck$/)) {
    return hit('godot', 'Godot', ['html:GODOT_CONFIG' + (hasFile(/\.pck$/) ? ', file:*.pck' : '')])
  }
  // Unity WebGL：loader 特征或 .unityweb/.data
  if (/createUnityInstance|unityFramework|UnityLoader/.test(html) || hasFile(/\.unityweb$|(^|\/)build\//)) {
    return hit('unity', 'Unity WebGL', ['html/code:createUnityInstance'])
  }
  // Construct 3
  if (hasFile(/c3runtime\.js$|offline\.json$/) || /c3runtime/.test(html)) return hit('construct', 'Construct 3', ['file:c3runtime.js'])
  // GameMaker
  if (hasFile(/html5game\/|\.html5$/)) return hit('gamemaker', 'GameMaker (HTML5)', ['file:html5game/*'])
  // Cocos
  if (hasFile(/cocos2d-js|cocos\.js/) || /cc\.director|CocosEngine/.test(html)) return hit('cocos', 'Cocos Creator', ['file/code:cocos'])
  // PlayCanvas
  if (/playcanvas/i.test(html) || hasFile(/playcanvas/)) return hit('playcanvas', 'PlayCanvas', ['file/code:playcanvas'])
  // 常见 2D/3D 库
  if (hasFile(/phaser[.-]/) || /Phaser\.AUTO/.test(html)) return hit('phaser', 'Phaser', ['file/code:Phaser'])
  if (hasFile(/pixi[.-]/) || /PIXI\.Application/.test(html)) return hit('pixi', 'PixiJS', ['file/code:PIXI'])
  if (/BABYLON\.|babylon\.js/i.test(html) || hasFile(/babylon[.-]/)) return hit('babylon', 'Babylon.js', ['file/code:BABYLON'])
  if (/THREE\.[A-Z]|WebGLRenderer|three\.module/.test(html)) return hit('three', 'Three.js', ['code:THREE.*'])
  // 兜底
  if (hasFile(/\.wasm$/)) return hit('wasm-unknown', '未知（WASM 引擎）', ['file:*.wasm'])
  if (lowFiles.filter(f => /\.mjs$/.test(f)).length >= 1 && /<canvas|getContext/.test(html)) {
    return hit('canvas-vanilla', '原生 Canvas（无引擎框架）', ['files:*.mjs', 'html:<canvas>'])
  }
  if (/<canvas/i.test(html)) return hit('canvas', '未知（Canvas/WebGL）', ['html:<canvas>'])
  return hit('unknown', '未知', [])
}

/**
 * 抓完之后基于磁盘文件做最终判定（写进 _capture.json，便于事后复核与回归）。
 */
export function detectEngine(out, savedList) {
  const files = savedList.map(p => String(p).replace(/^\//, ''))
  const low = files.map(f => f.toLowerCase())
  const has = re => low.some(f => re.test(f))
  const readText = f => { try { return readFileSync(join(out, f), 'utf8') } catch { return '' } }
  let text = ''
  for (const f of files) if (/\.(html|js)$/i.test(f)) text += readText(f).slice(0, 400000)
  const hit = (id, name, ev) => ({ id, name, evidence: ev })

  if (has(/\.pck$/)) return hit('godot', 'Godot', ['file:*.pck'])
  if (/GodotAudio|godot\.audio|Godot\.runtime/.test(text)) return hit('godot', 'Godot', ['code:Godot runtime api'])
  if (has(/\.unityweb$|(^|\/)build\//)) return hit('unity', 'Unity WebGL', ['file:*.unityweb or Build/'])
  if (/UnityLoader|unityFramework|createUnityInstance/.test(text)) return hit('unity', 'Unity WebGL', ['code:createUnityInstance'])
  if (has(/c3runtime\.js$|offline\.json$/)) return hit('construct', 'Construct 3', ['file:c3runtime.js/offline.json'])
  if (/c3runtime|cr\.createInstance/.test(text)) return hit('construct', 'Construct 3', ['code:c3runtime'])
  if (has(/html5game\/|\.html5$/)) return hit('gamemaker', 'GameMaker (HTML5)', ['file:html5game/*'])
  if (has(/cocos2d-js|cocos\.js/)) return hit('cocos', 'Cocos Creator', ['file:cocos2d-js'])
  if (/cc\.director|CocosEngine/.test(text)) return hit('cocos', 'Cocos Creator', ['code:cc.director'])
  if (/playcanvas/i.test(text) || has(/playcanvas/)) return hit('playcanvas', 'PlayCanvas', ['code/file:playcanvas'])
  if (has(/phaser[.-]/) || /new Phaser\.|Phaser\.AUTO/.test(text)) return hit('phaser', 'Phaser', ['file/code:Phaser'])
  if (has(/pixi[.-]/) || /new PIXI\.|PIXI\.Application/.test(text)) return hit('pixi', 'PixiJS', ['file/code:PIXI'])
  if (/BABYLON\.|babylon\.js/.test(text) || has(/babylon[.-]/)) return hit('babylon', 'Babylon.js', ['code:BABYLON.*'])
  // 压缩后的 bundle 里 THREE 与 WebGLRenderer 往往不相邻，用命名空间使用作为判据
  if (/THREE\.[A-Z]/.test(text) || /WebGLRenderer/.test(text) || /from "three"|three\.module/.test(text)) return hit('three', 'Three.js', ['code:THREE.* / WebGLRenderer'])
  if (has(/\.wasm$/)) return hit('wasm-unknown', '未知（WASM 引擎）', ['file:*.wasm'])
  // 原生实现：多个 ES module + canvas 用法，且前面没命中任何框架
  if (low.filter(f => /\.mjs$/.test(f)).length >= 2 && /<canvas|getContext|requestAnimationFrame/.test(text)) {
    return hit('canvas-vanilla', '原生 Canvas（无引擎框架）', ['files:*.mjs', 'code:<canvas/getContext>'])
  }
  if (/<canvas/i.test(text)) return hit('canvas', '未知（Canvas/WebGL）', ['code:<canvas>'])
  return hit('unknown', '未知', [])
}
