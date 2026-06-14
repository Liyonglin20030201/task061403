const { describe, it, expect, beforeAll, afterAll } = require('vitest')
const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

describe('Database', () => {
  let db
  const testDbPath = path.join(__dirname, 'test.db')

  beforeAll(() => {
    db = new Database(testDbPath)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')

    const schema = fs.readFileSync(path.join(__dirname, '../src/main/db/schema.sql'), 'utf-8')
    const statements = schema.split(';').map(s => s.trim()).filter(s => s.length > 0 && !s.startsWith('--'))
    for (const stmt of statements) {
      try { db.exec(stmt + ';') } catch (e) { /* ignore already exists */ }
    }
  })

  afterAll(() => {
    db.close()
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath)
    if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal')
    if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm')
  })

  it('should create users table', () => {
    const result = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get()
    expect(result).toBeDefined()
    expect(result.name).toBe('users')
  })

  it('should insert and query a user', () => {
    const result = db.prepare(
      'INSERT INTO users (username, password_hash, salt, display_name) VALUES (?, ?, ?, ?)'
    ).run('testuser', 'hash123', 'salt123', 'Test User')

    expect(result.lastInsertRowid).toBeGreaterThan(0)

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get('testuser')
    expect(user.display_name).toBe('Test User')
  })

  it('should enforce unique username', () => {
    expect(() => {
      db.prepare(
        'INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)'
      ).run('testuser', 'hash456', 'salt456')
    }).toThrow()
  })

  it('should create papers table with all columns', () => {
    const result = db.prepare(
      `INSERT INTO papers (user_id, title, authors, year, file_path, file_name, file_size, file_hash, parse_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(1, 'Test Paper', '["Author A"]', 2024, 'test.pdf', 'test.pdf', 1024, 'abc123hash', 'success')

    expect(result.lastInsertRowid).toBeGreaterThan(0)
  })

  it('should support tags and paper_tags relation', () => {
    db.prepare('INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)').run(1, 'ML', '#ff0000')
    const tag = db.prepare('SELECT * FROM tags WHERE name = ?').get('ML')
    expect(tag).toBeDefined()

    db.prepare('INSERT INTO paper_tags (paper_id, tag_id) VALUES (?, ?)').run(1, tag.id)
    const relation = db.prepare('SELECT * FROM paper_tags WHERE paper_id = 1').get()
    expect(relation.tag_id).toBe(tag.id)
  })

  it('should cascade delete paper_tags when paper is deleted', () => {
    db.prepare('DELETE FROM papers WHERE id = 1').run()
    const relations = db.prepare('SELECT * FROM paper_tags WHERE paper_id = 1').all()
    expect(relations).toHaveLength(0)
  })

  it('should store and query recycle_bin items', () => {
    const snapshot = JSON.stringify({ title: 'Deleted Paper', file_path: 'old.pdf' })
    db.prepare(
      'INSERT INTO recycle_bin (original_table, original_id, data_snapshot, deleted_by, expires_at) VALUES (?, ?, ?, ?, ?)'
    ).run('papers', 99, snapshot, 1, '2099-01-01')

    const item = db.prepare('SELECT * FROM recycle_bin WHERE original_id = 99').get()
    expect(item.original_table).toBe('papers')
    expect(JSON.parse(item.data_snapshot).title).toBe('Deleted Paper')
  })

  it('should store sync_log entries', () => {
    db.prepare(
      'INSERT INTO sync_log (user_id, action, target_table, target_id, detail, device_id) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(1, 'import', 'papers', 1, '{"file":"test.pdf"}', 'device001')

    const log = db.prepare('SELECT * FROM sync_log WHERE action = ?').get('import')
    expect(log.target_table).toBe('papers')
    expect(log.device_id).toBe('device001')
  })
})
