const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')
const { app } = require('electron')

let db = null

function getDbPath() {
  const userDataPath = app ? app.getPath('userData') : path.join(__dirname, '../../../data')
  const dbDir = path.join(userDataPath, 'database')
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true })
  }
  return path.join(dbDir, 'research.db')
}

function getConnection() {
  if (db) return db

  const dbPath = getDbPath()
  db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  return db
}

function initialize() {
  const conn = getConnection()
  const schemaPath = path.join(__dirname, 'schema.sql')
  const schema = fs.readFileSync(schemaPath, 'utf-8')

  const statements = schema
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'))

  const transaction = conn.transaction(() => {
    for (const stmt of statements) {
      try {
        conn.exec(stmt + ';')
      } catch (err) {
        if (!err.message.includes('already exists')) {
          console.error(`Schema exec error: ${err.message}`)
        }
      }
    }
  })

  transaction()

  const migrations = require('./migrations')
  migrations.run(conn)

  verifyIntegrity()
  return conn
}

function verifyIntegrity() {
  const conn = getConnection()
  const result = conn.pragma('integrity_check')
  if (result[0].integrity_check !== 'ok') {
    console.error('Database integrity check failed, attempting repair...')
    rebuildIndex()
  }
}

function rebuildIndex() {
  const conn = getConnection()
  try {
    conn.exec('REINDEX;')
    console.log('Database index rebuilt successfully')
  } catch (err) {
    console.error('Index rebuild failed:', err.message)
  }
}

function close() {
  if (db) {
    db.close()
    db = null
  }
}

function backup(destPath) {
  const conn = getConnection()
  return conn.backup(destPath)
}

module.exports = {
  getConnection,
  initialize,
  verifyIntegrity,
  rebuildIndex,
  close,
  backup,
  getDbPath
}
