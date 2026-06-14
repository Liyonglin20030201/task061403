const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

const migrations = require('../src/main/db/migrations')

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
  return db
}

describe('Database Migrations', () => {
  let db

  beforeEach(() => {
    db = createTestDb()
  })

  it('should apply all migrations on fresh database', () => {
    migrations.run(db)
    const version = db.prepare("SELECT value FROM app_config WHERE key = 'db_version'").get()
    expect(parseInt(version.value)).toBe(5)
  })

  it('should add citation columns in v2', () => {
    migrations.run(db)
    const columns = db.prepare("PRAGMA table_info(papers)").all().map(c => c.name)
    expect(columns).toContain('journal')
    expect(columns).toContain('volume')
    expect(columns).toContain('issue')
    expect(columns).toContain('pages')
    expect(columns).toContain('publisher')
    expect(columns).toContain('url')
    expect(columns).toContain('citation_type')
  })

  it('should create reading_progress table in v3', () => {
    migrations.run(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name)
    expect(tables).toContain('reading_progress')
    expect(tables).toContain('highlights')
    expect(tables).toContain('reading_sessions')
  })

  it('should create sync tables in v4', () => {
    migrations.run(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name)
    expect(tables).toContain('sync_config')
    expect(tables).toContain('sync_queue')
  })

  it('should create recommendation tables in v5', () => {
    migrations.run(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name)
    expect(tables).toContain('paper_similarity')
    expect(tables).toContain('user_preferences')
  })

  it('should be idempotent - running twice causes no errors', () => {
    migrations.run(db)
    migrations.run(db)
    const version = db.prepare("SELECT value FROM app_config WHERE key = 'db_version'").get()
    expect(parseInt(version.value)).toBe(5)
  })

  it('should skip already applied migrations', () => {
    db.prepare("UPDATE app_config SET value = '3' WHERE key = 'db_version'").run()
    migrations.run(db)
    const version = db.prepare("SELECT value FROM app_config WHERE key = 'db_version'").get()
    expect(parseInt(version.value)).toBe(5)
  })
})
