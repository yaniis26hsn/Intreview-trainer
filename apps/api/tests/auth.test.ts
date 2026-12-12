import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    refreshToken: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}))

vi.mock("jose", () => ({
  SignJWT: vi.fn().mockImplementation(() => ({
    setProtectedHeader: vi.fn().mockReturnThis(),
    setExpirationTime: vi.fn().mockReturnThis(),
    sign: vi.fn().mockResolvedValue("fake-token"),
  })),
  jwtVerify: vi.fn().mockResolvedValue({ payload: { sub: "user-1", email: "test@example.com", jti: "jti-1" } }),
}))

vi.mock("argon2", () => ({
  default: {
    hash: vi.fn().mockResolvedValue("hashed-password"),
    verify: vi.fn().mockResolvedValue(true),
    argon2id: "argon2id",
  },
}))

describe("POST /api/v1/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("registers a new user", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.user.create).mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      name: "Test User",
      passwordHash: "hashed-password",
      createdAt: new Date(),
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "test@example.com", name: "Test User", password: "password12345" })
      .expect(201)

    expect(res.body.user.id).toBe("user-1")
    expect(res.body.user.email).toBe("test@example.com")
    expect(res.body.user.name).toBe("Test User")
    expect(res.body.user.createdAt).toBeDefined()
  })

  it("rejects duplicate email", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      name: "Test User",
      passwordHash: "hash",
      createdAt: new Date(),
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "test@example.com", name: "Test User", password: "password12345" })
      .expect(409)
  })

  it("rejects invalid input", async () => {
    const app = createApp()
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "invalid", name: "Test", password: "short" })
      .expect(400)
  })
})

describe("POST /api/v1/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("logs in a user and sets cookies", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      name: "Test User",
      passwordHash: "hashed-password",
      createdAt: new Date(),
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "test@example.com", password: "password12345" })
      .expect(200)

    expect(res.body.user.id).toBe("user-1")
    expect(res.body.user.email).toBe("test@example.com")
    expect(res.body.user.name).toBe("Test User")
    expect(res.headers["set-cookie"]).toBeDefined()
    expect(res.headers["set-cookie"][0]).toContain("at=")
    expect(res.headers["set-cookie"][1]).toContain("rt=")
  })

  it("rejects invalid credentials", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "test@example.com", password: "wrong" })
      .expect(401)
  })
})
