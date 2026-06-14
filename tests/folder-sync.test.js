const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')
const os = require('os')

const migrations = require('../src/main/db/migrations')

vi.mock('chokidar', () => ({
  watch: () => ({ on: () => {}, close: () => {} })
}))

const folderSync = require('../src/main/services/folder-sync')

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

  return db
}

describe('Folder Sync Service', () => {
  let db
  let tmpDir

  beforeEach(() => {
    db = createTestDb()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-test-'))
  })

  describe('saveConfig / getConfig', () => {
    it('should save and retrieve sync config', () => {
      folderSync.saveConfig(db, 1, {
        syncFolderPath: tmpDir,
        provider: 'onedrive',
        enabled: true,
        syncInterval: 600
      })

      const config = folderSync.getConfig(db, 1)
      expect(config).not.toBeNull()
      expect(config.sync_folder_path).toBe(tmpDir)
      expect(config.provider).toBe('onedrive')
      expect(config.sync_interval_seconds).toBe(600)
    })

    it('should update existing config', () => {
      folderSync.saveConfig(db, 1, { syncFolderPath: tmpDir, provider: 'custom', enabled: true })
      folderSync.saveConfig(db, 1, { syncFolderPath: tmpDir + '2', provider: 'dropbox', enabled: false })

      const config = db.prepare('SELECT * FROM sync_config WHERE user_id = 1').get()
      expect(config.sync_folder_path).toBe(tmpDir + '2')
      expect(config.provider).toBe('dropbox')
    })
  })

  describe('enqueue', () => {
    it('should add items to sync queue', () => {
      folderSync.enqueue(db, 1, 'create', 'papers', 1, { title: 'Test' })
      folderSync.enqueue(db, 1, 'update', 'papers', 1, { title: 'Updated' })

      const queue = folderSync.getQueue(db, 1)
      expect(queue).toHaveLength(2)
      expect(queue[0].operation).toBe('create')
      expect(queue[1].operation).toBe('update')
    })
  })

  describe('getStatus', () => {
    it('should return status with no config', () => {
      const status = folderSync.getStatus(db, 1)
      expect(status.configured).toBe(false)
      expect(status.pendingCount).toBe(0)
    })

    it('should count pending items', () => {
      folderSync.saveConfig(db, 1, { syncFolderPath: tmpDir, provider: 'custom', enabled: true })
      folderSync.enqueue(db, 1, 'create', 'papers', 1, {})
      folderSync.enqueue(db, 1, 'create', 'papers', 2, {})

      const status = folderSync.getStatus(db, 1)
      expect(status.configured).toBe(true)
      expect(status.pendingCount).toBe(2)
    })
  })

  describe('getQueue', () => {
    it('should return empty array for no queue items', () => {
      const queue = folderSync.getQueue(db, 1)
      expect(queue).toHaveLength(0)
    })

    it('should return queue ordered by created_at desc', () => {
      folderSync.enqueue(db, 1, 'create', 'papers', 1, { order: 1 })
      folderSync.enqueue(db, 1, 'update', 'papers', 2, { order: 2 })

      const queue = folderSync.getQueue(db, 1)
      expect(queue[0].target_id).toBe(2)
    })
  })

  describe('triggerSync', () => {
    it('should fail without config', () => {
      const result = folderSync.triggerSync(db, 1, tmpDir)
      expect(result.success).toBe(false)
      expect(result.error).toContain('未配置')
    })
  })
})
