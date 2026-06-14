const { describe, it, expect } = require('vitest')
const path = require('path')

// Mock pdf-parse
const mockPdfParse = vi.fn()
vi.mock('pdf-parse', () => ({ default: mockPdfParse }))

describe('PDF Parser', () => {
  const { extractTitle, extractAuthors, extractYear } = require('../src/main/services/pdf-parser')

  describe('extractTitle', () => {
    it('should extract title from PDF info metadata', () => {
      const data = {
        info: { Title: 'Deep Learning for NLP' },
        text: 'some text'
      }
      expect(extractTitle(data)).toBe('Deep Learning for NLP')
    })

    it('should extract title from first meaningful line', () => {
      const data = {
        info: {},
        text: '\n\nAttention Is All You Need\nAbstract\nThis paper...'
      }
      expect(extractTitle(data)).toBe('Attention Is All You Need')
    })

    it('should skip short or numeric lines', () => {
      const data = {
        info: {},
        text: '1\n2\n3\nA Proper Title With Good Length\nMore text'
      }
      expect(extractTitle(data)).toBe('A Proper Title With Good Length')
    })

    it('should return null if no title found', () => {
      const data = { info: {}, text: '' }
      expect(extractTitle(data)).toBeNull()
    })
  })

  describe('extractAuthors', () => {
    it('should extract authors from PDF info', () => {
      const data = {
        info: { Author: 'John Smith, Jane Doe' },
        text: ''
      }
      expect(extractAuthors(data)).toEqual(['John Smith', 'Jane Doe'])
    })

    it('should extract authors from text with "Authors:" prefix', () => {
      const data = {
        info: {},
        text: 'Title\nAuthors: Alice Wang, Bob Chen\nAbstract'
      }
      const authors = extractAuthors(data)
      expect(authors).toContain('Alice Wang')
      expect(authors).toContain('Bob Chen')
    })

    it('should return null if no authors found', () => {
      const data = { info: {}, text: '12345' }
      expect(extractAuthors(data)).toBeNull()
    })
  })

  describe('extractYear', () => {
    it('should extract year from CreationDate', () => {
      const data = {
        info: { CreationDate: "D:20230615120000" },
        text: ''
      }
      expect(extractYear(data)).toBe(2023)
    })

    it('should extract year from text', () => {
      const data = {
        info: {},
        text: 'Published in 2021, this paper...'
      }
      expect(extractYear(data)).toBe(2021)
    })

    it('should reject invalid years', () => {
      const data = {
        info: {},
        text: 'Page 1234 of something'
      }
      expect(extractYear(data)).toBeNull()
    })
  })
})
