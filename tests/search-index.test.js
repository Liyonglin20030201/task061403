const { describe, it, expect, beforeAll, afterAll } = require('vitest')
const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

describe('Search Index', () => {
  let db
  const testDbPath = path.join(__dirname, 'test-search.db')

  beforeAll(() => {
    db = new Database(testDbPath)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')

    db.exec(`
      CREATE TABLE IF NOT EXISTS papers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER DEFAULT 1,
        title TEXT,
        authors TEXT,
        year INTEGER,
        abstract TEXT,
        file_path TEXT DEFAULT 'test.pdf',
        file_name TEXT DEFAULT 'test.pdf',
        file_hash TEXT DEFAULT 'hash',
        parse_status TEXT DEFAULT 'success'
      )
    `)

    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
        paper_id,
        title,
        authors,
        abstract,
        full_text,
        content=papers,
        content_rowid=id
      )
    `)
  })

  afterAll(() => {
    db.close()
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath)
    if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal')
    if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm')
  })

  it('should index and search by title', () => {
    const paper = db.prepare(
      "INSERT INTO papers (title, authors, abstract) VALUES (?, ?, ?)"
    ).run('Deep Learning for Natural Language Processing', '["Yann LeCun"]', 'A survey of deep learning methods')

    db.prepare(
      "INSERT INTO search_index(rowid, paper_id, title, authors, abstract, full_text) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(paper.lastInsertRowid, paper.lastInsertRowid, 'Deep Learning for Natural Language Processing', 'Yann LeCun', 'A survey of deep learning methods', '')

    const results = db.prepare(
      "SELECT * FROM search_index WHERE search_index MATCH ?"
    ).all('deep learning')

    expect(results.length).toBeGreaterThan(0)
  })

  it('should search by author', () => {
    const results = db.prepare(
      "SELECT * FROM search_index WHERE search_index MATCH ?"
    ).all('LeCun')

    expect(results.length).toBeGreaterThan(0)
  })

  it('should return empty for non-matching query', () => {
    const results = db.prepare(
      "SELECT * FROM search_index WHERE search_index MATCH ?"
    ).all('quantum computing blockchain')

    expect(results).toHaveLength(0)
  })

  it('should support Chinese text search', () => {
    const paper = db.prepare(
      "INSERT INTO papers (title, authors, abstract) VALUES (?, ?, ?)"
    ).run('基于深度学习的中文文本分类', '["张三", "李四"]', '本文提出了一种新的中文文本分类方法')

    db.prepare(
      "INSERT INTO search_index(rowid, paper_id, title, authors, abstract, full_text) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(paper.lastInsertRowid, paper.lastInsertRowid, '基于深度学习的中文文本分类', '张三 李四', '本文提出了一种新的中文文本分类方法', '')

    const results = db.prepare(
      "SELECT * FROM search_index WHERE search_index MATCH ?"
    ).all('中文')

    expect(results.length).toBeGreaterThan(0)
  })
})
