function updatePageStatus(conn, paperId, userId, pageNumber, status, timeSpent = 0) {
  conn.prepare(`
    INSERT INTO reading_progress (paper_id, user_id, page_number, status, time_spent_seconds, last_read_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(paper_id, user_id, page_number) DO UPDATE SET
      status = excluded.status,
      time_spent_seconds = time_spent_seconds + excluded.time_spent_seconds,
      last_read_at = excluded.last_read_at
  `).run(paperId, userId, pageNumber, status, timeSpent)
}

function batchUpdatePages(conn, paperId, userId, pages) {
  const update = conn.transaction(() => {
    for (const { pageNumber, status, timeSpent } of pages) {
      updatePageStatus(conn, paperId, userId, pageNumber, status, timeSpent || 0)
    }
  })
  update()
}

function getProgress(conn, paperId, userId) {
  const rows = conn.prepare(
    'SELECT page_number, status, time_spent_seconds, last_read_at FROM reading_progress WHERE paper_id = ? AND user_id = ? ORDER BY page_number'
  ).all(paperId, userId)

  const paper = conn.prepare('SELECT page_count FROM papers WHERE id = ?').get(paperId)
  const totalPages = paper ? (paper.page_count || 0) : 0

  const readCount = rows.filter(r => r.status === 'read').length
  const readingCount = rows.filter(r => r.status === 'reading').length
  const totalTime = rows.reduce((sum, r) => sum + (r.time_spent_seconds || 0), 0)

  return {
    pages: rows,
    totalPages,
    readCount,
    readingCount,
    unreadCount: Math.max(0, totalPages - readCount - readingCount),
    totalTimeSeconds: totalTime,
    percentage: totalPages > 0 ? Math.round((readCount / totalPages) * 100) : 0
  }
}

function startSession(conn, paperId, userId) {
  const result = conn.prepare(
    `INSERT INTO reading_sessions (paper_id, user_id, start_time) VALUES (?, ?, datetime('now'))`
  ).run(paperId, userId)
  return result.lastInsertRowid
}

function endSession(conn, sessionId, pagesRead) {
  conn.prepare(
    `UPDATE reading_sessions SET end_time = datetime('now'), pages_read = ? WHERE id = ?`
  ).run(pagesRead || 0, sessionId)
}

function getStatistics(conn, userId, dateRange = {}) {
  const { startDate, endDate } = dateRange
  let dateFilter = ''
  const params = [userId]

  if (startDate && endDate) {
    dateFilter = ' AND start_time BETWEEN ? AND ?'
    params.push(startDate, endDate)
  } else if (startDate) {
    dateFilter = ' AND start_time >= ?'
    params.push(startDate)
  }

  const sessions = conn.prepare(
    `SELECT * FROM reading_sessions WHERE user_id = ?${dateFilter} ORDER BY start_time DESC`
  ).all(...params)

  const totalSessions = sessions.length
  const totalPagesRead = sessions.reduce((sum, s) => sum + (s.pages_read || 0), 0)

  let totalTimeSeconds = 0
  for (const s of sessions) {
    if (s.start_time && s.end_time) {
      const start = new Date(s.start_time).getTime()
      const end = new Date(s.end_time).getTime()
      totalTimeSeconds += Math.max(0, (end - start) / 1000)
    }
  }

  const uniquePapers = new Set(sessions.map(s => s.paper_id)).size

  const dailyStats = {}
  for (const s of sessions) {
    const day = s.start_time ? s.start_time.split('T')[0].split(' ')[0] : null
    if (day) {
      if (!dailyStats[day]) dailyStats[day] = { sessions: 0, pages: 0, seconds: 0 }
      dailyStats[day].sessions++
      dailyStats[day].pages += s.pages_read || 0
      if (s.start_time && s.end_time) {
        dailyStats[day].seconds += Math.max(0, (new Date(s.end_time) - new Date(s.start_time)) / 1000)
      }
    }
  }

  return {
    totalSessions,
    totalPagesRead,
    totalTimeSeconds: Math.round(totalTimeSeconds),
    uniquePapers,
    dailyStats
  }
}

function getWeeklyReport(conn, userId) {
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const startDate = weekAgo.toISOString().split('T')[0]
  const endDate = now.toISOString().split('T')[0]

  const stats = getStatistics(conn, userId, { startDate, endDate })

  const completedPapers = conn.prepare(`
    SELECT p.id, p.title, p.page_count FROM papers p
    WHERE p.user_id = ? AND p.id IN (
      SELECT paper_id FROM reading_progress
      WHERE user_id = ? AND status = 'read'
      GROUP BY paper_id
      HAVING COUNT(*) = (SELECT page_count FROM papers WHERE id = paper_id AND page_count > 0)
    )
  `).all(userId, userId)

  return { ...stats, completedPapers, startDate, endDate }
}

module.exports = { updatePageStatus, batchUpdatePages, getProgress, startSession, endSession, getStatistics, getWeeklyReport }
