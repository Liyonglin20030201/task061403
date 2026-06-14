const { ipcMain } = require('electron')
const db = require('../db')
const backup = require('../services/backup')
const recycleBin = require('../services/recycle-bin')
const syncLog = require('../services/sync-log')

// 应用启动时修复历史 action 为空的日志记录
try {
  const conn = db.getConnection()
  const fixed = syncLog.fixEmptyActions(conn)
  if (fixed > 0) {
    console.log(`sync_log: 修复了 ${fixed} 条 action 为空的历史记录`)
  }
} catch (e) {
  // 初始化阶段容错，不阻塞启动
}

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

// 冲突列表：返回所有未解决的冲突，按 target 分组便于前端展示选择
ipcMain.handle('sync:list-conflicts', async () => {
  const conn = db.getConnection()
  const conflicts = syncLog.listConflicts(conn, 1)

  // 按 target_table + target_id 分组
  const grouped = {}
  for (const c of conflicts) {
    const key = `${c.target_table}:${c.target_id}`
    if (!grouped[key]) {
      grouped[key] = { targetTable: c.target_table, targetId: c.target_id, entries: [] }
    }
    grouped[key].entries.push(c)
  }

  return { success: true, conflicts: Object.values(grouped) }
})

// 解决冲突：前端传入冲突日志 ID 列表和用户选择（keep_local / keep_remote）
ipcMain.handle('sync:resolve-conflict', async (event, conflictLogIds, resolution) => {
  const conn = db.getConnection()

  if (!conflictLogIds || conflictLogIds.length === 0) {
    return { success: false, error: '未指定冲突记录' }
  }
  if (!resolution || !['keep_local', 'keep_remote'].includes(resolution)) {
    return { success: false, error: '无效的解决方式，需为 keep_local 或 keep_remote' }
  }

  try {
    syncLog.resolveConflict(conn, conflictLogIds, resolution)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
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
