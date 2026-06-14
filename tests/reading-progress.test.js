const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

const migrations = require('../src/main/db/migrations')
const readingProgress = require('../src/main/services/reading-progress')
const highlights = require('../src/main/services/highlights')

function createTestDb() {
  const db = new Database(':memory:')
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  const schemaPath = path.join(__dirname, '../src/main/db/schema.sql')
  const schema = fs.readFileSync(schemaPath, 'utf-8')
  const statements = schema.split(';').map(s => s.trim()).filter(s => s.length > 0 && !s.startsWith('--'))
  for (const stmt of statements) {
    try { db.exec(stmt + ';') } catch (e) { if (!e.message.includes('already exists')) throw e }
  }
  migrations.run(db)

  db.prepare("INSERT INTO users (username, password_hash, salt) VALUES ('test', 'hash', 'salt')").run()
  db.prepare(`INSERT INTO papers (user_id, title, file_path, file_name, file_hash, page_count)
    VALUES (1, 'Test Paper', 'test.pdf', 'test.pdf', 'abc123', 10)`).run()

  return db
}

describe('Reading Progress Service', () => {
  let db

  beforeEach(() => {
    db = createTestDb()
  })

  describe('updatePageStatus', () => {
    it('should insert new page status', () => {
      readingProgress.updatePageStatus(db, 1, 1, 3, 'reading', 5)
      const row = db.prepare('SELECT * FROM reading_progress WHERE paper_id = 1 AND page_number = 3').get()
      expect(row.status).toBe('reading')
      expect(row.time_spent_seconds).toBe(5)
    })

    it('should accumulate time on update', () => {
      readingProgress.updatePageStatus(db, 1, 1, 3, 'reading', 5)
      readingProgress.updatePageStatus(db, 1, 1, 3, 'reading', 10)
      const row = db.prepare('SELECT * FROM reading_progress WHERE paper_id = 1 AND page_number = 3').get()
      expect(row.time_spent_seconds).toBe(15)
    })

    it('should transition from reading to read', () => {
      readingProgress.updatePageStatus(db, 1, 1, 3, 'reading')
      readingProgress.updatePageStatus(db, 1, 1, 3, 'read')
      const row = db.prepare('SELECT * FROM reading_progress WHERE paper_id = 1 AND page_number = 3').get()
      expect(row.status).toBe('read')
    })
  })

  describe('batchUpdatePages', () => {
    it('should update multiple pages', () => {
      const pages = [
        { pageNumber: 1, status: 'read', timeSpent: 10 },
        { pageNumber: 2, status: 'reading', timeSpent: 5 },
        { pageNumber: 3, status: 'reading', timeSpent: 3 }
      ]
      readingProgress.batchUpdatePages(db, 1, 1, pages)
      const rows = db.prepare('SELECT * FROM reading_progress WHERE paper_id = 1 ORDER BY page_number').all()
      expect(rows).toHaveLength(3)
      expect(rows[0].status).toBe('read')
      expect(rows[1].status).toBe('reading')
    })
  })

  describe('getProgress', () => {
    it('should return progress summary', () => {
      readingProgress.updatePageStatus(db, 1, 1, 1, 'read')
      readingProgress.updatePageStatus(db, 1, 1, 2, 'read')
      readingProgress.updatePageStatus(db, 1, 1, 3, 'reading')

      const progress = readingProgress.getProgress(db, 1, 1)
      expect(progress.readCount).toBe(2)
      expect(progress.readingCount).toBe(1)
      expect(progress.totalPages).toBe(10)
      expect(progress.percentage).toBe(20)
    })

    it('should handle paper with no progress', () => {
      const progress = readingProgress.getProgress(db, 1, 1)
      expect(progress.readCount).toBe(0)
      expect(progress.percentage).toBe(0)
    })
  })

  describe('Sessions', () => {
    it('should start and end a session', () => {
      const sessionId = readingProgress.startSession(db, 1, 1)
      expect(sessionId).toBeGreaterThan(0)

      readingProgress.endSession(db, sessionId, 5)
      const session = db.prepare('SELECT * FROM reading_sessions WHERE id = ?').get(sessionId)
      expect(session.pages_read).toBe(5)
      expect(session.end_time).not.toBeNull()
    })
  })

  describe('Statistics', () => {
    it('should compute aggregate statistics', () => {
      const s1 = readingProgress.startSession(db, 1, 1)
      db.prepare("UPDATE reading_sessions SET start_time = '2024-01-01 10:00:00', end_time = '2024-01-01 11:00:00', pages_read = 10 WHERE id = ?").run(s1)

      const stats = readingProgress.getStatistics(db, 1, {})
      expect(stats.totalSessions).toBe(1)
      expect(stats.totalPagesRead).toBe(10)
      expect(stats.uniquePapers).toBe(1)
    })
  })
})

describe('Highlights Service', () => {
  let db

  beforeEach(() => {
    db = createTestDb()
  })

  it('should save a new highlight', () => {
    const result = highlights.save(db, {
      paperId: 1, userId: 1, pageNumber: 3,
      text: 'important text', color: '#FFEB3B'
    })
    expect(result.id).toBeGreaterThan(0)
  })

  it('should list highlights by paper', () => {
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 1, text: 'text1' })
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 2, text: 'text2' })

    const list = highlights.listByPaper(db, 1, 1)
    expect(list).toHaveLength(2)
  })

  it('should list highlights by page', () => {
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 1, text: 'text1' })
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 2, text: 'text2' })

    const list = highlights.listByPage(db, 1, 1, 1)
    expect(list).toHaveLength(1)
    expect(list[0].text).toBe('text1')
  })

  it('should delete a highlight', () => {
    const { id } = highlights.save(db, { paperId: 1, userId: 1, pageNumber: 1, text: 'text1' })
    highlights.remove(db, id, 1)
    const list = highlights.listByPaper(db, 1, 1)
    expect(list).toHaveLength(0)
  })

  it('should export highlights as markdown', () => {
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 1, text: 'highlight one', note: 'my note' })
    highlights.save(db, { paperId: 1, userId: 1, pageNumber: 2, text: 'highlight two' })

    const md = highlights.exportAsMarkdown(db, 1, 1)
    expect(md).toContain('# Test Paper')
    expect(md).toContain('## 第 1 页')
    expect(md).toContain('> highlight one')
    expect(md).toContain('*my note*')
    expect(md).toContain('## 第 2 页')
  })
})
