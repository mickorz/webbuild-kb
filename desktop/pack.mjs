// 离线打包器：不依赖 electron-builder 的联网下载，直接用本地已安装的 Electron 二进制组装
//
// 产物：desktop/dist/WebBuild Preview/  （可直接运行的绿色目录）+ 同名 .zip
// 用法：node desktop/pack.mjs
//
// 布局（Electron 约定可直接识别）：
//   WebBuild Preview/
//   ├── WebBuild Preview.exe      ← 由 electron.exe 改名
//   ├── *.dll / locales / ...      ← Electron 运行时原样复制
//   └── resources/
//       ├── app/                   ← 主进程代码（main.mjs / preload.cjs / package.json）
//       └── preview/               ← 预览页静态资源（index.html / sites.json / daemon.mjs ...）
//
// 归档（workspace/）体积大且属于数据，不打进包内：首次启动时应用会提示选择仓库目录并记住。
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, renameSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')
const DIST = join(HERE, 'dist')
const OUT = join(DIST, 'WebBuild Preview')
const ELECTRON_DIST = join(HERE, 'node_modules', 'electron', 'dist')

if (!existsSync(join(ELECTRON_DIST, 'electron.exe'))) {
  console.error('缺少 Electron 运行时：先执行  cd desktop && npm install --registry=https://registry.npmmirror.com')
  process.exit(1)
}

const pkg = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8'))
console.log('打包 WebBuild Preview v' + pkg.version)

// 1) 复制 Electron 运行时
rmSync(DIST, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const name of readdirSync(ELECTRON_DIST)) {
  if (name === 'resources') continue                    // 单独处理
  if (name === 'electron.exe') continue                 // 改名后放入
  cpSync(join(ELECTRON_DIST, name), join(OUT, name), { recursive: true })
}
cpSync(join(ELECTRON_DIST, 'electron.exe'), join(OUT, 'WebBuild Preview.exe'))

// 2) app 代码
const APP = join(OUT, 'resources', 'app')
mkdirSync(APP, { recursive: true })
for (const f of ['main.mjs', 'preload.cjs']) cpSync(join(HERE, f), join(APP, f))
writeFileSync(join(APP, 'package.json'), JSON.stringify({
  name: 'webbuild-preview-desktop',
  version: pkg.version,
  type: 'module',
  main: 'main.mjs'
}, null, 2) + '\n')

// 3) 预览页静态资源（排除运行态文件）
cpSync(join(REPO, 'preview'), join(OUT, 'resources', 'preview'), {
  recursive: true,
  filter: src => !/[\\/](serve\.log|\.run)([\\/]|$)/.test(src)
})

// 4) 打包成 zip（PowerShell，无额外依赖）
const zip = join(DIST, 'WebBuild-Preview-' + pkg.version + '.zip')
try {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path "${OUT}\\*" -DestinationPath "${zip}" -Force`], { stdio: 'inherit' })
} catch (e) {
  console.warn('zip 打包失败（目录产物仍可用）：' + String(e).slice(0, 120))
}

const size = dir => { let n = 0; for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); n += e.isDirectory() ? size(p) : statSync(p).size } return n }
console.log('\n产物目录: ' + OUT)
console.log('体积: ' + (size(OUT) / 1024 / 1024).toFixed(1) + ' MB')
if (existsSync(zip)) console.log('压缩包: ' + zip)
console.log('\n运行: "' + join(OUT, 'WebBuild Preview.exe') + '"')
console.log('首次启动若找不到仓库，会弹窗让你选择 webbuild-kb 目录（含 workspace/），选择后记住。')
