const crypto = require('crypto')
const path = require('path')
const fs = require('fs')

function computeHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

function computeFileHash(filePath) {
  const buffer = fs.readFileSync(filePath)
  return computeHash(buffer)
}

function resolveFileName(directory, originalName) {
  let name = originalName
  let counter = 1
  const ext = path.extname(originalName)
  const base = path.basename(originalName, ext)

  while (fs.existsSync(path.join(directory, name))) {
    name = `${base}_${counter}${ext}`
    counter++
  }

  return name
}

function isDuplicate(conn, fileHash) {
  const existing = conn.prepare('SELECT id, title FROM papers WHERE file_hash = ?').get(fileHash)
  return existing || null
}

module.exports = { computeHash, computeFileHash, resolveFileName, isDuplicate }
