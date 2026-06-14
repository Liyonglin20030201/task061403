const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const chokidar = require('chokidar')
const syncLog = require('./sync-log')

let watcher = null
let syncInterval = null
let status = 'idle'

function getConfig(conn, userId) {
  return conn.prepare('SELECT * FROM sync_config WHERE user_id = ? AND enabled = 1').get(userId)
}

function saveConfig(conn, userId, config) {
  const existing = conn.prepare('SELECT id FROM sync_config WHERE user_id = ?').get(userId)
  if (existing) {
    conn.prepare(`
      UPDATE sync_config SET sync_folder_path = ?, provider = ?, enabled = ?, sync_interval_seconds = ?, last_sync_at = datetime('now')
      WHERE user_id = ?
    `).run(config.syncFolderPath, config.provider || 'custom', config.enabled ? 1 : 0, config.syncInterval || 300, userId)
  } else {
    conn.prepare(`
      INSERT INTO sync_config (user_id, sync_folder_path, provider, enabled, sync_interval_seconds)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, config.syncFolderPath, config.provider || 'custom', config.enabled ? 1 : 0, config.syncInterval || 300)
  }
}

function initializeSyncFolder(syncFolderPath) {
  const dirs = ['changes', 'papers']
  for (const dir of dirs) {
    const fullPath = path.join(syncFolderPath, dir)
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true })
    }
  }
  const manifestPath = path.join(syncFolderPath, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    fs.writeFileSync(manifestPath, JSON.stringify({ version: 1, papers: [], lastSync: null }), 'utf-8')
  }
}

function start(conn, userId, papersStoragePath) {
  const config = getConfig(conn, userId)
  if (!config) return { success: false, error: '未配置同步目录' }

  if (!fs.existsSync(config.sync_folder_path)) {
    return { success: false, error: '同步目录不存在' }
  }

  initializeSyncFolder(config.sync_folder_path)
  status = 'watching'

  watcher = chokidar.watch(path.join(config.sync_folder_path, 'changes'), {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 200 }
  })

  watcher.on('add', (filePath) => {
    if (filePath.endsWith('.json')) {
      importChange(conn, userId, filePath, papersStoragePath, config.sync_folder_path)
    }
  })

  syncInterval = setInterval(() => {
    processQueue(conn, userId, papersStoragePath, config.sync_folder_path)
  }, (config.sync_interval_seconds || 300) * 1000)

  return { success: true }
}

function stop() {
  if (watcher) {
    watcher.close()
    watcher = null
  }
  if (syncInterval) {
    clearInterval(syncInterval)
    syncInterval = null
  }
  status = 'idle'
}

function getStatus(conn, userId) {
  const config = getConfig(conn, userId)
  const queueCount = conn.prepare(
    "SELECT COUNT(*) as count FROM sync_queue WHERE user_id = ? AND status = 'pending'"
  ).get(userId)

  return {
    status,
    configured: !!config,
    syncFolder: config ? config.sync_folder_path : null,
    provider: config ? config.provider : null,
    lastSync: config ? config.last_sync_at : null,
    pendingCount: queueCount ? queueCount.count : 0
  }
}

function enqueue(conn, userId, operation, targetTable, targetId, payload) {
  conn.prepare(`
    INSERT INTO sync_queue (user_id, operation, target_table, target_id, payload)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, operation, targetTable, targetId, JSON.stringify(payload || {}))
}

function processQueue(conn, userId, papersStoragePath, syncFolderPath) {
  const pending = conn.prepare(
    "SELECT * FROM sync_queue WHERE user_id = ? AND status = 'pending' ORDER BY created_at LIMIT 50"
  ).all(userId)

  if (pending.length === 0) return

  status = 'syncing'
  const deviceId = syncLog.getDeviceId()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const changePath = path.join(syncFolderPath, 'changes', `${deviceId}_${timestamp}.json`)

  const changes = []

  const process = conn.transaction(() => {
    for (const item of pending) {
      try {
        if (item.operation === 'create' && item.target_table === 'papers') {
          const payload = JSON.parse(item.payload || '{}')
          if (payload.file_path) {
            const src = path.join(papersStoragePath, payload.file_path)
            const dest = path.join(syncFolderPath, 'papers', payload.file_path)
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, dest)
            }
          }
        }

        changes.push({
          operation: item.operation,
          table: item.target_table,
          targetId: item.target_id,
          payload: JSON.parse(item.payload || '{}'),
          deviceId,
          timestamp: item.created_at
        })

        conn.prepare(
          "UPDATE sync_queue SET status = 'completed', processed_at = datetime('now') WHERE id = ?"
        ).run(item.id)
      } catch (err) {
        const retries = (item.retry_count || 0) + 1
        if (retries >= 3) {
          conn.prepare("UPDATE sync_queue SET status = 'failed', retry_count = ? WHERE id = ?").run(retries, item.id)
        } else {
          conn.prepare("UPDATE sync_queue SET retry_count = ? WHERE id = ?").run(retries, item.id)
        }
      }
    }
  })

  process()

  if (changes.length > 0) {
    fs.writeFileSync(changePath, JSON.stringify({ deviceId, changes }, null, 2), 'utf-8')
    updateManifest(conn, userId, syncFolderPath)
  }

  conn.prepare("UPDATE sync_config SET last_sync_at = datetime('now') WHERE user_id = ?").run(userId)
  status = 'watching'
}

function importChange(conn, userId, changePath, papersStoragePath, syncFolderPath) {
  try {
    const content = JSON.parse(fs.readFileSync(changePath, 'utf-8'))
    const localDeviceId = syncLog.getDeviceId()

    if (content.deviceId === localDeviceId) return

    status = 'syncing'

    for (const change of content.changes) {
      if (change.table === 'papers') {
        if (change.operation === 'create') {
          const payload = change.payload
          const existing = conn.prepare('SELECT id FROM papers WHERE file_hash = ?').get(payload.file_hash)
          if (existing) {
            syncLog.log(conn, userId, 'conflict', 'papers', existing.id, { reason: 'duplicate_from_remote', remoteDevice: content.deviceId })
            continue
          }

          if (payload.file_path) {
            const src = path.join(syncFolderPath, 'papers', payload.file_path)
            const dest = path.join(papersStoragePath, payload.file_path)
            if (fs.existsSync(src) && !fs.existsSync(dest)) {
              fs.copyFileSync(src, dest)
            }
          }

          conn.prepare(`
            INSERT INTO papers (user_id, title, authors, year, doi, file_path, file_name, file_size, file_hash, page_count, parse_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(userId, payload.title, payload.authors, payload.year, payload.doi,
            payload.file_path, payload.file_name, payload.file_size, payload.file_hash,
            payload.page_count, payload.parse_status || 'pending')

          syncLog.log(conn, userId, 'import', 'papers', null, { source: 'sync', device: content.deviceId })
        } else if (change.operation === 'update') {
          syncLog.log(conn, userId, 'update', change.table, change.targetId, { source: 'sync', device: content.deviceId })
        } else if (change.operation === 'delete') {
          syncLog.log(conn, userId, 'delete', change.table, change.targetId, { source: 'sync', device: content.deviceId })
        }
      }
    }

    status = 'watching'
  } catch (err) {
    console.error('Import change failed:', err.message)
    status = 'error'
  }
}

function updateManifest(conn, userId, syncFolderPath) {
  const papers = conn.prepare(
    'SELECT id, title, file_hash, file_path, updated_at FROM papers WHERE user_id = ?'
  ).all(userId)

  const manifest = {
    version: 1,
    deviceId: syncLog.getDeviceId(),
    lastSync: new Date().toISOString(),
    papers: papers.map(p => ({
      id: p.id,
      title: p.title,
      fileHash: p.file_hash,
      filePath: p.file_path,
      updatedAt: p.updated_at
    }))
  }

  fs.writeFileSync(path.join(syncFolderPath, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8')
}

function triggerSync(conn, userId, papersStoragePath) {
  const config = getConfig(conn, userId)
  if (!config) return { success: false, error: '未配置同步' }
  processQueue(conn, userId, papersStoragePath, config.sync_folder_path)
  return { success: true }
}

function getQueue(conn, userId) {
  return conn.prepare(
    'SELECT * FROM sync_queue WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
  ).all(userId)
}

module.exports = { getConfig, saveConfig, start, stop, getStatus, enqueue, processQueue, triggerSync, getQueue }
