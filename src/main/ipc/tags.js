const { ipcMain } = require('electron')
const db = require('../db')

ipcMain.handle('tags:create', async (event, data) => {
  const conn = db.getConnection()
  const { name, color = '#409EFF', parentId = null } = data

  try {
    const result = conn.prepare(
      'INSERT INTO tags (user_id, name, color, parent_id) VALUES (?, ?, ?, ?)'
    ).run(1, name, color, parentId)
    return { success: true, id: result.lastInsertRowid }
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return { success: false, error: '标签已存在' }
    }
    throw err
  }
})

ipcMain.handle('tags:list', async () => {
  const conn = db.getConnection()
  const tags = conn.prepare(
    'SELECT t.*, COUNT(pt.paper_id) as paper_count FROM tags t LEFT JOIN paper_tags pt ON t.id = pt.tag_id WHERE t.user_id = ? GROUP BY t.id ORDER BY t.sort_order'
  ).all(1)

  const buildTree = (tags, parentId = null) => {
    return tags
      .filter(t => t.parent_id === parentId)
      .map(t => ({ ...t, children: buildTree(tags, t.id) }))
  }

  return { success: true, tags: buildTree(tags) }
})

ipcMain.handle('tags:attach', async (event, paperId, tagId) => {
  const conn = db.getConnection()
  try {
    conn.prepare('INSERT OR IGNORE INTO paper_tags (paper_id, tag_id) VALUES (?, ?)').run(paperId, tagId)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('tags:detach', async (event, paperId, tagId) => {
  const conn = db.getConnection()
  conn.prepare('DELETE FROM paper_tags WHERE paper_id = ? AND tag_id = ?').run(paperId, tagId)
  return { success: true }
})

ipcMain.handle('tags:delete', async (event, id) => {
  const conn = db.getConnection()
  conn.prepare('DELETE FROM tags WHERE id = ?').run(id)
  return { success: true }
})
