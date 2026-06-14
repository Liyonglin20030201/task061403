const { ipcMain } = require('electron')
const db = require('../db')
const recommendation = require('../services/recommendation')

ipcMain.handle('recommendation:get', async (event, limit) => {
  const conn = db.getConnection()
  const recommendations = recommendation.getRecommendations(conn, 1, limit || 10)
  return { success: true, recommendations }
})

ipcMain.handle('recommendation:rebuild', async (event) => {
  const conn = db.getConnection()
  const pairCount = recommendation.computeSimilarityMatrix(conn, 1)
  recommendation.updatePreferences(conn, 1)
  return { success: true, pairCount }
})

ipcMain.handle('recommendation:explain', async (event, paperId) => {
  const conn = db.getConnection()
  const explanation = recommendation.explainRecommendation(conn, 1, paperId)
  if (!explanation) return { success: false, error: '论文不存在' }
  return { success: true, explanation }
})
