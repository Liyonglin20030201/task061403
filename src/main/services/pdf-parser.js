const pdf = require('pdf-parse')
const fs = require('fs')

const TITLE_PATTERNS = [
  /^title[:\s]+(.+)/im,
  /^(.{10,200})$/m
]

const AUTHOR_PATTERNS = [
  /(?:authors?|by)[:\s]+(.+)/i,
  /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+(?:\s*,\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)*)/
]

const YEAR_PATTERNS = [
  /\b((?:19|20)\d{2})\b/,
  /(?:published|copyright|©)\s*(\d{4})/i
]

async function parse(filePath) {
  const buffer = fs.readFileSync(filePath)
  const options = {
    max: 10, // 只解析前10页提取元数据，避免大文件卡顿
    pagerender: null
  }

  const data = await pdf(buffer, options)

  const title = extractTitle(data)
  const authors = extractAuthors(data)
  const year = extractYear(data)

  return {
    title,
    authors,
    year,
    pageCount: data.numpages,
    fullText: data.text
  }
}

function extractTitle(data) {
  if (data.info && data.info.Title && data.info.Title.trim()) {
    return data.info.Title.trim()
  }

  const text = data.text || ''
  const lines = text.split('\n').filter(l => l.trim().length > 0)

  for (const line of lines.slice(0, 10)) {
    const trimmed = line.trim()
    if (trimmed.length >= 10 && trimmed.length <= 200) {
      if (!/^\d+$/.test(trimmed) && !/^(abstract|introduction|keywords)/i.test(trimmed)) {
        return trimmed
      }
    }
  }

  return null
}

function extractAuthors(data) {
  if (data.info && data.info.Author) {
    const authors = data.info.Author.split(/[,;，；]/).map(a => a.trim()).filter(Boolean)
    if (authors.length > 0) return authors
  }

  const text = (data.text || '').slice(0, 3000)
  for (const pattern of AUTHOR_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      return match[1].split(/[,;，；]/).map(a => a.trim()).filter(a => a.length > 2)
    }
  }

  return null
}

function extractYear(data) {
  if (data.info && data.info.CreationDate) {
    const match = data.info.CreationDate.match(/(\d{4})/)
    if (match) return parseInt(match[1])
  }

  const text = (data.text || '').slice(0, 5000)
  for (const pattern of YEAR_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      const year = parseInt(match[1])
      if (year >= 1900 && year <= new Date().getFullYear() + 1) {
        return year
      }
    }
  }

  return null
}

module.exports = { parse, extractTitle, extractAuthors, extractYear }
