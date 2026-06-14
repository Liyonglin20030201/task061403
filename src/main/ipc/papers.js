const { ipcMain, app } = require('electron')
const path = require('path')
const fs = require('fs')
const db = require('../db')
const pdfParser = require('../services/pdf-parser')
const dedup = require('../services/dedup')
const syncLog = require('../services/sync-log')
const recycleBin = require('../services/recycle-bin')

function getStoragePath() {
  const storagePath = path.join(app.getPath('userData'), 'papers')
  if (!fs.existsSync(storagePath)) {
    fs.mkdirSync(storagePath, { recursive: true })
  }
  return storagePath
}

ipcMain.handle('papers:import', async (event, filePaths) => {
  const conn = db.getConnection()
  const results = []
  const storagePath = getStoragePath()

  for (let i = 0; i < filePaths.length; i++) {
    const filePath = filePaths[i]
    try {
      event.sender.send('import:progress', {
        current: i + 1,
        total: filePaths.length,
        file: path.basename(filePath)
      })

      const fileBuffer = fs.readFileSync(filePath)
      const fileHash = dedup.computeHash(fileBuffer)

      const duplicate = conn.prepare('SELECT id, title FROM papers WHERE file_hash = ?').get(fileHash)
      if (duplicate) {
        results.push({
          file: path.basename(filePath),
          success: false,
          error: `文件重复，已存在记录: ${duplicate.title || duplicate.id}`
        })
        continue
      }

      const fileName = path.basename(filePath)
      const destName = dedup.resolveFileName(storagePath, fileName)
      const destPath = path.join(storagePath, destName)
      fs.copyFileSync(filePath, destPath)

      let metadata = { title: null, authors: null, year: null, pageCount: 0, fullText: '' }
      let parseStatus = 'pending'
      let parseError = null

      // parse() 内部已做超时保护和全量 catch，始终返回结果对象不抛异常
      metadata = await pdfParser.parse(filePath)
      if (metadata.parseError) {
        parseStatus = 'failed'
        parseError = metadata.parseError
      } else {
        parseStatus = 'success'
      }

      const result = conn.prepare(`
        INSERT INTO papers (user_id, title, authors, year, file_path, file_name, file_size, file_hash, page_count, parse_status, parse_error)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        1, // TODO: get from session
        metadata.title || fileName.replace('.pdf', ''),
        metadata.authors ? JSON.stringify(metadata.authors) : null,
        metadata.year,
        destName,
        fileName,
        fileBuffer.length,
        fileHash,
        metadata.pageCount,
        parseStatus,
        parseError
      )

      syncLog.log(conn, 1, 'import', 'papers', result.lastInsertRowid, { fileName, parseStatus })

      results.push({
        file: fileName,
        success: true,
        id: result.lastInsertRowid,
        title: metadata.title,
        parseStatus
      })
    } catch (err) {
      results.push({
        file: path.basename(filePath),
        success: false,
        error: err.message
      })
    }
  }

  return { success: true, results }
})

ipcMain.handle('papers:list', async (event, options = {}) => {
  const conn = db.getConnection()
  const { page = 1, pageSize = 50, tagId, sortBy = 'created_at', sortOrder = 'DESC' } = options

  const allowedSort = ['created_at', 'title', 'year', 'updated_at']
  const sort = allowedSort.includes(sortBy) ? sortBy : 'created_at'
  const order = sortOrder === 'ASC' ? 'ASC' : 'DESC'
  const offset = (page - 1) * pageSize

  let query = 'SELECT p.* FROM papers p'
  let countQuery = 'SELECT COUNT(*) as total FROM papers p'
  const params = []

  if (tagId) {
    query += ' INNER JOIN paper_tags pt ON p.id = pt.paper_id WHERE pt.tag_id = ?'
    countQuery += ' INNER JOIN paper_tags pt ON p.id = pt.paper_id WHERE pt.tag_id = ?'
    params.push(tagId)
  }

  query += ` ORDER BY p.${sort} ${order} LIMIT ? OFFSET ?`
  const listParams = [...params, pageSize, offset]

  const papers = conn.prepare(query).all(...listParams)
  const { total } = conn.prepare(countQuery).get(...params)

  return { papers, total, page, pageSize }
})

ipcMain.handle('papers:get', async (event, id) => {
  const conn = db.getConnection()
  const paper = conn.prepare('SELECT * FROM papers WHERE id = ?').get(id)
  if (!paper) return { success: false, error: '论文不存在' }

  const tags = conn.prepare(
    'SELECT t.* FROM tags t INNER JOIN paper_tags pt ON t.id = pt.tag_id WHERE pt.paper_id = ?'
  ).all(id)

  return { success: true, paper: { ...paper, tags } }
})

ipcMain.handle('papers:update', async (event, id, data) => {
  const conn = db.getConnection()
  const fields = []
  const values = []

  for (const [key, value] of Object.entries(data)) {
    if (['title', 'authors', 'year', 'doi', 'abstract', 'journal', 'volume', 'issue', 'pages', 'publisher', 'url', 'citation_type'].includes(key)) {
      fields.push(`${key} = ?`)
      values.push(key === 'authors' ? JSON.stringify(value) : value)
    }
  }

  if (fields.length === 0) return { success: false, error: '无有效字段' }

  fields.push("updated_at = datetime('now')")
  values.push(id)

  conn.prepare(`UPDATE papers SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  syncLog.log(conn, 1, 'update', 'papers', id, data)

  return { success: true }
})

ipcMain.handle('papers:delete', async (event, id) => {
  const conn = db.getConnection()
  const paper = conn.prepare('SELECT * FROM papers WHERE id = ?').get(id)
  if (!paper) return { success: false, error: '论文不存在' }

  recycleBin.moveTo(conn, 'papers', id, paper, 1)

  conn.prepare('DELETE FROM papers WHERE id = ?').run(id)
  syncLog.log(conn, 1, 'delete', 'papers', id, { title: paper.title })

  return { success: true }
})

ipcMain.handle('papers:get-file', async (event, id) => {
  const conn = db.getConnection()
  const paper = conn.prepare('SELECT file_path FROM papers WHERE id = ?').get(id)
  if (!paper) return { success: false, error: '论文不存在' }

  const fullPath = path.join(getStoragePath(), paper.file_path)
  if (!fs.existsSync(fullPath)) return { success: false, error: '文件不存在' }

  const data = fs.readFileSync(fullPath)
  return { success: true, data: data.toString('base64'), mimeType: 'application/pdf' }
})
