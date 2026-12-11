import { describe, it, expect, beforeEach } from "vitest"
import { encrypt, decrypt } from "../src/crypto/secret-box.ts"

describe("secret-box", () => {
  beforeEach(() => {
    process.env.KEY_ENCRYPTION_SECRET = "0000000000000000000000000000000000000000000000000000000000000000"
  })
  it("round-trips a key", () => {
    const plaintext = "sk-or-v1-abcdef1234567890"
    const encrypted = encrypt(plaintext)
    expect(encrypted.ciphertext).not.toBe(plaintext)
    expect(decrypt(encrypted)).toBe(plaintext)
  })

  it("rejects tampered ciphertext", () => {
    const plaintext = "sk-or-v1-abcdef1234567890"
    const encrypted = encrypt(plaintext)
    const tampered = {
      ...encrypted,
      ciphertext: Buffer.from(encrypted.ciphertext, "base64").toString("base64"),
    }
    // Flip a byte in the ciphertext to trigger auth-tag failure
    const buf = Buffer.from(tampered.ciphertext, "base64")
    buf[0] ^= 0xff
    tampered.ciphertext = buf.toString("base64")
    expect(() => decrypt(tampered)).toThrow()
  })
})
