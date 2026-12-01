// Electron 主进程：内嵌 preview 服务 → 一个窗口显示克隆站点预览页
//
// 参考 PiBot apps/desktop 的做法（main 里 dev 用 loadURL、prod 用 loadFile），
// 差异：我们不需要 Vite 打包 renderer，页面本身就是 preview/ 下的静态资源，
// 由 preview/serve.mjs 提供服务（这样 /api/site/status、/api/site/start 等接口照常可用）。
import { app, BrowserWindow, dialog, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

let server = null // { url, port, close }

// 找到仓库根：需要同时有 preview/serve.mjs 与 workspace/
// 打包后（resources/preview 随包附带）工作区归档不在包内，此时要求 WEBBUILD_KB_ROOT 指向克隆仓库。
const CONFIG_FILE = () => join(app.getPath('userData'), 'webbuild-root.json')
const readSavedRoot = () => {
  try { return JSON.parse(readFileSync(CONFIG_FILE(), 'utf8')).root || null } catch { return null }
}
const saveRoot = root => {
  try { mkdirSync(app.getPath('userData'), { recursive: true }); writeFileSync(CONFIG_FILE(), JSON.stringify({ root }, null, 2)) } catch {}
}
const isRepo = c => { try { return !!c && existsSync(join(c, 'preview', 'serve.mjs')) && existsSync(join(c, 'workspace')) } catch { return false } }

function findRepoRoot() {
  const saved = readSavedRoot()
  if (isRepo(saved)) return saved
  const candidates = []
  if (process.env.WEBBUILD_KB_ROOT) candidates.push(process.env.WEBBUILD_KB_ROOT)
  candidates.push(process.cwd())
  // 开发态：desktop/ 的上一级就是仓库根
  candidates.push(resolve(HERE, '..'))
  // 打包态：exe 同级的上级目录里找（便携版常见布局）
  candidates.push(resolve(dirname(app.getPath('exe')), '..'))
  for (const c of candidates) if (isRepo(c)) return c
  return null
}

// 打包态找不到仓库时：让用户选一次目录（归档体积大，不打进安装包）
async function askForRepoRoot() {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '选择 webbuild-kb 克隆仓库目录（含 workspace/ 与 preview/）',
    properties: ['openDirectory']
  })
  if (canceled || !filePaths || !filePaths[0]) return null
  const picked = filePaths[0]
  if (!isRepo(picked)) {
    await dialog.showMessageBox({ type: 'error', message: '该目录不是有效仓库', detail: '需要同时存在 preview/serve.mjs 与 workspace/ 目录。' })
    return null
  }
  saveRoot(picked)
  return picked
}

// preview 服务本体：优先用仓库里的（跟随源码更新），否则用随包附带的
function resolveServeModule(root) {
  const inRepo = root && join(root, 'preview', 'serve.mjs')
  if (inRepo && existsSync(inRepo)) return pathToFileURL(inRepo).href
  const bundled = join(process.resourcesPath || '', 'preview', 'serve.mjs')
  if (existsSync(bundled)) return pathToFileURL(bundled).href
  return null
}

async function startPreview(root) {
  const spec = resolveServeModule(root)
  if (!spec) throw new Error('找不到 preview/serve.mjs（仓库或安装包都不完整）')
  const mod = await import(spec)
  // 8900 起，占用则顺延
  for (let port = 8900; port < 8920; port++) {
    try {
      const s = await mod.startServer({ port })
      return s
    } catch (e) {
      if (!/EADDRINUSE/.test(String(e && e.code ? e.code : e))) throw e
    }
  }
  throw new Error('8900-8919 端口都被占用，无法启动预览服务')
}

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: '克隆站点预览',
    backgroundColor: '#f6f5f2',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(HERE, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // 站内链接（预览页自身）在应用内导航；其余一律交给系统浏览器
  // —— 克隆站点是 https://<site>.localhost，证书由 portless 装进系统信任库，系统浏览器能开
  const ownOrigin = new URL(url).origin
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith(ownOrigin)) return { action: 'allow' }
    shell.openExternal(target).catch(() => {})
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, target) => {
    if (target.startsWith(ownOrigin)) return
    event.preventDefault()
    shell.openExternal(target).catch(() => {})
  })

  win.loadURL(url)
  return win
}

function showFatal(message) {
  const html = `<html><body style="font:15px/1.7 system-ui;padding:40px;background:#f6f5f2;color:#1c1b19">
    <h2 style="margin:0 0 12px">无法启动预览</h2>
    <p style="white-space:pre-wrap">${String(message).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</p>
    <hr style="border:none;border-top:1px solid #e4e1da;margin:20px 0">
    <p>打包版需要指向克隆仓库（含 <code>workspace/</code> 归档）：设置环境变量
      <code>WEBBUILD_KB_ROOT</code> 为仓库路径，或把应用放在仓库同级目录。</p>
  </body></html>`
  const win = new BrowserWindow({ width: 780, height: 520, title: '克隆站点预览', autoHideMenuBar: true })
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
}

app.whenReady().then(async () => {
  let root = findRepoRoot()
  if (!root && app.isPackaged) root = await askForRepoRoot()
  try {
    server = await startPreview(root)
    createWindow(server.url)
  } catch (e) {
    showFatal(String(e && e.message ? e.message : e))
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && server) createWindow(server.url)
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', async () => {
  if (server) { try { await server.close() } catch {} ; server = null }
})
