const { ipcMain } = require('electron')
const db = require('../db')
const readingProgress = require('../services/reading-progress')
const highlights = require('../services/highlights')

ipcMain.handle('reading:update-progress', async (event, paperId, pageNumber, status, timeSpent) => {
  const conn = db.getConnection()
  readingProgress.updatePageStatus(conn, paperId, 1, pageNumber, status, timeSpent || 0)
  return { success: true }
})

ipcMain.handle('reading:batch-update', async (event, paperId, pages) => {
  const conn = db.getConnection()
  readingProgress.batchUpdatePages(conn, paperId, 1, pages)
  return { success: true }
})

ipcMain.handle('reading:get-progress', async (event, paperId) => {
  const conn = db.getConnection()
  const progress = readingProgress.getProgress(conn, paperId, 1)
  return { success: true, progress }
})

ipcMain.handle('reading:start-session', async (event, paperId) => {
  const conn = db.getConnection()
  const sessionId = readingProgress.startSession(conn, paperId, 1)
  return { success: true, sessionId }
})

ipcMain.handle('reading:end-session', async (event, sessionId, pagesRead) => {
  const conn = db.getConnection()
  readingProgress.endSession(conn, sessionId, pagesRead)
  return { success: true }
})

ipcMain.handle('reading:get-statistics', async (event, dateRange) => {
  const conn = db.getConnection()
  const stats = readingProgress.getStatistics(conn, 1, dateRange || {})
  return { success: true, stats }
})

ipcMain.handle('reading:get-weekly-report', async (event) => {
  const conn = db.getConnection()
  const report = readingProgress.getWeeklyReport(conn, 1)
  return { success: true, report }
})

ipcMain.handle('highlights:save', async (event, data) => {
  const conn = db.getConnection()
  const result = highlights.save(conn, { ...data, userId: 1 })
  return { success: true, ...result }
})

ipcMain.handle('highlights:list', async (event, paperId, pageNumber) => {
  const conn = db.getConnection()
  const list = pageNumber
    ? highlights.listByPage(conn, paperId, 1, pageNumber)
    : highlights.listByPaper(conn, paperId, 1)
  return { success: true, highlights: list }
})

ipcMain.handle('highlights:delete', async (event, id) => {
  const conn = db.getConnection()
  highlights.remove(conn, id, 1)
  return { success: true }
})

ipcMain.handle('highlights:export', async (event, paperId) => {
  const conn = db.getConnection()
  const markdown = highlights.exportAsMarkdown(conn, paperId, 1)
  return { success: true, markdown }
})
