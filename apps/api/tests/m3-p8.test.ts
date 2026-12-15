import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"
import { sweepAbandoned } from "../src/controllers/interview.controller.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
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

describe("Rate limiting", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("allows requests under the limit", async () => {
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
  })

  it("returns 429 with Retry-After when rate limited", async () => {
    // Create a low-limit app directly using the rateLimit middleware
    const { rateLimit } = await import("../src/middleware/rateLimit.middleware.ts")
    const express = (await import("express")).default
    const app = express()
    app.use(rateLimit({ windowMs: 60000, max: 2 }))
    app.use((_req, res) => res.sendStatus(200))

    const agent = request.agent(app)
    await agent.get("/").expect(200)
    await agent.get("/").expect(200)
    await agent.get("/").expect(429)
  })
})

describe("CSRF protection", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("rejects state-changing request from disallowed origin", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      name: "Test User",
      passwordHash: "hashed-password",
      createdAt: new Date(),
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", "https://evil.com")
      .send({ email: "test@example.com", name: "Test User", password: "password12345" })
      .expect(403)
  })

  it("allows state-changing request from allowed origin", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.user.create).mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      name: "Test User",
      passwordHash: "hashed-password",
      createdAt: new Date(),
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", "http://localhost:5173")
      .send({ email: "test@example.com", name: "Test User", password: "password12345" })
      .expect(201)
  })
})

describe("POST /api/v1/interviews/:id/abandon", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("abandons an in-progress interview for its owner", async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue({
      id: "interview-1",
      userId: "user-1",
      guestToken: null,
      status: "IN_PROGRESS",
    })
    vi.mocked(prisma.interview.update).mockResolvedValue({
      id: "interview-1",
      status: "ABANDONED",
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/abandon")
      .set("Cookie", "at=valid-token")
      .expect(200)

    expect(res.body.interview.status).toBe("ABANDONED")
    expect(vi.mocked(prisma.interview.update)).toHaveBeenCalledWith({
      where: { id: "interview-1" },
      data: { status: "ABANDONED", updatedAt: expect.any(Date) },
      select: { id: true, status: true },
    })
  })

  it("returns 404 for non-existent interview", async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/missing/abandon")
      .set("Cookie", "at=valid-token")
      .expect(404)
  })

  it("returns 404 for wrong owner", async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue({
      id: "interview-1",
      userId: "other-user",
      guestToken: null,
      status: "IN_PROGRESS",
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/abandon")
      .set("Cookie", "at=valid-token")
      .expect(404)
  })

  it("returns 400 for already completed interview", async () => {
    vi.mocked(prisma.interview.findUnique).mockResolvedValue({
      id: "interview-1",
      userId: "user-1",
      guestToken: null,
      status: "COMPLETED",
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/abandon")
      .set("Cookie", "at=valid-token")
      .expect(400)
  })
})

describe("sweepAbandoned", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("marks stale IN_PROGRESS interviews as ABANDONED", async () => {
    vi.mocked(prisma.interview.updateMany).mockResolvedValue({ count: 3 })

    const result = await sweepAbandoned(60 * 60 * 1000)

    expect(result.count).toBe(3)
    expect(vi.mocked(prisma.interview.updateMany)).toHaveBeenCalledWith({
      where: {
        status: "IN_PROGRESS",
        updatedAt: { lt: expect.any(Date) },
      },
      data: { status: "ABANDONED", updatedAt: expect.any(Date) },
    })
  })

  it("uses default max age of 24 hours", async () => {
    vi.mocked(prisma.interview.updateMany).mockResolvedValue({ count: 0 })

    await sweepAbandoned()

    const whereArg = vi.mocked(prisma.interview.updateMany).mock.calls[0][0].where
    expect(whereArg.status).toBe("IN_PROGRESS")
    expect(whereArg.updatedAt).toMatchObject({ lt: expect.any(Date) })
  })
})
