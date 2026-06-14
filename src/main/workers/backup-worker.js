const { parentPort } = require('worker_threads')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

parentPort.on('message', async (msg) => {
  if (msg.type === 'create-backup') {
    await createBackup(msg.dbPath, msg.backupDir, msg.userId)
  }
  if (msg.type === 'clean-recycle') {
    await cleanRecycleBin(msg.dbPath)
  }
})

async function createBackup(dbPath, backupDir, userId) {
  const Database = require('better-sqlite3')

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupFile = path.join(backupDir, `backup_${timestamp}.db`)

  const srcDb = new Database(dbPath, { readonly: true })
  await srcDb.backup(backupFile)
  srcDb.close()

  const stats = fs.statSync(backupFile)
  const fileBuffer = fs.readFileSync(backupFile)
  const checksum = crypto.createHash('md5').update(fileBuffer).digest('hex')

  parentPort.postMessage({
    type: 'backup-done',
    result: {
      filePath: backupFile,
      fileSize: stats.size,
      checksum,
      timestamp
    }
  })
}

async function cleanRecycleBin(dbPath) {
  const Database = require('better-sqlite3')
  const db = new Database(dbPath)

  const expired = db.prepare(
    "SELECT * FROM recycle_bin WHERE expires_at < datetime('now')"
  ).all()

  let cleaned = 0
  for (const item of expired) {
    if (item.file_backup_path && fs.existsSync(item.file_backup_path)) {
      fs.unlinkSync(item.file_backup_path)
    }
    cleaned++
  }

  db.prepare("DELETE FROM recycle_bin WHERE expires_at < datetime('now')").run()
  db.close()

  parentPort.postMessage({ type: 'clean-done', cleaned })
}
