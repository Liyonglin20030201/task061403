const { ipcMain } = require('electron')
const db = require('../db')
const searchIndex = require('../services/search-index')

ipcMain.handle('search:fulltext', async (event, query) => {
  const conn = db.getConnection()

  if (!query || query.trim().length === 0) {
    return { success: true, results: [] }
  }

  try {
    const results = conn.prepare(`
      SELECT p.*, snippet(search_index, 4, '<mark>', '</mark>', '...', 32) as snippet
      FROM search_index si
      INNER JOIN papers p ON p.id = si.rowid
      WHERE search_index MATCH ?
      ORDER BY rank
      LIMIT 100
    `).all(query)

    return { success: true, results }
  } catch (err) {
    if (err.message.includes('fts5')) {
      return { success: false, error: '搜索索引异常，正在重建...', needRebuild: true }
    }
    return { success: false, error: err.message }
  }
})

ipcMain.handle('search:rebuild-index', async (event) => {
  const conn = db.getConnection()

  try {
    conn.exec("INSERT INTO search_index(search_index) VALUES('rebuild')")

    const papers = conn.prepare('SELECT id, title, authors, abstract FROM papers').all()
    let processed = 0

    for (const paper of papers) {
      conn.prepare(`
        INSERT OR REPLACE INTO search_index(rowid, paper_id, title, authors, abstract, full_text)
        VALUES (?, ?, ?, ?, ?, '')
      `).run(paper.id, paper.id, paper.title, paper.authors, paper.abstract)

      processed++
      if (processed % 10 === 0) {
        event.sender.send('index:progress', { current: processed, total: papers.length })
      }
    }

    return { success: true, count: processed }
  } catch (err) {
    return { success: false, error: err.message }
  }
})
