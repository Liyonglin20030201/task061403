function save(conn, data) {
  const { id, paperId, userId, pageNumber, startOffset, endOffset, text, color, note } = data

  if (id) {
    conn.prepare(`
      UPDATE highlights SET text = ?, color = ?, note = ?, start_offset = ?, end_offset = ? WHERE id = ? AND user_id = ?
    `).run(text, color || '#FFEB3B', note || null, startOffset || null, endOffset || null, id, userId || 1)
    return { id }
  }

  const result = conn.prepare(`
    INSERT INTO highlights (paper_id, user_id, page_number, start_offset, end_offset, text, color, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(paperId, userId || 1, pageNumber, startOffset || null, endOffset || null, text, color || '#FFEB3B', note || null)

  return { id: result.lastInsertRowid }
}

function listByPaper(conn, paperId, userId) {
  return conn.prepare(
    'SELECT * FROM highlights WHERE paper_id = ? AND user_id = ? ORDER BY page_number, start_offset'
  ).all(paperId, userId || 1)
}

function listByPage(conn, paperId, userId, pageNumber) {
  return conn.prepare(
    'SELECT * FROM highlights WHERE paper_id = ? AND user_id = ? AND page_number = ? ORDER BY start_offset'
  ).all(paperId, userId || 1, pageNumber)
}

function remove(conn, id, userId) {
  conn.prepare('DELETE FROM highlights WHERE id = ? AND user_id = ?').run(id, userId || 1)
}

function exportAsMarkdown(conn, paperId, userId) {
  const paper = conn.prepare('SELECT title FROM papers WHERE id = ?').get(paperId)
  const highlights = listByPaper(conn, paperId, userId)

  const lines = []
  lines.push(`# ${paper ? paper.title : '未知论文'} - 高亮笔记`)
  lines.push('')

  let currentPage = -1
  for (const h of highlights) {
    if (h.page_number !== currentPage) {
      currentPage = h.page_number
      lines.push(`## 第 ${currentPage} 页`)
      lines.push('')
    }
    lines.push(`> ${h.text}`)
    if (h.note) lines.push(`\n*${h.note}*`)
    lines.push('')
  }

  return lines.join('\n')
}

module.exports = { save, listByPaper, listByPage, remove, exportAsMarkdown }
