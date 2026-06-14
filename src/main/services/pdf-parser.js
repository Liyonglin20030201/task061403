const pdf = require('pdf-parse')
const fs = require('fs')
const { promisify } = require('util')
const readFileAsync = promisify(fs.readFile)

const PARSE_TIMEOUT_MS = 15000

const NOISE_LINE_PATTERNS = [
  /^\d+$/,
  /^(abstract|introduction|keywords|references|acknowledgements?|contents?|table of contents)/i,
  /^(page|vol|volume|issue|chapter|section)\s*\d/i,
  /^https?:\/\//i,
  /^(doi|isbn|issn)[:\s]/i,
  /^[\d\s.\-/]+$/,
  /^(submitted|accepted|received|published|revised)\s/i
]

const AUTHOR_PATTERNS = [
  /(?:authors?|by|written\s+by)[:\s]+(.+)/i,
  /^([A-Z][a-z]+(?:\s+[A-Z]\.?\s*)?[A-Z][a-z]+(?:\s*[,;&]\s*[A-Z][a-z]+(?:\s+[A-Z]\.?\s*)?[A-Z][a-z]+)+)/m,
  /([A-Z][a-z]+\s+[A-Z][a-z]+(?:\s*,\s*[A-Z][a-z]+\s+[A-Z][a-z]+){1,})/,
  /^([一-龥]{2,4}(?:[,，、\s]+[一-龥]{2,4})+)/m
]

const YEAR_PATTERNS = [
  /(?:published|copyright|©|year)[:\s]*(\d{4})/i,
  /\((\d{4})\)/,
  /,\s*(\d{4})\s*[.。]/,
  /\b((?:19|20)\d{2})\b/
]

/**
 * 解析 PDF 文件，有超时保护。
 * 无论成功、失败或超时，始终返回结果对象，绝不抛出异常。
 */
async function parse(filePath) {
  let buffer
  try {
    buffer = await readFileAsync(filePath)
  } catch (err) {
    return {
      title: null,
      authors: null,
      year: null,
      pageCount: 0,
      fullText: '',
      parseError: `文件读取失败: ${err.message}`
    }
  }

  let timer
  let timedOut = false

  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => {
      timedOut = true
      resolve({
        title: null,
        authors: null,
        year: null,
        pageCount: 0,
        fullText: '',
        parseError: `解析超时 (>${PARSE_TIMEOUT_MS}ms)`
      })
    }, PARSE_TIMEOUT_MS)
  })

  const parsePromise = doParse(buffer).then((result) => {
    if (timedOut) return null
    clearTimeout(timer)
    return result
  }).catch((err) => {
    if (timedOut) return null
    clearTimeout(timer)
    return {
      title: null,
      authors: null,
      year: null,
      pageCount: 0,
      fullText: '',
      parseError: `解析异常: ${err.message}`
    }
  })

  const result = await Promise.race([parsePromise, timeoutPromise])
  return result
}

async function doParse(buffer) {
  const options = {
    max: 5,
    pagerender: null
  }

  let data
  try {
    data = await pdf(buffer, options)
  } catch (err) {
    return {
      title: null,
      authors: null,
      year: null,
      pageCount: 0,
      fullText: '',
      parseError: `PDF 库解析出错: ${err.message}`
    }
  }

  if (!data || (!data.text && !data.info)) {
    return {
      title: null,
      authors: null,
      year: null,
      pageCount: data ? data.numpages : 0,
      fullText: '',
      parseError: '无法提取文本内容'
    }
  }

  const title = extractTitle(data)
  const authors = extractAuthors(data)
  const year = extractYear(data)

  return {
    title,
    authors,
    year,
    pageCount: data.numpages || 0,
    fullText: (data.text || '').slice(0, 100000)
  }
}

function extractTitle(data) {
  if (data.info && data.info.Title) {
    const metaTitle = data.info.Title.trim()
    if (metaTitle.length >= 5 && metaTitle.length <= 300 && !/^untitled/i.test(metaTitle)) {
      return metaTitle
    }
  }

  const text = data.text || ''
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0)

  const candidates = []
  for (const line of lines.slice(0, 20)) {
    if (line.length < 8 || line.length > 300) continue
    if (isNoiseLine(line)) continue

    let score = 0
    if (line.length >= 20 && line.length <= 150) score += 3
    if (/^[A-Z]/.test(line)) score += 2
    if (/^[一-龥]/.test(line)) score += 2
    if (!/[.。]$/.test(line)) score += 1
    if (/[:\-：—]/.test(line)) score += 1

    candidates.push({ text: line, score })
  }

  if (candidates.length === 0) return null

  candidates.sort((a, b) => b.score - a.score)
  return candidates[0].text
}

function extractAuthors(data) {
  if (data.info && data.info.Author) {
    const raw = data.info.Author.trim()
    if (raw.length > 2 && !/^unknown/i.test(raw)) {
      const authors = raw.split(/[,;，；&]/).map(a => a.trim()).filter(a => a.length >= 2)
      if (authors.length > 0) return authors
    }
  }

  const text = (data.text || '').slice(0, 5000)
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0)

  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const line = lines[i]
    for (const pattern of AUTHOR_PATTERNS) {
      const match = line.match(pattern)
      if (match && match[1]) {
        const authors = match[1]
          .split(/[,;，；&、]/)
          .map(a => a.trim())
          .filter(a => a.length >= 2 && a.length <= 40)
        if (authors.length >= 1 && authors.length <= 20) {
          return authors
        }
      }
    }
  }

  const titleLine = extractTitle(data)
  if (titleLine) {
    const titleIdx = lines.indexOf(titleLine)
    if (titleIdx >= 0 && titleIdx + 1 < lines.length) {
      const nextLine = lines[titleIdx + 1]
      if (nextLine && !isNoiseLine(nextLine) && nextLine.length <= 200) {
        const possibleAuthors = nextLine
          .split(/[,;，；&、]/)
          .map(a => a.trim())
          .filter(a => a.length >= 2 && a.length <= 40 && !/^\d/.test(a))
        if (possibleAuthors.length >= 1 && possibleAuthors.length <= 15) {
          return possibleAuthors
        }
      }
    }
  }

  return null
}

function extractYear(data) {
  if (data.info) {
    if (data.info.CreationDate) {
      const match = data.info.CreationDate.match(/D:(\d{4})/)
      if (match) {
        const y = parseInt(match[1])
        if (isValidYear(y)) return y
      }
    }
    if (data.info.ModDate) {
      const match = data.info.ModDate.match(/D:(\d{4})/)
      if (match) {
        const y = parseInt(match[1])
        if (isValidYear(y)) return y
      }
    }
  }

  const text = (data.text || '').slice(0, 8000)
  for (const pattern of YEAR_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      const y = parseInt(match[1])
      if (isValidYear(y)) return y
    }
  }

  const allYears = text.match(/\b(19|20)\d{2}\b/g)
  if (allYears && allYears.length > 0) {
    const yearCounts = {}
    for (const ys of allYears) {
      const yn = parseInt(ys)
      if (isValidYear(yn)) {
        yearCounts[yn] = (yearCounts[yn] || 0) + 1
      }
    }
    const sorted = Object.entries(yearCounts).sort((a, b) => b[1] - a[1])
    if (sorted.length > 0) return parseInt(sorted[0][0])
  }

  return null
}

function isNoiseLine(line) {
  return NOISE_LINE_PATTERNS.some(p => p.test(line))
}

function isValidYear(y) {
  return y >= 1900 && y <= new Date().getFullYear() + 1
}

module.exports = { parse, extractTitle, extractAuthors, extractYear }
