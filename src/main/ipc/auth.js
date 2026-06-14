const { ipcMain } = require('electron')
const crypto = require('crypto')
const db = require('../db')

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex')
}

ipcMain.handle('auth:register', async (event, username, password, displayName) => {
  const conn = db.getConnection()

  const existing = conn.prepare('SELECT id FROM users WHERE username = ?').get(username)
  if (existing) {
    return { success: false, error: '用户名已存在' }
  }

  const salt = crypto.randomBytes(32).toString('hex')
  const passwordHash = hashPassword(password, salt)

  const result = conn.prepare(
    'INSERT INTO users (username, password_hash, salt, display_name) VALUES (?, ?, ?, ?)'
  ).run(username, passwordHash, salt, displayName || username)

  return { success: true, userId: result.lastInsertRowid }
})

ipcMain.handle('auth:login', async (event, username, password) => {
  const conn = db.getConnection()

  const user = conn.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username)
  if (!user) {
    return { success: false, error: '用户名或密码错误' }
  }

  const passwordHash = hashPassword(password, user.salt)
  if (passwordHash !== user.password_hash) {
    return { success: false, error: '用户名或密码错误' }
  }

  conn.prepare('UPDATE users SET last_login_at = datetime(\'now\') WHERE id = ?').run(user.id)

  return {
    success: true,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name
    }
  }
})

ipcMain.handle('auth:logout', async () => {
  return { success: true }
})
