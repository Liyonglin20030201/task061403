const migrations = [
  {
    version: 2,
    description: 'Citation metadata fields',
    sql: [
      `ALTER TABLE papers ADD COLUMN journal TEXT`,
      `ALTER TABLE papers ADD COLUMN volume TEXT`,
      `ALTER TABLE papers ADD COLUMN issue TEXT`,
      `ALTER TABLE papers ADD COLUMN pages TEXT`,
      `ALTER TABLE papers ADD COLUMN publisher TEXT`,
      `ALTER TABLE papers ADD COLUMN url TEXT`,
      `ALTER TABLE papers ADD COLUMN citation_type TEXT DEFAULT 'article'`
    ]
  },
  {
    version: 3,
    description: 'Reading progress tracking',
    sql: [
      `CREATE TABLE IF NOT EXISTS reading_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paper_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        page_number INTEGER NOT NULL,
        status TEXT DEFAULT 'unread',
        time_spent_seconds INTEGER DEFAULT 0,
        last_read_at TEXT,
        FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(paper_id, user_id, page_number)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_reading_progress_paper ON reading_progress(paper_id, user_id)`,
      `CREATE TABLE IF NOT EXISTS highlights (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paper_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        page_number INTEGER NOT NULL,
        start_offset INTEGER,
        end_offset INTEGER,
        text TEXT NOT NULL,
        color TEXT DEFAULT '#FFEB3B',
        note TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_highlights_paper ON highlights(paper_id, user_id)`,
      `CREATE TABLE IF NOT EXISTS reading_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paper_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT,
        pages_read INTEGER DEFAULT 0,
        FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )`
    ]
  },
  {
    version: 4,
    description: 'Multi-device sync enhancement',
    sql: [
      `CREATE TABLE IF NOT EXISTS sync_config (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        sync_folder_path TEXT NOT NULL,
        provider TEXT DEFAULT 'custom',
        enabled INTEGER DEFAULT 1,
        last_sync_at TEXT,
        sync_interval_seconds INTEGER DEFAULT 300,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )`,
      `CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        operation TEXT NOT NULL,
        target_table TEXT NOT NULL,
        target_id INTEGER,
        payload TEXT,
        status TEXT DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        processed_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status)`
    ]
  },
  {
    version: 5,
    description: 'Paper recommendation system',
    sql: [
      `CREATE TABLE IF NOT EXISTS paper_similarity (
        paper_id_a INTEGER NOT NULL,
        paper_id_b INTEGER NOT NULL,
        score REAL NOT NULL,
        computed_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (paper_id_a, paper_id_b),
        FOREIGN KEY (paper_id_a) REFERENCES papers(id) ON DELETE CASCADE,
        FOREIGN KEY (paper_id_b) REFERENCES papers(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS user_preferences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        preference_type TEXT NOT NULL,
        key TEXT NOT NULL,
        weight REAL DEFAULT 1.0,
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(user_id, preference_type, key)
      )`
    ]
  }
]

function run(conn) {
  const currentVersion = parseInt(
    (conn.prepare(`SELECT value FROM app_config WHERE key = 'db_version'`).get() || {}).value || '1'
  )

  const pending = migrations.filter(m => m.version > currentVersion)
  if (pending.length === 0) return

  for (const migration of pending) {
    const apply = conn.transaction(() => {
      for (const sql of migration.sql) {
        try {
          conn.exec(sql)
        } catch (err) {
          if (!err.message.includes('duplicate column') && !err.message.includes('already exists')) {
            console.error(`Migration v${migration.version} error: ${err.message}`)
          }
        }
      }
      conn.prepare(`UPDATE app_config SET value = ?, updated_at = datetime('now') WHERE key = 'db_version'`).run(String(migration.version))
    })
    apply()
    console.log(`Migration v${migration.version} applied: ${migration.description}`)
  }
}

module.exports = { run, migrations }
