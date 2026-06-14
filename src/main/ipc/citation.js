const { ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')
const db = require('../db')
const citationFormatter = require('../services/citation-formatter')

ipcMain.handle('citation:format', async (event, paperId, formatType) => {
  const conn = db.getConnection()
  const paper = conn.prepare('SELECT * FROM papers WHERE id = ?').get(paperId)
  if (!paper) return { success: false, error: '论文不存在' }

  const citation = citationFormatter.format(paper, formatType)
  return { success: true, citation }
})

ipcMain.handle('citation:format-batch', async (event, paperIds, formatType) => {
  const conn = db.getConnection()
  const placeholders = paperIds.map(() => '?').join(',')
  const papers = conn.prepare(`SELECT * FROM papers WHERE id IN (${placeholders})`).all(...paperIds)

  const citations = papers.map(paper => ({
    id: paper.id,
    title: paper.title,
    citation: citationFormatter.format(paper, formatType)
  }))

  return { success: true, citations }
})

ipcMain.handle('citation:export-bibtex', async (event, paperIds) => {
  const conn = db.getConnection()
  const placeholders = paperIds.map(() => '?').join(',')
  const papers = conn.prepare(`SELECT * FROM papers WHERE id IN (${placeholders})`).all(...paperIds)

  const content = citationFormatter.exportBibTeX(papers)

  const { canceled, filePath } = await dialog.showSaveDialog({
    title: '导出 BibTeX',
    defaultPath: 'references.bib',
    filters: [{ name: 'BibTeX', extensions: ['bib'] }]
  })

  if (canceled || !filePath) return { success: false, error: '已取消' }

  fs.writeFileSync(filePath, content, 'utf-8')
  return { success: true, filePath, count: papers.length }
})

ipcMain.handle('citation:export-endnote', async (event, paperIds) => {
  const conn = db.getConnection()
  const placeholders = paperIds.map(() => '?').join(',')
  const papers = conn.prepare(`SELECT * FROM papers WHERE id IN (${placeholders})`).all(...paperIds)

  const content = citationFormatter.exportEndNote(papers)

  const { canceled, filePath } = await dialog.showSaveDialog({
    title: '导出 EndNote',
    defaultPath: 'references.enw',
    filters: [{ name: 'EndNote', extensions: ['enw'] }]
  })

  if (canceled || !filePath) return { success: false, error: '已取消' }

  fs.writeFileSync(filePath, content, 'utf-8')
  return { success: true, filePath, count: papers.length }
})

ipcMain.handle('citation:update-metadata', async (event, paperId, data) => {
  const conn = db.getConnection()
  const fields = []
  const values = []

  const allowed = ['journal', 'volume', 'issue', 'pages', 'publisher', 'url', 'citation_type']
  for (const [key, value] of Object.entries(data)) {
    if (allowed.includes(key)) {
      fields.push(`${key} = ?`)
      values.push(value)
    }
  }

  if (fields.length === 0) return { success: false, error: '无有效字段' }

  fields.push("updated_at = datetime('now')")
  values.push(paperId)

  conn.prepare(`UPDATE papers SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  return { success: true }
})
