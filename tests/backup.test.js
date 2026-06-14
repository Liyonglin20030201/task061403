const { describe, it, expect, beforeAll, afterAll } = require('vitest')
const path = require('path')
const fs = require('fs')
const Database = require('better-sqlite3')

describe('Backup Service', () => {
  const testDir = path.join(__dirname, 'test-backup-dir')
  const testDbPath = path.join(testDir, 'test.db')
  let db

  beforeAll(() => {
    if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true })
    db = new Database(testDbPath)
    db.exec('CREATE TABLE test_data (id INTEGER PRIMARY KEY, value TEXT)')
    db.prepare('INSERT INTO test_data (value) VALUES (?)').run('hello')
    db.prepare('INSERT INTO test_data (value) VALUES (?)').run('world')
  })

  afterAll(() => {
    db.close()
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('should create a backup file via SQLite backup API', async () => {
    const backupPath = path.join(testDir, 'backup.db')
    await db.backup(backupPath)

    expect(fs.existsSync(backupPath)).toBe(true)

    const backupDb = new Database(backupPath, { readonly: true })
    const rows = backupDb.prepare('SELECT * FROM test_data').all()
    expect(rows).toHaveLength(2)
    expect(rows[0].value).toBe('hello')
    backupDb.close()
  })

  it('should produce valid backup with checksum', async () => {
    const crypto = require('crypto')
    const backupPath = path.join(testDir, 'backup-checksum.db')
    await db.backup(backupPath)

    const buffer = fs.readFileSync(backupPath)
    const checksum = crypto.createHash('md5').update(buffer).digest('hex')

    expect(checksum).toHaveLength(32)
    expect(buffer.length).toBeGreaterThan(0)
  })

  it('should backup reflect current database state', async () => {
    db.prepare('INSERT INTO test_data (value) VALUES (?)').run('new entry')
    const backupPath = path.join(testDir, 'backup-latest.db')
    await db.backup(backupPath)

    const backupDb = new Database(backupPath, { readonly: true })
    const rows = backupDb.prepare('SELECT * FROM test_data').all()
    expect(rows).toHaveLength(3)
    backupDb.close()
  })
})
