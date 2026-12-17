import { createHash, createHmac } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { env } from "../config/env.ts"
import { AppError } from "../middleware/error.middleware.ts"

export interface StorageDriver {
  put(_key: string, _data: Buffer, _contentType: string): Promise<void>
  get(_key: string): Promise<Buffer>
  delete(_key: string): Promise<void>
  exists(_key: string): Promise<boolean>
}

const KEY_PATTERN = /^[a-zA-Z0-9/_.-]+$/

export function assertSafeKey(key: string): void {
  if (!KEY_PATTERN.test(key) || key.includes("..") || key.startsWith("/") || key.length > 300) {
    throw new AppError("INVALID_STORAGE_KEY", "Invalid storage key", 400)
  }
}

/** Local filesystem driver for development and tests. */
export class LocalStorageDriver implements StorageDriver {
  private readonly root: string

  constructor(root: string) {
    this.root = path.resolve(root)
  }

  private resolvePath(key: string): string {
    assertSafeKey(key)
    const target = path.resolve(this.root, key)
    const rootWithSep = this.root.endsWith(path.sep) ? this.root : this.root + path.sep
    if (!target.startsWith(rootWithSep)) {
      throw new AppError("INVALID_STORAGE_KEY", "Invalid storage key", 400)
    }
    return target
  }

  async put(key: string, data: Buffer, _contentType: string): Promise<void> {
    const target = this.resolvePath(key)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, data)
  }

  async get(key: string): Promise<Buffer> {
    try {
      return await readFile(this.resolvePath(key))
    } catch {
      throw new AppError("NOT_FOUND", "Stored file not found", 404)
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolvePath(key), { force: true })
  }

  async exists(key: string): Promise<boolean> {
    try {
      await readFile(this.resolvePath(key))
      return true
    } catch {
      return false
    }
  }
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest()
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex")
}

/**
 * Minimal S3/R2 driver using SigV4 path-style requests (no presigned public URLs).
 * Objects stay private: the only fetches are authenticated server-side requests.
 */
export class S3StorageDriver implements StorageDriver {
  private readonly endpoint: string
  private readonly bucket: string
  private readonly accessKey: string
  private readonly secretKey: string
  private readonly region: string

  constructor() {
    if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY || !env.S3_SECRET_KEY) {
      throw new AppError(
        "STORAGE_NOT_CONFIGURED",
        "S3 storage is not configured (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY)",
        500,
      )
    }
    this.endpoint = env.S3_ENDPOINT.replace(/\/+$/, "")
    this.bucket = env.S3_BUCKET
    this.accessKey = env.S3_ACCESS_KEY
    this.secretKey = env.S3_SECRET_KEY
    this.region = env.S3_REGION
  }

  private objectUrl(key: string): URL {
    assertSafeKey(key)
    return new URL(`${this.endpoint}/${this.bucket}/${key}`)
  }

  private async signedFetch(
    method: "PUT" | "GET" | "DELETE" | "HEAD",
    key: string,
    body?: Buffer,
    contentType?: string,
  ): Promise<Response> {
    const url = this.objectUrl(key)
    const now = new Date()
    const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
    const dateStamp = amzDate.slice(0, 8)
    const payloadHash = sha256Hex(body ?? Buffer.alloc(0))

    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    }
    if (contentType) headers["content-type"] = contentType

    const sortedHeaderNames = Object.keys(headers).sort()
    const canonicalHeaders = sortedHeaderNames
      .map((name) => `${name}:${headers[name]!.trim()}\n`)
      .join("")
    const signedHeaders = sortedHeaderNames.join(";")
    const canonicalRequest = [
      method,
      url.pathname,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n")

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n")

    const signingKey = hmac(
      hmac(hmac(hmac(`AWS4${this.secretKey}`, dateStamp), this.region), "s3"),
      "aws4_request",
    )
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex")

    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

    return fetch(url, {
      method,
      headers: { ...headers, authorization },
      body: body ? new Uint8Array(body) : undefined,
    })
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    const res = await this.signedFetch("PUT", key, data, contentType)
    if (!res.ok) {
      throw new AppError("STORAGE_ERROR", "Failed to store file", 500)
    }
  }

  async get(key: string): Promise<Buffer> {
    const res = await this.signedFetch("GET", key)
    if (!res.ok) {
      throw new AppError("NOT_FOUND", "Stored file not found", 404)
    }
    return Buffer.from(await res.arrayBuffer())
  }

  async delete(key: string): Promise<void> {
    const res = await this.signedFetch("DELETE", key)
    if (!res.ok && res.status !== 404) {
      throw new AppError("STORAGE_ERROR", "Failed to delete file", 500)
    }
  }

  async exists(key: string): Promise<boolean> {
    const res = await this.signedFetch("HEAD", key)
    return res.ok
  }
}

let driver: StorageDriver | null = null

export function getStorage(): StorageDriver {
  if (!driver) {
    driver = env.STORAGE_DRIVER === "s3"
      ? new S3StorageDriver()
      : new LocalStorageDriver(env.STORAGE_LOCAL_DIR)
  }
  return driver
}

/** Test hook to reset the cached driver after changing the environment. */
export function resetStorageDriver(): void {
  driver = null
}
