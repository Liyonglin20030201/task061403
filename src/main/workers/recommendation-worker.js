const { parentPort, workerData } = require('worker_threads')

const { documents } = workerData

function tokenize(text) {
  if (!text) return []
  const cleaned = text.toLowerCase().replace(/[^\w\s一-龥]/g, ' ')
  return cleaned.split(/\s+/).filter(t => t.length > 1)
}

function computeTFIDF(docs) {
  const df = {}
  const tfs = []
  const N = docs.length

  for (const doc of docs) {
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

  return tfs.map(({ id, tf }) => {
    const vector = {}
    for (const token in tf) {
      const idf = Math.log(N / (df[token] || 1))
      if (idf > 0.5) {
        vector[token] = tf[token] * idf
      }
    }
    return { id, vector }
  })
}

function cosineSimilarity(vecA, vecB) {
  let dot = 0, magA = 0, magB = 0
  for (const key in vecA) {
    magA += vecA[key] * vecA[key]
    if (key in vecB) dot += vecA[key] * vecB[key]
  }
  for (const key in vecB) {
    magB += vecB[key] * vecB[key]
  }
  magA = Math.sqrt(magA)
  magB = Math.sqrt(magB)
  if (magA === 0 || magB === 0) return 0
  return dot / (magA * magB)
}

const vectors = computeTFIDF(documents)
const results = []

for (let i = 0; i < vectors.length; i++) {
  for (let j = i + 1; j < vectors.length; j++) {
    const score = cosineSimilarity(vectors[i].vector, vectors[j].vector)
    if (score > 0.05) {
      results.push({ a: vectors[i].id, b: vectors[j].id, score: Math.round(score * 1000) / 1000 })
    }
  }

  if (i % 50 === 0) {
    parentPort.postMessage({ type: 'progress', current: i, total: vectors.length })
  }
}

parentPort.postMessage({ type: 'complete', results })
