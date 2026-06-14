const { ipcMain } = require('electron')
const db = require('../db')
const backup = require('../services/backup')
const recycleBin = require('../services/recycle-bin')
const syncLog = require('../services/sync-log')

ipcMain.handle('sync:backup', async () => {
  try {
    const result = await backup.create(1)
    return { success: true, backup: result }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('sync:restore', async (event, backupId) => {
  try {
    await backup.restore(backupId)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('sync:list-backups', async () => {
  const conn = db.getConnection()
  const backups = conn.prepare(
    'SELECT * FROM backups WHERE user_id = ? ORDER BY created_at DESC'
  ).all(1)
  return { success: true, backups }
})

ipcMain.handle('sync:log', async (event, options = {}) => {
  const conn = db.getConnection()
  const { page = 1, pageSize = 50 } = options
  const offset = (page - 1) * pageSize

  const logs = conn.prepare(
    'SELECT * FROM sync_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(1, pageSize, offset)

  const { total } = conn.prepare('SELECT COUNT(*) as total FROM sync_log WHERE user_id = ?').get(1)

  return { success: true, logs, total, page, pageSize }
})

// Recycle Bin IPC
ipcMain.handle('recycle:list', async () => {
  const conn = db.getConnection()
  const items = conn.prepare(
    'SELECT * FROM recycle_bin WHERE deleted_by = ? ORDER BY deleted_at DESC'
  ).all(1)
  return { success: true, items }
})

ipcMain.handle('recycle:restore', async (event, id) => {
  try {
    recycleBin.restore(db.getConnection(), id)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('recycle:purge', async (event, id) => {
  const conn = db.getConnection()
  conn.prepare('DELETE FROM recycle_bin WHERE id = ?').run(id)
  return { success: true }
})

ipcMain.handle('recycle:empty', async () => {
  const conn = db.getConnection()
  conn.prepare('DELETE FROM recycle_bin WHERE deleted_by = ?').run(1)
  return { success: true }
})
