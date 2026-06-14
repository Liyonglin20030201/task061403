const path = require('path')
const fs = require('fs')
const { app } = require('electron')

function getRecyclePath() {
  const recyclePath = app
    ? path.join(app.getPath('userData'), 'recycle')
    : path.join(__dirname, '../../../data/recycle')
  if (!fs.existsSync(recyclePath)) {
    fs.mkdirSync(recyclePath, { recursive: true })
  }
  return recyclePath
}

function moveTo(conn, tableName, recordId, dataSnapshot, userId) {
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 30)

  let fileBackupPath = null
  if (tableName === 'papers' && dataSnapshot.file_path) {
    const storagePath = app
      ? path.join(app.getPath('userData'), 'papers')
      : path.join(__dirname, '../../../data/papers')
    const srcFile = path.join(storagePath, dataSnapshot.file_path)

    if (fs.existsSync(srcFile)) {
      const recyclePath = getRecyclePath()
      const backupName = `${Date.now()}_${dataSnapshot.file_path}`
      fileBackupPath = path.join(recyclePath, backupName)
      fs.copyFileSync(srcFile, fileBackupPath)
    }
  }

  conn.prepare(`
    INSERT INTO recycle_bin (original_table, original_id, data_snapshot, file_backup_path, deleted_by, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(tableName, recordId, JSON.stringify(dataSnapshot), fileBackupPath, userId, expiresAt.toISOString())
}

function restore(conn, recycleId) {
  const item = conn.prepare('SELECT * FROM recycle_bin WHERE id = ?').get(recycleId)
  if (!item) throw new Error('回收站记录不存在')

  const data = JSON.parse(item.data_snapshot)

  if (item.original_table === 'papers') {
    const columns = Object.keys(data).filter(k => k !== 'id')
    const placeholders = columns.map(() => '?').join(', ')
    const values = columns.map(k => data[k])

    conn.prepare(`INSERT INTO papers (${columns.join(', ')}) VALUES (${placeholders})`).run(...values)

    if (item.file_backup_path && fs.existsSync(item.file_backup_path)) {
      const storagePath = app
        ? path.join(app.getPath('userData'), 'papers')
        : path.join(__dirname, '../../../data/papers')
      const destPath = path.join(storagePath, data.file_path)
      fs.copyFileSync(item.file_backup_path, destPath)
      fs.unlinkSync(item.file_backup_path)
    }
  }

  conn.prepare('DELETE FROM recycle_bin WHERE id = ?').run(recycleId)
}

function cleanExpired(conn) {
  const expired = conn.prepare(
    "SELECT * FROM recycle_bin WHERE expires_at < datetime('now')"
  ).all()

  for (const item of expired) {
    if (item.file_backup_path && fs.existsSync(item.file_backup_path)) {
      fs.unlinkSync(item.file_backup_path)
    }
  }

  conn.prepare("DELETE FROM recycle_bin WHERE expires_at < datetime('now')").run()
  return expired.length
}

module.exports = { moveTo, restore, cleanExpired, getRecyclePath }
