import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ 1: 1 }]),
  },
}))

describe("GET /api/v1/health", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 200 with status ok", async () => {
    const app = createApp()
    const res = await request(app).get("/api/v1/health")
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: "ok", db: "ok" })
    expect(res.headers["x-request-id"]).toBeDefined()
  })
})
