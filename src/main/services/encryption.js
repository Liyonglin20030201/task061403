const crypto = require('crypto')

const ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH = 32
const IV_LENGTH = 16
const TAG_LENGTH = 16

function deriveKey(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, KEY_LENGTH, 'sha256')
}

function encrypt(plaintext, password) {
  const salt = crypto.randomBytes(16)
  const key = deriveKey(password, salt)
  const iv = crypto.randomBytes(IV_LENGTH)

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  let encrypted = cipher.update(plaintext, 'utf8', 'hex')
  encrypted += cipher.final('hex')

  const tag = cipher.getAuthTag()

  return {
    encrypted,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex')
  }
}

function decrypt(encryptedData, password) {
  const { encrypted, salt, iv, tag } = encryptedData
  const key = deriveKey(password, Buffer.from(salt, 'hex'))

  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'))
  decipher.setAuthTag(Buffer.from(tag, 'hex'))

  let decrypted = decipher.update(encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')

  return decrypted
}

function encryptFile(inputPath, outputPath, password) {
  const fs = require('fs')
  const data = fs.readFileSync(inputPath)
  const salt = crypto.randomBytes(16)
  const key = deriveKey(password, salt)
  const iv = crypto.randomBytes(IV_LENGTH)

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()

  const header = Buffer.alloc(48)
  salt.copy(header, 0)
  iv.copy(header, 16)
  tag.copy(header, 32)

  fs.writeFileSync(outputPath, Buffer.concat([header, encrypted]))
}

function decryptFile(inputPath, outputPath, password) {
  const fs = require('fs')
  const data = fs.readFileSync(inputPath)

  const salt = data.subarray(0, 16)
  const iv = data.subarray(16, 32)
  const tag = data.subarray(32, 48)
  const encrypted = data.subarray(48)

  const key = deriveKey(password, salt)
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
  fs.writeFileSync(outputPath, decrypted)
}

module.exports = { encrypt, decrypt, encryptFile, decryptFile, deriveKey }
