class SearchIndex {
  constructor() {
    this.isReady = false
  }

  initialize(conn) {
    try {
      conn.prepare("SELECT * FROM search_index LIMIT 1").get()
      this.isReady = true
    } catch (err) {
      console.error('Search index check failed, rebuilding...', err.message)
      this.rebuild(conn)
    }
  }

  rebuild(conn) {
    try {
      conn.exec("INSERT INTO search_index(search_index) VALUES('rebuild')")
      this.isReady = true
    } catch (err) {
      console.error('Search index rebuild failed:', err.message)
      this.isReady = false
    }
  }

  search(conn, query, limit = 100) {
    if (!this.isReady) {
      throw new Error('搜索索引未就绪')
    }

    const safeQuery = query.replace(/['"]/g, ' ').trim()
    if (!safeQuery) return []

    return conn.prepare(`
      SELECT p.*, snippet(search_index, 4, '<mark>', '</mark>', '...', 32) as snippet
      FROM search_index si
      INNER JOIN papers p ON p.id = si.rowid
      WHERE search_index MATCH ?
      ORDER BY rank
      LIMIT ?
    `).all(safeQuery, limit)
  }

  addDocument(conn, paperId, title, authors, abstract, fullText) {
    conn.prepare(`
      INSERT OR REPLACE INTO search_index(rowid, paper_id, title, authors, abstract, full_text)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(paperId, paperId, title || '', authors || '', abstract || '', fullText || '')
  }

  removeDocument(conn, paperId) {
    conn.prepare(`
      INSERT INTO search_index(search_index, rowid, paper_id, title, authors, abstract, full_text)
      VALUES ('delete', ?, ?, '', '', '', '')
    `).run(paperId, paperId)
  }
}

module.exports = new SearchIndex()
