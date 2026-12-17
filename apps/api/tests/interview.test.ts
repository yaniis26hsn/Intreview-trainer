import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    question: {
      create: vi.fn(),
    },
    usageEvent: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
    },
  },
}))

describe("POST /api/v1/interviews", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates an interview and sets a guest cookie", async () => {
    const created = {
      id: "interview-1",
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 5,
      status: "IN_PROGRESS",
      guestToken: "guest-123",
    }
    vi.mocked(prisma.interview.create).mockResolvedValue(created)
    vi.mocked(prisma.question.create).mockResolvedValue({
      id: "question-1",
      interviewId: "interview-1",
      order: 1,
      content: "Design a multi-region rate limiter.",
      category: "Technical / System Design",
      difficulty: "HARD",
      isFollowUp: false,
      createdAt: new Date(),
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews")
      .set("Cookie", "guest=guest-123")
      .send({ jobTitle: "Backend Engineer", interviewType: "TECHNICAL", difficulty: "HARD", questionCount: 5 })
      .expect(201)

    expect(res.body.interview.id).toBe("interview-1")
    expect(res.body.interview.status).toBe("IN_PROGRESS")
    expect(res.body.question.order).toBe(1)
    expect(res.body.question.category).toBe("Technical / System Design")
    expect(vi.mocked(prisma.interview.create)).toHaveBeenCalledWith({
      data: {
        jobTitle: "Backend Engineer",
        experienceLevel: "MID",
        interviewType: "TECHNICAL",
        difficulty: "HARD",
        questionCount: 3,
        guestToken: "guest-123",
        status: "IN_PROGRESS",
        updatedAt: expect.any(Date),
        userId: undefined,
        isDemo: true,
      },
    })
    expect(res.headers["set-cookie"]).toBeDefined()
  })

  it("rejects invalid input", async () => {
    const app = createApp()
    await request(app)
      .post("/api/v1/interviews")
      .set("Cookie", "guest=guest-123")
      .send({ jobTitle: "x" })
      .expect(400)
    expect(vi.mocked(prisma.interview.create)).not.toHaveBeenCalled()
  })
})

describe("GET /api/v1/interviews/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns the interview for its owner", async () => {
    const created = {
      id: "interview-1",
      jobTitle: "Software Engineer",
      interviewType: "HR",
      difficulty: "MEDIUM",
      questionCount: 3,
      status: "IN_PROGRESS",
      guestToken: "guest-123",
      questions: [],
    }
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(created)

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/interviews/interview-1")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.interview.id).toBe("interview-1")
    expect(vi.mocked(prisma.interview.findFirst)).toHaveBeenCalledWith({
      where: { id: "interview-1", guestToken: "guest-123" },
      include: { questions: { orderBy: { order: "asc" }, include: { answer: true } } },
    })
  })

  it("returns 404 for wrong guest", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .get("/api/v1/interviews/interview-1")
      .set("Cookie", "guest=guest-other")
      .expect(404)
  })

  it("returns 404 for missing interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .get("/api/v1/interviews/00000000-0000-0000-0000-000000000000")
      .set("Cookie", "guest=guest-123")
      .expect(404)
  })
})
