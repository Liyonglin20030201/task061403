const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const db = require('./db')

let mainWindow = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: '科研资料管理器',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  db.initialize()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  db.close()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

function registerIpcHandlers() {
  require('./ipc/auth')
  require('./ipc/papers')
  require('./ipc/tags')
  require('./ipc/notes')
  require('./ipc/search')
  require('./ipc/sync')
  require('./ipc/citation')
  require('./ipc/reading-progress')
  require('./ipc/recommendation')
  require('./ipc/folder-sync')
}

module.exports = { mainWindow }
