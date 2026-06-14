const { describe, it, expect, beforeAll, afterAll } = require('vitest')
const path = require('path')
const fs = require('fs')
const encryption = require('../src/main/services/encryption')

describe('Encryption Service', () => {
  const testDir = path.join(__dirname, 'test-encrypt-dir')

  beforeAll(() => {
    if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true })
  })

  afterAll(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  describe('encrypt/decrypt text', () => {
    it('should encrypt and decrypt correctly', () => {
      const plaintext = '这是一段需要加密的论文摘要'
      const password = 'my-secret-password'

      const encrypted = encryption.encrypt(plaintext, password)
      expect(encrypted.encrypted).not.toBe(plaintext)
      expect(encrypted.salt).toBeDefined()
      expect(encrypted.iv).toBeDefined()
      expect(encrypted.tag).toBeDefined()

      const decrypted = encryption.decrypt(encrypted, password)
      expect(decrypted).toBe(plaintext)
    })

    it('should fail with wrong password', () => {
      const plaintext = 'secret data'
      const encrypted = encryption.encrypt(plaintext, 'correct-password')

      expect(() => {
        encryption.decrypt(encrypted, 'wrong-password')
      }).toThrow()
    })

    it('should produce different ciphertext for same plaintext', () => {
      const plaintext = 'same content'
      const e1 = encryption.encrypt(plaintext, 'pass')
      const e2 = encryption.encrypt(plaintext, 'pass')
      expect(e1.encrypted).not.toBe(e2.encrypted)
    })
  })

  describe('file encryption', () => {
    it('should encrypt and decrypt a file', () => {
      const inputFile = path.join(testDir, 'input.txt')
      const encryptedFile = path.join(testDir, 'input.enc')
      const outputFile = path.join(testDir, 'output.txt')
      const password = 'file-password'

      fs.writeFileSync(inputFile, 'PDF binary content here 论文内容')

      encryption.encryptFile(inputFile, encryptedFile, password)
      expect(fs.existsSync(encryptedFile)).toBe(true)

      const encContent = fs.readFileSync(encryptedFile)
      expect(encContent.toString()).not.toContain('PDF binary content')

      encryption.decryptFile(encryptedFile, outputFile, password)
      const result = fs.readFileSync(outputFile, 'utf-8')
      expect(result).toBe('PDF binary content here 论文内容')
    })
  })
})
