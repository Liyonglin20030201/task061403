const { ipcMain } = require('electron')
const db = require('../db')

ipcMain.handle('notes:save', async (event, data) => {
  const conn = db.getConnection()
  const { id, paperId, content, pageNumber, positionX, positionY, highlightText } = data

  if (id) {
    conn.prepare(
      "UPDATE notes SET content = ?, page_number = ?, position_x = ?, position_y = ?, highlight_text = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(content, pageNumber, positionX, positionY, highlightText, id)
    return { success: true, id }
  }

  const result = conn.prepare(
    'INSERT INTO notes (paper_id, user_id, content, page_number, position_x, position_y, highlight_text) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(paperId, 1, content, pageNumber, positionX, positionY, highlightText)

  return { success: true, id: result.lastInsertRowid }
})

ipcMain.handle('notes:list', async (event, paperId) => {
  const conn = db.getConnection()
  const notes = conn.prepare(
    'SELECT * FROM notes WHERE paper_id = ? ORDER BY page_number, created_at'
  ).all(paperId)
  return { success: true, notes }
})

ipcMain.handle('notes:delete', async (event, id) => {
  const conn = db.getConnection()
  conn.prepare('DELETE FROM notes WHERE id = ?').run(id)
  return { success: true }
})
