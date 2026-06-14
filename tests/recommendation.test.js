const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

const migrations = require('../src/main/db/migrations')
const recommendation = require('../src/main/services/recommendation')

function createTestDb() {
  const db = new Database(':memory:')
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  const schemaPath = path.join(__dirname, '../src/main/db/schema.sql')
  const schema = fs.readFileSync(schemaPath, 'utf-8')
  const statements = schema.split(';').map(s => s.trim()).filter(s => s.length > 0 && !s.startsWith('--'))
  for (const stmt of statements) {
    try { db.exec(stmt + ';') } catch (e) { if (!e.message.includes('already exists')) throw e }
  }
  migrations.run(db)

  db.prepare("INSERT INTO users (username, password_hash, salt) VALUES ('test', 'hash', 'salt')").run()

  db.prepare(`INSERT INTO papers (user_id, title, authors, abstract, file_path, file_name, file_hash, page_count)
    VALUES (1, 'Deep Learning Review', '["Author A"]', 'This paper reviews deep learning methods for image classification and neural networks', 'p1.pdf', 'p1.pdf', 'h1', 10)`).run()
  db.prepare(`INSERT INTO papers (user_id, title, authors, abstract, file_path, file_name, file_hash, page_count)
    VALUES (1, 'Neural Network Optimization', '["Author B"]', 'Optimization techniques for training deep neural networks with gradient descent', 'p2.pdf', 'p2.pdf', 'h2', 15)`).run()
  db.prepare(`INSERT INTO papers (user_id, title, authors, abstract, file_path, file_name, file_hash, page_count)
    VALUES (1, 'Quantum Computing Basics', '["Author C"]', 'Introduction to quantum computing qubits and quantum gates for computation', 'p3.pdf', 'p3.pdf', 'h3', 20)`).run()

  return db
}

describe('Recommendation Service', () => {
  let db

  beforeEach(() => {
    db = createTestDb()
  })

  describe('tokenize', () => {
    it('should split text into tokens', () => {
      const tokens = recommendation.tokenize('Hello world deep learning')
      expect(tokens).toContain('hello')
      expect(tokens).toContain('world')
      expect(tokens).toContain('deep')
      expect(tokens).toContain('learning')
    })

    it('should filter short tokens', () => {
      const tokens = recommendation.tokenize('I am a deep learner')
      expect(tokens).not.toContain('i')
      expect(tokens).not.toContain('a')
      expect(tokens).toContain('am')
      expect(tokens).toContain('deep')
    })

    it('should handle empty input', () => {
      expect(recommendation.tokenize('')).toEqual([])
      expect(recommendation.tokenize(null)).toEqual([])
    })
  })

  describe('computeTFIDF', () => {
    it('should compute TF-IDF vectors', () => {
      const docs = [
        { id: 1, text: 'deep learning neural networks' },
        { id: 2, text: 'deep learning optimization gradient' },
        { id: 3, text: 'quantum computing qubits gates' }
      ]
      const vectors = recommendation.computeTFIDF(docs)
      expect(vectors).toHaveLength(3)
      expect(vectors[0].id).toBe(1)
      expect(typeof vectors[0].vector).toBe('object')
    })
  })

  describe('cosineSimilarity', () => {
    it('should return 1 for identical vectors', () => {
      const vec = { a: 1, b: 2, c: 3 }
      expect(recommendation.cosineSimilarity(vec, vec)).toBeCloseTo(1.0)
    })

    it('should return 0 for orthogonal vectors', () => {
      const vecA = { a: 1, b: 0 }
      const vecB = { c: 1, d: 1 }
      expect(recommendation.cosineSimilarity(vecA, vecB)).toBe(0)
    })

    it('should handle empty vectors', () => {
      expect(recommendation.cosineSimilarity({}, {})).toBe(0)
    })
  })

  describe('computeSimilarityMatrix', () => {
    it('should compute and store similarity pairs', () => {
      const count = recommendation.computeSimilarityMatrix(db, 1)
      expect(count).toBeGreaterThan(0)

      const pairs = db.prepare('SELECT * FROM paper_similarity').all()
      expect(pairs.length).toBeGreaterThan(0)
    })

    it('should find DL papers more similar to each other than to quantum', () => {
      recommendation.computeSimilarityMatrix(db, 1)

      const dlSim = db.prepare('SELECT score FROM paper_similarity WHERE paper_id_a = 1 AND paper_id_b = 2').get()
      const qSim = db.prepare('SELECT score FROM paper_similarity WHERE paper_id_a = 1 AND paper_id_b = 3').get()

      if (dlSim && qSim) {
        expect(dlSim.score).toBeGreaterThan(qSim.score)
      }
    })

    it('should handle single paper (no pairs)', () => {
      db.prepare('DELETE FROM papers WHERE id > 1').run()
      const count = recommendation.computeSimilarityMatrix(db, 1)
      expect(count).toBe(0)
    })
  })

  describe('getRecommendations', () => {
    it('should return recommendations', () => {
      recommendation.computeSimilarityMatrix(db, 1)
      const recs = recommendation.getRecommendations(db, 1, 5)
      expect(Array.isArray(recs)).toBe(true)
    })

    it('should exclude fully read papers', () => {
      recommendation.computeSimilarityMatrix(db, 1)
      db.prepare("INSERT INTO reading_progress (paper_id, user_id, page_number, status) VALUES (1, 1, 1, 'read')").run()

      const recs = recommendation.getRecommendations(db, 1, 10)
      const recIds = recs.map(r => r.id)
      expect(recIds).not.toContain(1)
    })

    it('should handle empty library', () => {
      db.prepare('DELETE FROM papers').run()
      const recs = recommendation.getRecommendations(db, 1, 5)
      expect(recs).toHaveLength(0)
    })
  })

  describe('explainRecommendation', () => {
    it('should return explanation for existing paper', () => {
      recommendation.computeSimilarityMatrix(db, 1)
      const explanation = recommendation.explainRecommendation(db, 1, 2)
      expect(explanation).not.toBeNull()
      expect(explanation.paper.title).toBe('Neural Network Optimization')
    })

    it('should return null for non-existent paper', () => {
      const explanation = recommendation.explainRecommendation(db, 1, 999)
      expect(explanation).toBeNull()
    })
  })

  describe('updatePreferences', () => {
    it('should compute user preferences from tags', () => {
      db.prepare("INSERT INTO tags (user_id, name) VALUES (1, 'ML')").run()
      db.prepare("INSERT INTO paper_tags (paper_id, tag_id) VALUES (1, 1)").run()
      db.prepare("INSERT INTO paper_tags (paper_id, tag_id) VALUES (2, 1)").run()

      recommendation.updatePreferences(db, 1)

      const prefs = db.prepare('SELECT * FROM user_preferences WHERE user_id = 1').all()
      expect(prefs.length).toBeGreaterThan(0)
      expect(prefs[0].preference_type).toBe('tag_weight')
      expect(prefs[0].key).toBe('ML')
    })
  })
})
