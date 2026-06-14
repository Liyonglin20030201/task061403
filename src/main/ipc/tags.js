const { ipcMain } = require('electron')
const db = require('../db')
const syncLog = require('../services/sync-log')

ipcMain.handle('tags:create', async (event, data) => {
  const conn = db.getConnection()
  const { name, color = '#409EFF', parentId = null } = data

  if (!name || !name.trim()) {
    return { success: false, error: '标签名称不能为空' }
  }

  try {
    const result = conn.prepare(
      'INSERT INTO tags (user_id, name, color, parent_id) VALUES (?, ?, ?, ?)'
    ).run(1, name.trim(), color, parentId)

    syncLog.log(conn, 1, 'update', 'tags', result.lastInsertRowid, { action: 'create', name })

    return { success: true, id: result.lastInsertRowid }
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return { success: false, error: '同级下标签名已存在' }
    }
    return { success: false, error: err.message }
  }
})

ipcMain.handle('tags:list', async () => {
  const conn = db.getConnection()
  const tags = conn.prepare(
    'SELECT t.id, t.user_id, t.name, t.color, t.parent_id, t.sort_order, t.created_at, COALESCE(COUNT(pt.paper_id), 0) as paper_count FROM tags t LEFT JOIN paper_tags pt ON t.id = pt.tag_id WHERE t.user_id = ? GROUP BY t.id ORDER BY t.sort_order, t.created_at'
  ).all(1)

  const buildTree = (items, parentId = null) => {
    return items
      .filter(t => t.parent_id === parentId)
      .map(t => ({ ...t, children: buildTree(items, t.id) }))
  }

  return { success: true, tags: buildTree(tags), flatTags: tags }
})

ipcMain.handle('tags:attach', async (event, paperId, tagId) => {
  const conn = db.getConnection()

  const paper = conn.prepare('SELECT id FROM papers WHERE id = ?').get(paperId)
  if (!paper) return { success: false, error: '论文不存在' }

  const tag = conn.prepare('SELECT id FROM tags WHERE id = ?').get(tagId)
  if (!tag) return { success: false, error: '标签不存在' }

  const existing = conn.prepare(
    'SELECT 1 FROM paper_tags WHERE paper_id = ? AND tag_id = ?'
  ).get(paperId, tagId)

  if (existing) return { success: true, alreadyAttached: true }

  conn.prepare('INSERT INTO paper_tags (paper_id, tag_id) VALUES (?, ?)').run(paperId, tagId)
  syncLog.log(conn, 1, 'update', 'paper_tags', paperId, { action: 'attach', tagId })

  return { success: true }
})

ipcMain.handle('tags:detach', async (event, paperId, tagId) => {
  const conn = db.getConnection()
  const result = conn.prepare('DELETE FROM paper_tags WHERE paper_id = ? AND tag_id = ?').run(paperId, tagId)

  if (result.changes === 0) {
    return { success: false, error: '该标签未关联此论文' }
  }

  syncLog.log(conn, 1, 'update', 'paper_tags', paperId, { action: 'detach', tagId })
  return { success: true }
})

ipcMain.handle('tags:delete', async (event, id) => {
  const conn = db.getConnection()

  const tag = conn.prepare('SELECT * FROM tags WHERE id = ?').get(id)
  if (!tag) return { success: false, error: '标签不存在' }

  const deleteRecursive = conn.transaction((tagId) => {
    const children = conn.prepare('SELECT id FROM tags WHERE parent_id = ?').all(tagId)
    for (const child of children) {
      deleteRecursive(child.id)
    }
    conn.prepare('DELETE FROM paper_tags WHERE tag_id = ?').run(tagId)
    conn.prepare('DELETE FROM tags WHERE id = ?').run(tagId)
  })

  deleteRecursive(id)
  syncLog.log(conn, 1, 'delete', 'tags', id, { name: tag.name })

  return { success: true }
})

ipcMain.handle('tags:update', async (event, id, data) => {
  const conn = db.getConnection()
  const { name, color, parentId, sortOrder } = data
  const fields = []
  const values = []

  if (name !== undefined) { fields.push('name = ?'); values.push(name.trim()) }
  if (color !== undefined) { fields.push('color = ?'); values.push(color) }
  if (parentId !== undefined) { fields.push('parent_id = ?'); values.push(parentId) }
  if (sortOrder !== undefined) { fields.push('sort_order = ?'); values.push(sortOrder) }

  if (fields.length === 0) return { success: false, error: '无有效字段' }

  values.push(id)
  try {
    conn.prepare(`UPDATE tags SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    return { success: true }
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return { success: false, error: '同级下标签名已存在' }
    }
    return { success: false, error: err.message }
  }
})
