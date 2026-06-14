const os = require('os')
const crypto = require('crypto')

const VALID_ACTIONS = ['import', 'update', 'delete', 'restore', 'backup', 'conflict']

let cachedDeviceId = null

function getDeviceId() {
  if (cachedDeviceId) return cachedDeviceId
  const info = `${os.hostname()}-${os.platform()}-${os.arch()}`
  cachedDeviceId = crypto.createHash('md5').update(info).digest('hex').slice(0, 12)
  return cachedDeviceId
}

/**
 * 写入同步日志。整个操作（冲突检测 + 日志写入）在单一事务中完成，
 * 保证事务顺序一致，不会出现日志错乱。
 */
function log(conn, userId, action, targetTable, targetId, detail = {}) {
  if (!action || !VALID_ACTIONS.includes(action)) {
    throw new Error(`sync_log: action 不合法，收到 "${action}"，允许值: ${VALID_ACTIONS.join(', ')}`)
  }

  const deviceId = getDeviceId()

  const writeLog = conn.transaction(() => {
    // 在写入前先检测是否有来自其他设备的未同步修改（冲突检测）
    const conflicting = conn.prepare(`
      SELECT id, device_id, action, detail, created_at FROM sync_log
      WHERE target_table = ? AND target_id = ? AND user_id = ?
        AND is_synced = 0 AND device_id != ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(targetTable, targetId, userId, deviceId)

    let conflictStatus = 'none'

    if (conflicting.length > 0) {
      conflictStatus = 'detected'
      // 将冲突方的日志也标记为 detected
      const conflictIds = conflicting.map(c => c.id)
      const placeholders = conflictIds.map(() => '?').join(',')
      conn.prepare(
        `UPDATE sync_log SET conflict_status = 'detected' WHERE id IN (${placeholders}) AND conflict_status = 'none'`
      ).run(...conflictIds)
    }

    const result = conn.prepare(`
      INSERT INTO sync_log (user_id, action, target_table, target_id, detail, device_id, conflict_status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, action, targetTable, targetId, JSON.stringify(detail), deviceId, conflictStatus)

    return { logId: result.lastInsertRowid, conflictStatus, conflicting }
  })

  return writeLog()
}

/**
 * 获取当前未解决的冲突列表（带本地和远端的完整数据快照）
 */
function listConflicts(conn, userId) {
  return conn.prepare(`
    SELECT sl.*,
      CASE WHEN sl.device_id = ? THEN 'local' ELSE 'remote' END as source
    FROM sync_log sl
    WHERE sl.user_id = ? AND sl.conflict_status = 'detected'
    ORDER BY sl.target_table, sl.target_id, sl.created_at DESC
  `).all(getDeviceId(), userId)
}

/**
 * 解决冲突：用户选择保留 local 或 remote 版本。
 * resolution: 'keep_local' | 'keep_remote'
 * 如果选择 keep_local，标记远端冲突日志为 resolved 并不执行覆盖；
 * 如果选择 keep_remote，标记本地冲突日志为 resolved。
 * 两种情况下都不删除笔记数据 —— 只标记日志状态。
 * 实际数据取舍由调用方根据 resolution 执行。
 */
function resolveConflict(conn, conflictLogIds, resolution) {
  if (!resolution || !['keep_local', 'keep_remote'].includes(resolution)) {
    throw new Error(`resolution 必须为 keep_local 或 keep_remote，收到 "${resolution}"`)
  }

  const resolve = conn.transaction(() => {
    for (const logId of conflictLogIds) {
      conn.prepare(`
        UPDATE sync_log
        SET conflict_status = 'resolved',
            detail = json_set(COALESCE(detail, '{}'), '$.resolution', ?)
        WHERE id = ?
      `).run(resolution, logId)
    }
  })

  resolve()
}

function markSynced(conn, logIds) {
  if (!logIds || logIds.length === 0) return

  const mark = conn.transaction(() => {
    const placeholders = logIds.map(() => '?').join(',')
    conn.prepare(
      `UPDATE sync_log SET is_synced = 1 WHERE id IN (${placeholders})`
    ).run(...logIds)
  })

  mark()
}

/**
 * 修复历史数据中 action 为空的记录：将其标记为 'update' 并在 detail 中注明修复来源
 */
function fixEmptyActions(conn) {
  const fixed = conn.prepare(`
    UPDATE sync_log
    SET action = 'update',
        detail = json_set(COALESCE(detail, '{}'), '$.auto_fixed', 'action was empty')
    WHERE action IS NULL OR action = ''
  `).run()

  return fixed.changes
}

module.exports = { log, listConflicts, resolveConflict, markSynced, getDeviceId, fixEmptyActions }
