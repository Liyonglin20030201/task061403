const { ipcMain, dialog, app } = require('electron')
const path = require('path')
const db = require('../db')
const folderSync = require('../services/folder-sync')

function getPapersStoragePath() {
  return path.join(app.getPath('userData'), 'papers')
}

ipcMain.handle('folder-sync:configure', async (event, config) => {
  const conn = db.getConnection()
  folderSync.saveConfig(conn, 1, config)
  return { success: true }
})

ipcMain.handle('folder-sync:get-config', async (event) => {
  const conn = db.getConnection()
  const config = folderSync.getConfig(conn, 1)
  return { success: true, config }
})

ipcMain.handle('folder-sync:select-folder', async (event) => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '选择同步文件夹',
    properties: ['openDirectory', 'createDirectory']
  })
  if (canceled || filePaths.length === 0) return { success: false, error: '已取消' }
  return { success: true, folderPath: filePaths[0] }
})

ipcMain.handle('folder-sync:start', async (event) => {
  const conn = db.getConnection()
  const result = folderSync.start(conn, 1, getPapersStoragePath())
  return result
})

ipcMain.handle('folder-sync:stop', async (event) => {
  folderSync.stop()
  return { success: true }
})

ipcMain.handle('folder-sync:trigger', async (event) => {
  const conn = db.getConnection()
  return folderSync.triggerSync(conn, 1, getPapersStoragePath())
})

ipcMain.handle('folder-sync:status', async (event) => {
  const conn = db.getConnection()
  const syncStatus = folderSync.getStatus(conn, 1)
  return { success: true, ...syncStatus }
})

ipcMain.handle('folder-sync:queue', async (event) => {
  const conn = db.getConnection()
  const queue = folderSync.getQueue(conn, 1)
  return { success: true, queue }
})
