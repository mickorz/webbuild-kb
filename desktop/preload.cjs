// 预加载脚本：只暴露极少量只读信息，页面本身不需要任何 Node 能力
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('webbuildDesktop', {
  isDesktop: true,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome
  }
})
