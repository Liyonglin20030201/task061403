const { describe, it, expect, beforeAll, afterAll } = require('vitest')
const crypto = require('crypto')
const path = require('path')
const fs = require('fs')
const dedup = require('../src/main/services/dedup')

describe('Dedup Service', () => {
  const testDir = path.join(__dirname, 'test-dedup-dir')

  beforeAll(() => {
    if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true })
  })

  afterAll(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  describe('computeHash', () => {
    it('should produce consistent SHA-256 hash', () => {
      const buffer = Buffer.from('hello world')
      const hash = dedup.computeHash(buffer)
      const expected = crypto.createHash('sha256').update(buffer).digest('hex')
      expect(hash).toBe(expected)
    })

    it('should produce different hash for different content', () => {
      const hash1 = dedup.computeHash(Buffer.from('file1'))
      const hash2 = dedup.computeHash(Buffer.from('file2'))
      expect(hash1).not.toBe(hash2)
    })
  })

  describe('resolveFileName', () => {
    it('should return original name if no conflict', () => {
      const result = dedup.resolveFileName(testDir, 'new-paper.pdf')
      expect(result).toBe('new-paper.pdf')
    })

    it('should append counter for existing file', () => {
      fs.writeFileSync(path.join(testDir, 'existing.pdf'), 'content')
      const result = dedup.resolveFileName(testDir, 'existing.pdf')
      expect(result).toBe('existing_1.pdf')
    })

    it('should increment counter for multiple conflicts', () => {
      fs.writeFileSync(path.join(testDir, 'multi.pdf'), 'v1')
      fs.writeFileSync(path.join(testDir, 'multi_1.pdf'), 'v2')
      const result = dedup.resolveFileName(testDir, 'multi.pdf')
      expect(result).toBe('multi_2.pdf')
    })
  })
})
