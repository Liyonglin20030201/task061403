const path = require('path')
const fs = require('fs')
const { app } = require('electron')
const db = require('../db')

function getBackupDir() {
  const backupPath = app
    ? path.join(app.getPath('userData'), 'backups')
    : path.join(__dirname, '../../../data/backups')
  if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(backupPath, { recursive: true })
  }
  return backupPath
}

async function create(userId) {
  const conn = db.getConnection()
  const backupDir = getBackupDir()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupFile = path.join(backupDir, `backup_${timestamp}.db`)

  await db.backup(backupFile)

  const stats = fs.statSync(backupFile)
  const { count } = conn.prepare('SELECT COUNT(*) as count FROM papers WHERE user_id = ?').get(userId)

  const crypto = require('crypto')
  const fileBuffer = fs.readFileSync(backupFile)
  const checksum = crypto.createHash('md5').update(fileBuffer).digest('hex')

  const result = conn.prepare(`
    INSERT INTO backups (user_id, backup_type, file_path, file_size, paper_count, checksum)
    VALUES (?, 'full', ?, ?, ?, ?)
  `).run(userId, backupFile, stats.size, count, checksum)

  require('./sync-log').log(conn, userId, 'backup', 'backups', result.lastInsertRowid, {
    type: 'full',
    paperCount: count
  })

  return {
    id: result.lastInsertRowid,
    filePath: backupFile,
    fileSize: stats.size,
    paperCount: count,
    checksum
  }
}

async function restore(backupId) {
  const conn = db.getConnection()
  const backupRecord = conn.prepare('SELECT * FROM backups WHERE id = ?').get(backupId)
  if (!backupRecord) throw new Error('备份记录不存在')
  if (!fs.existsSync(backupRecord.file_path)) throw new Error('备份文件不存在')

  const crypto = require('crypto')
  const fileBuffer = fs.readFileSync(backupRecord.file_path)
  const checksum = crypto.createHash('md5').update(fileBuffer).digest('hex')

  if (checksum !== backupRecord.checksum) {
    throw new Error('备份文件校验失败，文件可能已损坏')
  }

  const dbPath = db.getDbPath()
  db.close()

  const restoreTimestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const preRestoreBackup = path.join(getBackupDir(), `pre_restore_${restoreTimestamp}.db`)
  fs.copyFileSync(dbPath, preRestoreBackup)

  fs.copyFileSync(backupRecord.file_path, dbPath)
  db.initialize()
}

function cleanOldBackups(maxKeep = 10) {
  const conn = db.getConnection()
  const backups = conn.prepare(
    'SELECT * FROM backups ORDER BY created_at DESC'
  ).all()

  if (backups.length > maxKeep) {
    const toDelete = backups.slice(maxKeep)
    for (const b of toDelete) {
      if (fs.existsSync(b.file_path)) {
        fs.unlinkSync(b.file_path)
      }
      conn.prepare('DELETE FROM backups WHERE id = ?').run(b.id)
    }
  }
}

module.exports = { create, restore, cleanOldBackups, getBackupDir }
