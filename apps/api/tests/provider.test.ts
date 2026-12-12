import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    providerConfig: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}))

vi.mock("../src/crypto/secret-box.ts", () => ({
  encrypt: vi.fn().mockReturnValue({
    ciphertext: "encrypted",
    iv: "iv",
    tag: "tag",
  }),
  keyLast4: vi.fn().mockReturnValue("1234"),
}))

vi.mock("../src/ai/resolve.ts", () => ({
  resolveProvider: vi.fn(),
}))

vi.mock("jose", () => ({
  SignJWT: vi.fn().mockImplementation(() => ({
    setProtectedHeader: vi.fn().mockReturnThis(),
    setExpirationTime: vi.fn().mockReturnThis(),
    sign: vi.fn().mockResolvedValue("fake-token"),
  })),
  jwtVerify: vi.fn().mockResolvedValue({ payload: { sub: "user-1", email: "test@example.com", jti: "jti-1" } }),
}))

describe("POST /api/v1/providers", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates a provider config", async () => {
    vi.mocked(prisma.providerConfig.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.providerConfig.create).mockResolvedValue({
      id: "provider-1",
      label: "My OpenRouter",
      preset: "OPENROUTER",
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: null,
      model: "openai/gpt-4.1-mini",
      keyCiphertext: "encrypted",
      keyIv: "iv",
      keyTag: "tag",
      keyLast4: "1234",
      isDefault: false,
      lastTestedAt: null,
      lastTestOk: null,
      lastUsedAt: null,
      createdAt: new Date(),
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/providers")
      .set("Cookie", "at=fake-token")
      .send({
        preset: "OPENROUTER",
        label: "My OpenRouter",
        apiKey: "sk-or-v1-test123456789",
        model: "openai/gpt-4.1-mini",
      })
      .expect(201)

    expect(res.body.provider.id).toBe("provider-1")
    expect(res.body.provider.keyLast4).toBe("1234")
    expect(res.body.provider.label).toBe("My OpenRouter")
    expect(vi.mocked(prisma.providerConfig.create)).toHaveBeenCalled()
  })

  it("rejects invalid input", async () => {
    const app = createApp()
    await request(app)
      .post("/api/v1/providers")
      .set("Cookie", "at=fake-token")
      .send({})
      .expect(400)
    expect(vi.mocked(prisma.providerConfig.create)).not.toHaveBeenCalled()
  })

  it("lists provider configs", async () => {
    vi.mocked(prisma.providerConfig.findMany).mockResolvedValue([
      {
        id: "provider-1",
        label: "My OpenRouter",
        preset: "OPENROUTER",
        protocol: "OPENAI_COMPATIBLE",
        baseUrl: null,
        model: "openai/gpt-4.1-mini",
        keyLast4: "1234",
        isDefault: true,
        lastTestedAt: null,
        lastTestOk: null,
        lastUsedAt: null,
        createdAt: new Date(),
      },
    ])

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/providers")
      .set("Cookie", "at=fake-token")
      .expect(200)

    expect(res.body.items).toHaveLength(1)
    expect(res.body.items[0].label).toBe("My OpenRouter")
  })

  it("deletes a provider", async () => {
    vi.mocked(prisma.providerConfig.findFirst).mockResolvedValue({
      id: "provider-1",
      label: "My OpenRouter",
      preset: "OPENROUTER",
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: null,
      model: "openai/gpt-4.1-mini",
      keyCiphertext: "encrypted",
      keyIv: "iv",
      keyTag: "tag",
      keyLast4: "1234",
      isDefault: false,
      userId: "user-1",
    })
    vi.mocked(prisma.providerConfig.delete).mockResolvedValue({})

    const app = createApp()
    const res = await request(app)
      .delete("/api/v1/providers/provider-1")
      .set("Cookie", "at=fake-token")
      .expect(204)

    expect(res.status).toBe(204)
    expect(vi.mocked(prisma.providerConfig.delete)).toHaveBeenCalledWith({
      where: { id: "provider-1" },
    })
  })

  it("updates a provider", async () => {
    vi.mocked(prisma.providerConfig.findFirst).mockResolvedValue({
      id: "provider-1",
      label: "My OpenRouter",
      preset: "OPENROUTER",
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: null,
      model: "openai/gpt-4.1-mini",
      keyCiphertext: "encrypted",
      keyIv: "iv",
      keyTag: "tag",
      keyLast4: "1234",
      isDefault: false,
      userId: "user-1",
    })
    vi.mocked(prisma.providerConfig.update).mockResolvedValue({
      id: "provider-1",
      label: "Updated OpenRouter",
      preset: "OPENROUTER",
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: null,
      model: "openai/gpt-4.1-mini",
      keyCiphertext: "encrypted",
      keyIv: "iv",
      keyTag: "tag",
      keyLast4: "1234",
      isDefault: false,
      lastTestedAt: null,
      lastTestOk: null,
      createdAt: new Date(),
    })

    const app = createApp()
    const res = await request(app)
      .patch("/api/v1/providers/provider-1")
      .set("Cookie", "at=fake-token")
      .send({ label: "Updated OpenRouter" })
      .expect(200)

    expect(res.body.provider.label).toBe("Updated OpenRouter")
  })
})
