import { randomBytes, createCipheriv, createDecipheriv } from "crypto"

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 12

function getMasterKey(): Buffer {
  const hex = process.env.KEY_ENCRYPTION_SECRET
  if (!hex || hex.length !== 64) {
    throw new Error("KEY_ENCRYPTION_SECRET must be exactly 64 hex characters")
  }
  return Buffer.from(hex, "hex")
}

export interface EncryptedSecret {
  ciphertext: string
  iv: string
  tag: string
}

export function encrypt(plaintext: string): EncryptedSecret {
  const key = getMasterKey()
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  cipher.setAutoPadding(false)
  const padded = Buffer.concat([
    Buffer.from(plaintext, "utf8"),
    Buffer.alloc(16 - (plaintext.length % 16), 0),
  ])
  const ciphertext = Buffer.concat([cipher.update(padded), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  }
}

export function decrypt(secret: EncryptedSecret): string {
  const key = getMasterKey()
  const iv = Buffer.from(secret.iv, "base64")
  const tag = Buffer.from(secret.tag, "base64")
  const ciphertext = Buffer.from(secret.ciphertext, "base64")
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  return plaintext.toString("utf8").replace(/\0+$/, "")
}

export function keyLast4(plaintext: string): string {
  return plaintext.slice(-4).padStart(4, "•")
}
