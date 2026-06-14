function log(conn, userId, action, targetTable, targetId, detail = {}) {
  const deviceId = getDeviceId()

  conn.prepare(`
    INSERT INTO sync_log (user_id, action, target_table, target_id, detail, device_id, conflict_status)
    VALUES (?, ?, ?, ?, ?, ?, 'none')
  `).run(userId, action, targetTable, targetId, JSON.stringify(detail), deviceId)
}

function getDeviceId() {
  const os = require('os')
  const crypto = require('crypto')
  const info = `${os.hostname()}-${os.platform()}-${os.arch()}`
  return crypto.createHash('md5').update(info).digest('hex').slice(0, 12)
}

function detectConflicts(conn, userId, targetTable, targetId) {
  const recent = conn.prepare(`
    SELECT * FROM sync_log
    WHERE target_table = ? AND target_id = ? AND user_id = ?
      AND is_synced = 0 AND device_id != ?
    ORDER BY created_at DESC
    LIMIT 5
  `).all(targetTable, targetId, userId, getDeviceId())

  if (recent.length > 0) {
    conn.prepare(`
      UPDATE sync_log SET conflict_status = 'detected'
      WHERE target_table = ? AND target_id = ? AND is_synced = 0
    `).run(targetTable, targetId)

    return { hasConflict: true, conflictingLogs: recent }
  }

  return { hasConflict: false }
}

function resolveConflict(conn, logId, resolution) {
  conn.prepare(`
    UPDATE sync_log SET conflict_status = 'resolved', detail = json_set(detail, '$.resolution', ?)
    WHERE id = ?
  `).run(resolution, logId)
}

function markSynced(conn, logIds) {
  const placeholders = logIds.map(() => '?').join(',')
  conn.prepare(`UPDATE sync_log SET is_synced = 1 WHERE id IN (${placeholders})`).run(...logIds)
}

module.exports = { log, detectConflicts, resolveConflict, markSynced, getDeviceId }
