const { parentPort, workerData } = require('worker_threads')
const path = require('path')

parentPort.on('message', async (msg) => {
  if (msg.type === 'build-index') {
    await buildIndex(msg.dbPath, msg.paperIds)
  }
})

async function buildIndex(dbPath, paperIds) {
  const Database = require('better-sqlite3')
  const pdf = require('pdf-parse')
  const fs = require('fs')

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')

  const papers = paperIds
    ? db.prepare(`SELECT * FROM papers WHERE id IN (${paperIds.map(() => '?').join(',')})`).all(...paperIds)
    : db.prepare('SELECT * FROM papers WHERE parse_status = ?').all('pending')

  let processed = 0
  const total = papers.length

  for (const paper of papers) {
    try {
      const filePath = path.resolve(path.dirname(dbPath), '../papers', paper.file_path)
      if (!fs.existsSync(filePath)) {
        markFailed(db, paper.id, '文件不存在')
        continue
      }

      const buffer = fs.readFileSync(filePath)
      const data = await pdf(buffer, { max: 0 })

      db.prepare(`
        INSERT OR REPLACE INTO search_index(rowid, paper_id, title, authors, abstract, full_text)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(paper.id, paper.id, paper.title || '', paper.authors || '', paper.abstract || '', data.text || '')

      db.prepare("UPDATE papers SET parse_status = 'success', updated_at = datetime('now') WHERE id = ?").run(paper.id)
    } catch (err) {
      markFailed(db, paper.id, err.message)
    }

    processed++
    parentPort.postMessage({ type: 'progress', current: processed, total })
  }

  db.close()
  parentPort.postMessage({ type: 'done', processed })
}

function markFailed(db, paperId, error) {
  db.prepare(
    "UPDATE papers SET parse_status = 'failed', parse_error = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(error, paperId)
}
