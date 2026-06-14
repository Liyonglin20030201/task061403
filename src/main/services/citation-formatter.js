/**
 * 文献引用格式化引擎
 * 支持 APA, MLA, GB/T 7714 格式生成，以及 BibTeX/EndNote 导出
 */

function formatAuthors(authorsJson, format) {
  let authors = []
  try {
    authors = typeof authorsJson === 'string' ? JSON.parse(authorsJson) : (authorsJson || [])
  } catch { return '' }
  if (!authors || authors.length === 0) return ''

  if (format === 'apa') {
    if (authors.length === 1) {
      return formatAuthorAPA(authors[0])
    } else if (authors.length === 2) {
      return `${formatAuthorAPA(authors[0])}, & ${formatAuthorAPA(authors[1])}`
    } else if (authors.length <= 20) {
      const parts = authors.slice(0, -1).map(a => formatAuthorAPA(a))
      return `${parts.join(', ')}, & ${formatAuthorAPA(authors[authors.length - 1])}`
    } else {
      const parts = authors.slice(0, 19).map(a => formatAuthorAPA(a))
      return `${parts.join(', ')}, ... ${formatAuthorAPA(authors[authors.length - 1])}`
    }
  }

  if (format === 'mla') {
    if (authors.length === 1) {
      return formatAuthorMLA(authors[0])
    } else if (authors.length === 2) {
      return `${formatAuthorMLA(authors[0])}, and ${formatAuthorMLA(authors[1], true)}`
    } else {
      return `${formatAuthorMLA(authors[0])}, et al.`
    }
  }

  if (format === 'gbt7714') {
    if (authors.length <= 3) {
      return authors.join(', ')
    } else {
      return `${authors.slice(0, 3).join(', ')}, 等`
    }
  }

  return authors.join(', ')
}

function formatAuthorAPA(name) {
  if (isChinese(name)) return name
  const parts = name.split(/[,\s]+/).filter(Boolean)
  if (parts.length === 1) return parts[0]
  if (name.includes(',')) {
    return name.trim()
  }
  const lastName = parts[parts.length - 1]
  const initials = parts.slice(0, -1).map(p => p[0].toUpperCase() + '.').join(' ')
  return `${lastName}, ${initials}`
}

function formatAuthorMLA(name, firstNameFirst = false) {
  if (isChinese(name)) return name
  const parts = name.split(/[,\s]+/).filter(Boolean)
  if (parts.length === 1) return parts[0]
  if (firstNameFirst) {
    if (name.includes(',')) {
      const [last, ...first] = name.split(',').map(s => s.trim())
      return `${first.join(' ')} ${last}`
    }
    return name
  }
  if (name.includes(',')) return name.trim()
  const lastName = parts[parts.length - 1]
  const firstName = parts.slice(0, -1).join(' ')
  return `${lastName}, ${firstName}`
}

function isChinese(str) {
  return /[一-龥]/.test(str)
}

function formatAPA(paper) {
  const parts = []
  const authorStr = formatAuthors(paper.authors, 'apa')
  if (authorStr) parts.push(authorStr)
  if (paper.year) parts.push(`(${paper.year}).`)
  else parts.push('(n.d.).')
  if (paper.title) parts.push(`${paper.title}.`)

  if (paper.citation_type === 'article' || !paper.citation_type) {
    if (paper.journal) {
      let journalPart = `*${paper.journal}*`
      if (paper.volume) journalPart += `, *${paper.volume}*`
      if (paper.issue) journalPart += `(${paper.issue})`
      if (paper.pages) journalPart += `, ${paper.pages}`
      parts.push(journalPart + '.')
    }
  } else if (paper.citation_type === 'book') {
    if (paper.publisher) parts.push(`${paper.publisher}.`)
  } else if (paper.citation_type === 'conference') {
    if (paper.journal) parts.push(`In *${paper.journal}*`)
    if (paper.pages) parts.push(`(pp. ${paper.pages}).`)
    if (paper.publisher) parts.push(paper.publisher + '.')
  }

  if (paper.doi) parts.push(`https://doi.org/${paper.doi}`)
  else if (paper.url) parts.push(paper.url)

  return parts.join(' ')
}

function formatMLA(paper) {
  const parts = []
  const authorStr = formatAuthors(paper.authors, 'mla')
  if (authorStr) parts.push(authorStr + '.')

  if (paper.title) parts.push(`"${paper.title}."`)

  if (paper.citation_type === 'article' || !paper.citation_type) {
    if (paper.journal) {
      let journalPart = `*${paper.journal}*`
      if (paper.volume) journalPart += `, vol. ${paper.volume}`
      if (paper.issue) journalPart += `, no. ${paper.issue}`
      if (paper.year) journalPart += `, ${paper.year}`
      if (paper.pages) journalPart += `, pp. ${paper.pages}`
      parts.push(journalPart + '.')
    }
  } else if (paper.citation_type === 'book') {
    if (paper.publisher) parts.push(`${paper.publisher},`)
    if (paper.year) parts.push(`${paper.year}.`)
  }

  if (paper.doi) parts.push(`doi:${paper.doi}.`)

  return parts.join(' ')
}

function formatGBT7714(paper) {
  const parts = []
  const authorStr = formatAuthors(paper.authors, 'gbt7714')
  if (authorStr) parts.push(authorStr + '.')

  if (paper.title) parts.push(`${paper.title}`)

  const typeMap = { article: 'J', book: 'M', conference: 'C', thesis: 'D', report: 'R', webpage: 'EB/OL' }
  const typeLabel = typeMap[paper.citation_type] || 'J'

  if (paper.citation_type === 'article' || !paper.citation_type) {
    parts.push(`[${typeLabel}].`)
    if (paper.journal) {
      let journalPart = paper.journal
      if (paper.year) journalPart += `, ${paper.year}`
      if (paper.volume) journalPart += `, ${paper.volume}`
      if (paper.issue) journalPart += `(${paper.issue})`
      if (paper.pages) journalPart += `: ${paper.pages}`
      parts.push(journalPart + '.')
    }
  } else if (paper.citation_type === 'book') {
    parts.push(`[${typeLabel}].`)
    if (paper.publisher) {
      let pubPart = ''
      if (paper.year) pubPart += `${paper.year}: `
      pubPart += paper.publisher
      parts.push(pubPart + '.')
    }
  } else if (paper.citation_type === 'conference') {
    parts.push(`[${typeLabel}].`)
    if (paper.journal) parts.push(paper.journal + ',')
    if (paper.year) parts.push(paper.year + '.')
    if (paper.pages) parts.push(paper.pages + '.')
  } else {
    parts.push(`[${typeLabel}].`)
    if (paper.publisher) parts.push(paper.publisher + ',')
    if (paper.year) parts.push(paper.year + '.')
  }

  if (paper.doi) parts.push(`DOI:${paper.doi}.`)

  return parts.join(' ')
}

function generateBibTeXKey(paper) {
  let key = ''
  try {
    const authors = typeof paper.authors === 'string' ? JSON.parse(paper.authors) : (paper.authors || [])
    if (authors.length > 0) {
      const firstAuthor = authors[0].split(/[,\s]+/)[0].toLowerCase()
      key += firstAuthor.replace(/[^a-z一-龥]/g, '')
    }
  } catch { key += 'unknown' }
  key += paper.year || 'nd'
  if (paper.title) {
    const firstWord = paper.title.split(/\s+/)[0].toLowerCase().replace(/[^a-z一-龥]/g, '')
    key += firstWord
  }
  return key || 'ref'
}

function exportBibTeX(papers) {
  const entries = papers.map(paper => {
    const typeMap = { article: 'article', book: 'book', conference: 'inproceedings', thesis: 'phdthesis', report: 'techreport' }
    const bibType = typeMap[paper.citation_type] || 'article'
    const key = generateBibTeXKey(paper)

    const fields = []
    if (paper.title) fields.push(`  title = {${escapeBibTeX(paper.title)}}`)
    try {
      const authors = typeof paper.authors === 'string' ? JSON.parse(paper.authors) : (paper.authors || [])
      if (authors.length > 0) fields.push(`  author = {${authors.map(escapeBibTeX).join(' and ')}}`)
    } catch {}
    if (paper.year) fields.push(`  year = {${paper.year}}`)
    if (paper.journal) fields.push(`  journal = {${escapeBibTeX(paper.journal)}}`)
    if (paper.volume) fields.push(`  volume = {${paper.volume}}`)
    if (paper.issue) fields.push(`  number = {${paper.issue}}`)
    if (paper.pages) fields.push(`  pages = {${paper.pages}}`)
    if (paper.publisher) fields.push(`  publisher = {${escapeBibTeX(paper.publisher)}}`)
    if (paper.doi) fields.push(`  doi = {${paper.doi}}`)
    if (paper.url) fields.push(`  url = {${paper.url}}`)

    return `@${bibType}{${key},\n${fields.join(',\n')}\n}`
  })

  return entries.join('\n\n')
}

function escapeBibTeX(str) {
  if (!str) return ''
  return str.replace(/([&%$#_{}~^])/g, '\\$1')
}

function exportEndNote(papers) {
  const entries = papers.map(paper => {
    const lines = []
    const typeMap = { article: 'Journal Article', book: 'Book', conference: 'Conference Paper', thesis: 'Thesis', report: 'Report' }
    lines.push(`%0 ${typeMap[paper.citation_type] || 'Journal Article'}`)
    if (paper.title) lines.push(`%T ${paper.title}`)
    try {
      const authors = typeof paper.authors === 'string' ? JSON.parse(paper.authors) : (paper.authors || [])
      authors.forEach(a => lines.push(`%A ${a}`))
    } catch {}
    if (paper.year) lines.push(`%D ${paper.year}`)
    if (paper.journal) lines.push(`%J ${paper.journal}`)
    if (paper.volume) lines.push(`%V ${paper.volume}`)
    if (paper.issue) lines.push(`%N ${paper.issue}`)
    if (paper.pages) lines.push(`%P ${paper.pages}`)
    if (paper.publisher) lines.push(`%I ${paper.publisher}`)
    if (paper.doi) lines.push(`%R ${paper.doi}`)
    if (paper.url) lines.push(`%U ${paper.url}`)
    return lines.join('\n')
  })

  return entries.join('\n\n')
}

function format(paper, formatType) {
  switch (formatType) {
    case 'apa': return formatAPA(paper)
    case 'mla': return formatMLA(paper)
    case 'gbt7714': return formatGBT7714(paper)
    default: return formatAPA(paper)
  }
}

module.exports = { format, formatAPA, formatMLA, formatGBT7714, exportBibTeX, exportEndNote }
