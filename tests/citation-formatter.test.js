const citationFormatter = require('../src/main/services/citation-formatter')

const samplePaper = {
  title: 'Deep Learning for Natural Language Processing',
  authors: JSON.stringify(['Yann LeCun', 'Yoshua Bengio', 'Geoffrey Hinton']),
  year: 2015,
  journal: 'Nature',
  volume: '521',
  issue: '7553',
  pages: '436-444',
  publisher: 'Nature Publishing Group',
  doi: '10.1038/nature14539',
  url: 'https://www.nature.com/articles/nature14539',
  citation_type: 'article'
}

const chinesePaper = {
  title: '基于深度学习的自然语言处理研究综述',
  authors: JSON.stringify(['张三', '李四', '王五', '赵六']),
  year: 2020,
  journal: '计算机学报',
  volume: '43',
  issue: '8',
  pages: '1425-1450',
  citation_type: 'article'
}

const bookPaper = {
  title: 'Pattern Recognition and Machine Learning',
  authors: JSON.stringify(['Christopher Bishop']),
  year: 2006,
  publisher: 'Springer',
  citation_type: 'book'
}

describe('Citation Formatter', () => {
  describe('APA Format', () => {
    it('should format article with all fields', () => {
      const result = citationFormatter.formatAPA(samplePaper)
      expect(result).toContain('LeCun, Y.')
      expect(result).toContain('(2015)')
      expect(result).toContain('Deep Learning for Natural Language Processing')
      expect(result).toContain('*Nature*')
      expect(result).toContain('*521*')
      expect(result).toContain('(7553)')
      expect(result).toContain('436-444')
      expect(result).toContain('https://doi.org/10.1038/nature14539')
    })

    it('should format book type', () => {
      const result = citationFormatter.formatAPA(bookPaper)
      expect(result).toContain('Bishop')
      expect(result).toContain('(2006)')
      expect(result).toContain('Springer')
    })

    it('should handle missing year', () => {
      const result = citationFormatter.formatAPA({ ...samplePaper, year: null })
      expect(result).toContain('(n.d.)')
    })

    it('should handle Chinese authors', () => {
      const result = citationFormatter.formatAPA(chinesePaper)
      expect(result).toContain('张三')
    })
  })

  describe('MLA Format', () => {
    it('should format article with all fields', () => {
      const result = citationFormatter.formatMLA(samplePaper)
      expect(result).toContain('LeCun, Yann')
      expect(result).toContain('"Deep Learning for Natural Language Processing."')
      expect(result).toContain('*Nature*')
      expect(result).toContain('vol. 521')
      expect(result).toContain('no. 7553')
    })

    it('should handle single author', () => {
      const result = citationFormatter.formatMLA(bookPaper)
      expect(result).toContain('Bishop, Christopher')
    })
  })

  describe('GB/T 7714 Format', () => {
    it('should format article correctly', () => {
      const result = citationFormatter.formatGBT7714(samplePaper)
      expect(result).toContain('[J]')
      expect(result).toContain('Nature')
      expect(result).toContain('2015')
      expect(result).toContain('521')
    })

    it('should truncate more than 3 authors with 等', () => {
      const result = citationFormatter.formatGBT7714(chinesePaper)
      expect(result).toContain('张三')
      expect(result).toContain('李四')
      expect(result).toContain('王五')
      expect(result).toContain('等')
      expect(result).not.toContain('赵六')
    })

    it('should format book with [M] marker', () => {
      const result = citationFormatter.formatGBT7714(bookPaper)
      expect(result).toContain('[M]')
      expect(result).toContain('Springer')
    })
  })

  describe('BibTeX Export', () => {
    it('should generate valid BibTeX entry', () => {
      const result = citationFormatter.exportBibTeX([samplePaper])
      expect(result).toContain('@article{')
      expect(result).toContain('title = {')
      expect(result).toContain('author = {Yann LeCun and Yoshua Bengio and Geoffrey Hinton}')
      expect(result).toContain('year = {2015}')
      expect(result).toContain('journal = {Nature}')
      expect(result).toContain('doi = {10.1038/nature14539}')
    })

    it('should handle multiple papers', () => {
      const result = citationFormatter.exportBibTeX([samplePaper, bookPaper])
      expect(result.split('@')).toHaveLength(3)
    })

    it('should generate book type for book papers', () => {
      const result = citationFormatter.exportBibTeX([bookPaper])
      expect(result).toContain('@book{')
    })
  })

  describe('EndNote Export', () => {
    it('should generate valid EndNote entry', () => {
      const result = citationFormatter.exportEndNote([samplePaper])
      expect(result).toContain('%0 Journal Article')
      expect(result).toContain('%T Deep Learning for Natural Language Processing')
      expect(result).toContain('%A Yann LeCun')
      expect(result).toContain('%A Yoshua Bengio')
      expect(result).toContain('%D 2015')
      expect(result).toContain('%J Nature')
    })
  })

  describe('format() dispatcher', () => {
    it('should dispatch to correct formatter', () => {
      const apa = citationFormatter.format(samplePaper, 'apa')
      const mla = citationFormatter.format(samplePaper, 'mla')
      const gb = citationFormatter.format(samplePaper, 'gbt7714')
      expect(apa).not.toEqual(mla)
      expect(mla).not.toEqual(gb)
    })
  })

  describe('Edge Cases', () => {
    it('should handle paper with no authors', () => {
      const paper = { title: 'Test', year: 2020, citation_type: 'article' }
      expect(() => citationFormatter.formatAPA(paper)).not.toThrow()
      expect(() => citationFormatter.formatMLA(paper)).not.toThrow()
      expect(() => citationFormatter.formatGBT7714(paper)).not.toThrow()
    })

    it('should handle paper with no title', () => {
      const paper = { authors: JSON.stringify(['Test']), year: 2020 }
      expect(() => citationFormatter.formatAPA(paper)).not.toThrow()
    })

    it('should handle empty papers array for export', () => {
      expect(citationFormatter.exportBibTeX([])).toBe('')
      expect(citationFormatter.exportEndNote([])).toBe('')
    })
  })
})
