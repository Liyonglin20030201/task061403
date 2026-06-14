const { Worker } = require('worker_threads')
const path = require('path')

function tokenize(text) {
  if (!text) return []
  const cleaned = text.toLowerCase().replace(/[^\w\s一-龥]/g, ' ')
  return cleaned.split(/\s+/).filter(t => t.length > 1)
}

function computeTFIDF(documents) {
  const df = {}
  const tfs = []
  const N = documents.length

  for (const doc of documents) {
    const tokens = tokenize(doc.text)
    const tf = {}
    for (const token of tokens) {
      tf[token] = (tf[token] || 0) + 1
    }
    const maxFreq = Math.max(...Object.values(tf), 1)
    for (const token in tf) {
      tf[token] = tf[token] / maxFreq
    }
    tfs.push({ id: doc.id, tf })

    const seen = new Set(tokens)
    for (const token of seen) {
      df[token] = (df[token] || 0) + 1
    }
  }

  const tfidfVectors = tfs.map(({ id, tf }) => {
    const vector = {}
    for (const token in tf) {
      const idf = Math.log(N / (df[token] || 1))
      if (idf > 0) {
        vector[token] = tf[token] * idf
      }
    }
    return { id, vector }
  })

  return tfidfVectors
}

function cosineSimilarity(vecA, vecB) {
  let dot = 0, magA = 0, magB = 0

  for (const key in vecA) {
    magA += vecA[key] * vecA[key]
    if (key in vecB) {
      dot += vecA[key] * vecB[key]
    }
  }
  for (const key in vecB) {
    magB += vecB[key] * vecB[key]
  }

  magA = Math.sqrt(magA)
  magB = Math.sqrt(magB)

  if (magA === 0 || magB === 0) return 0
  return dot / (magA * magB)
}

function computeSimilarityMatrix(conn, userId) {
  const papers = conn.prepare(
    'SELECT id, title, authors, abstract FROM papers WHERE user_id = ?'
  ).all(userId)

  if (papers.length < 2) return 0

  const documents = papers.map(p => ({
    id: p.id,
    text: [p.title || '', p.authors || '', p.abstract || ''].join(' ')
  }))

  const vectors = computeTFIDF(documents)

  conn.prepare('DELETE FROM paper_similarity WHERE paper_id_a IN (SELECT id FROM papers WHERE user_id = ?)').run(userId)

  const insert = conn.prepare(
    `INSERT OR REPLACE INTO paper_similarity (paper_id_a, paper_id_b, score) VALUES (?, ?, ?)`
  )

  const batchInsert = conn.transaction(() => {
    let count = 0
    for (let i = 0; i < vectors.length; i++) {
      for (let j = i + 1; j < vectors.length; j++) {
        const score = cosineSimilarity(vectors[i].vector, vectors[j].vector)
        if (score > 0.05) {
          insert.run(vectors[i].id, vectors[j].id, Math.round(score * 1000) / 1000)
          insert.run(vectors[j].id, vectors[i].id, Math.round(score * 1000) / 1000)
          count++
        }
      }
    }
    return count
  })

  return batchInsert()
}

function getTagBasedScores(conn, userId) {
  const tagUsage = conn.prepare(`
    SELECT t.name, COUNT(*) as count FROM paper_tags pt
    JOIN tags t ON t.id = pt.tag_id
    JOIN papers p ON p.id = pt.paper_id
    WHERE p.user_id = ?
    GROUP BY t.id
    ORDER BY count DESC
  `).all(userId)

  const tagWeights = {}
  const maxCount = tagUsage.length > 0 ? tagUsage[0].count : 1
  for (const { name, count } of tagUsage) {
    tagWeights[name] = count / maxCount
  }

  const paperTagScores = {}
  const paperTags = conn.prepare(`
    SELECT pt.paper_id, t.name FROM paper_tags pt
    JOIN tags t ON t.id = pt.tag_id
    JOIN papers p ON p.id = pt.paper_id
    WHERE p.user_id = ?
  `).all(userId)

  for (const { paper_id, name } of paperTags) {
    if (!paperTagScores[paper_id]) paperTagScores[paper_id] = 0
    paperTagScores[paper_id] += tagWeights[name] || 0
  }

  return paperTagScores
}

function getReadingHistoryScores(conn, userId) {
  const readPapers = conn.prepare(`
    SELECT DISTINCT paper_id FROM reading_progress
    WHERE user_id = ? AND status = 'read'
  `).all(userId).map(r => r.paper_id)

  if (readPapers.length === 0) return {}

  const scores = {}
  const placeholders = readPapers.map(() => '?').join(',')
  const similarities = conn.prepare(`
    SELECT paper_id_b as paper_id, AVG(score) as avg_score
    FROM paper_similarity
    WHERE paper_id_a IN (${placeholders})
      AND paper_id_b NOT IN (${placeholders})
    GROUP BY paper_id_b
  `).all(...readPapers, ...readPapers)

  for (const { paper_id, avg_score } of similarities) {
    scores[paper_id] = avg_score
  }

  return scores
}

function getRecommendations(conn, userId, limit = 10) {
  const papers = conn.prepare(
    'SELECT id, title, authors, year FROM papers WHERE user_id = ?'
  ).all(userId)

  if (papers.length === 0) return []

  const readPaperIds = new Set(
    conn.prepare(`SELECT DISTINCT paper_id FROM reading_progress WHERE user_id = ? AND status = 'read'`)
      .all(userId).map(r => r.paper_id)
  )

  const tagScores = getTagBasedScores(conn, userId)
  const readingScores = getReadingHistoryScores(conn, userId)

  const contentScores = {}
  const allSim = conn.prepare(
    'SELECT paper_id_b, AVG(score) as avg_score FROM paper_similarity WHERE paper_id_a IN (SELECT id FROM papers WHERE user_id = ?) GROUP BY paper_id_b'
  ).all(userId)
  for (const { paper_id_b, avg_score } of allSim) {
    contentScores[paper_id_b] = avg_score
  }

  const maxTag = Math.max(...Object.values(tagScores), 1)
  const maxReading = Math.max(...Object.values(readingScores), 1)
  const maxContent = Math.max(...Object.values(contentScores), 1)

  const recommendations = papers
    .filter(p => !readPaperIds.has(p.id))
    .map(p => {
      const tScore = (tagScores[p.id] || 0) / maxTag
      const rScore = (readingScores[p.id] || 0) / maxReading
      const cScore = (contentScores[p.id] || 0) / maxContent

      const combinedScore = 0.4 * cScore + 0.35 * tScore + 0.25 * rScore
      const reasons = []
      if (tScore > 0.3) reasons.push('标签相关')
      if (rScore > 0.3) reasons.push('阅读历史相似')
      if (cScore > 0.3) reasons.push('内容相似')

      return { ...p, score: Math.round(combinedScore * 100) / 100, reasons }
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)

  return recommendations
}

function explainRecommendation(conn, userId, paperId) {
  const paper = conn.prepare('SELECT * FROM papers WHERE id = ?').get(paperId)
  if (!paper) return null

  const tagScores = getTagBasedScores(conn, userId)
  const readingScores = getReadingHistoryScores(conn, userId)

  const similarPapers = conn.prepare(
    'SELECT ps.score, p.title FROM paper_similarity ps JOIN papers p ON p.id = ps.paper_id_a WHERE ps.paper_id_b = ? ORDER BY ps.score DESC LIMIT 5'
  ).all(paperId)

  const paperTags = conn.prepare(
    'SELECT t.name, t.color FROM paper_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.paper_id = ?'
  ).all(paperId)

  return {
    paper,
    tagScore: tagScores[paperId] || 0,
    readingScore: readingScores[paperId] || 0,
    similarPapers,
    tags: paperTags
  }
}

function updatePreferences(conn, userId) {
  conn.prepare('DELETE FROM user_preferences WHERE user_id = ?').run(userId)

  const tagUsage = conn.prepare(`
    SELECT t.name, COUNT(*) as count FROM paper_tags pt
    JOIN tags t ON t.id = pt.tag_id
    JOIN papers p ON p.id = pt.paper_id
    WHERE p.user_id = ?
    GROUP BY t.id
  `).all(userId)

  const insertPref = conn.prepare(
    `INSERT OR REPLACE INTO user_preferences (user_id, preference_type, key, weight, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))`
  )

  const batch = conn.transaction(() => {
    for (const { name, count } of tagUsage) {
      insertPref.run(userId, 'tag_weight', name, count)
    }
  })
  batch()
}

module.exports = { computeSimilarityMatrix, getRecommendations, explainRecommendation, updatePreferences, computeTFIDF, cosineSimilarity, tokenize }
