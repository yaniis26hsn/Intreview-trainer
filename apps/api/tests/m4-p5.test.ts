import { describe, it, expect, vi, beforeEach } from "vitest"
import request from "supertest"
import { createApp } from "../src/app.ts"
import { prisma } from "../src/lib/prisma.ts"
import { resolveProvider } from "../src/ai/resolve.ts"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { sanitizeCategory } from "../src/ai/calibration.ts"
import {
  categoriesFor,
  isControlledCategory,
} from "../../../packages/shared/src/categories.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    question: {
      create: vi.fn(),
    },
    answer: {
      create: vi.fn(),
    },
    evaluation: {
      create: vi.fn(),
    },
    usageEvent: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
    },
  },
}))

vi.mock("../src/ai/resolve.ts", () => ({
  resolveProvider: vi.fn(),
}))

function useFakeProvider() {
  vi.mocked(resolveProvider).mockReturnValue({
    provider: new FakeProvider(),
    resolved: {
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: "http://localhost:1",
      apiKey: "fake-key",
      model: "fake",
      preset: "OPENAI",
    },
  })
}

describe("M4-P5 interview creation generates question #1", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useFakeProvider()
  })

  it("generates a calibrated BEHAVIORAL HARD question at order 1", async () => {
    vi.mocked(prisma.interview.create).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Engineering Manager",
      experienceLevel: "SENIOR",
      interviewType: "BEHAVIORAL",
      difficulty: "HARD",
      questionCount: 3,
      status: "IN_PROGRESS",
      guestToken: "guest-123",
    } as never)
    vi.mocked(prisma.question.create).mockImplementation((async (args: {
      data: Record<string, unknown>
    }) => ({
      id: "question-1",
      ...args.data,
    })) as never)

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews")
      .set("Cookie", "guest=guest-123")
      .send({
        jobTitle: "Engineering Manager",
        experienceLevel: "SENIOR",
        interviewType: "BEHAVIORAL",
        difficulty: "HARD",
        questionCount: 3,
      })
      .expect(201)

    expect(res.body.question.status).toBeUndefined()
    expect(res.body.question.order).toBe(1)
    expect(categoriesFor("BEHAVIORAL")).toContain(res.body.question.category)
    expect(res.body.question.isFollowUp).toBe(false)
    expect(res.body.question.content).not.toContain("production")

    const createCall = vi.mocked(prisma.question.create).mock.calls[0]?.[0] as {
      data: { category: string; order: number; isFollowUp: boolean; difficulty: string }
    }
    expect(createCall.data.order).toBe(1)
    expect(createCall.data.isFollowUp).toBe(false)
    expect(categoriesFor("BEHAVIORAL")).toContain(createCall.data.category)
    expect(createCall.data.difficulty).toBe("HARD")
  })

  it("returns 400 PROVIDER_REQUIRED before creating an interview when no provider resolves", async () => {
    vi.mocked(resolveProvider).mockReturnValue({
      error: {
        code: "PROVIDER_REQUIRED",
        message: "Connect an AI provider to run interviews.",
        details: { suggestedPresets: ["OPENROUTER", "OPENAI"] },
      },
    })
    const app = createApp()
    await request(app)
      .post("/api/v1/interviews")
      .set("Cookie", "guest=guest-123")
      .send({ jobTitle: "Backend Engineer", interviewType: "TECHNICAL", difficulty: "HARD" })
      .expect(400)
    expect(vi.mocked(prisma.interview.create)).not.toHaveBeenCalled()
  })
})

describe("M4-P5 GET /interviews/:id exposes current question and progress", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns top-level question, progress and status for the room screen", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 3,
      status: "IN_PROGRESS",
      guestToken: "guest-123",
      questions: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          order: 1,
          content: "Q1",
          category: "Technical / System Design",
          difficulty: "HARD",
          isFollowUp: false,
          answer: { id: "a1" },
        },
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          order: 2,
          content: "Q2",
          category: "Technical / Debugging",
          difficulty: "HARD",
          isFollowUp: false,
          answer: null,
        },
      ],
    } as never)

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/interviews/interview-1")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.interview.id).toBe("interview-1")
    expect(res.body.question).toEqual({
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      order: 2,
      content: "Q2",
      category: "Technical / Debugging",
      difficulty: "HARD",
      isFollowUp: false,
    })
    expect(res.body.progress).toEqual({ answered: 1, total: 3 })
    expect(res.body.interviewStatus).toBe("IN_PROGRESS")
  })
})

describe("M4-P5 answer flow: accurate progress, follow-ups, category guard", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useFakeProvider()
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      content: "My answer.",
      createdAt: new Date(),
    } as never)
    vi.mocked(prisma.evaluation.create).mockResolvedValue({} as never)
    vi.mocked(prisma.interview.update).mockResolvedValue({} as never)
  })

  function interviewWith(overrides: Record<string, unknown>) {
    return {
      id: "interview-1",
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 4,
      status: "IN_PROGRESS",
      providerConfigId: null,
      questions: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          content: "Q1",
          category: "Technical / System Design",
          difficulty: "HARD",
          isFollowUp: false,
          answer: { id: "a1" },
        },
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          content: "Q2",
          category: "Technical / Debugging",
          difficulty: "HARD",
          isFollowUp: false,
          answer: null,
        },
      ],
      ...overrides,
    }
  }

  function mockCreatedQuestion() {
    vi.mocked(prisma.question.create).mockImplementation((async (args: {
      data: Record<string, unknown>
    }) => ({
      id: "next-q",
      ...args.data,
    })) as never)
  }

  it("counts all previously answered questions and creates a follow-up for HARD TECHNICAL", async () => {
    mockCreatedQuestion()
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(interviewWith({}) as never)

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({
        questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        content:
          "I would use a consistent hash ring across regions with a Redis token bucket, reconcile counters asynchronously and alert on divergence.",
      })
      .expect(201)

    expect(res.body.progress).toEqual({ answered: 2, total: 4 })
    expect(res.body.nextQuestion.order).toBe(3)
    expect(res.body.nextQuestion.isFollowUp).toBe(true)
    expect(res.body.nextQuestion.content).toMatch(/^Follow-up:/)
    const createCall = vi.mocked(prisma.question.create).mock.calls[0]?.[0] as {
      data: { isFollowUp: boolean; category: string; order: number }
    }
    expect(createCall.data.isFollowUp).toBe(true)
    expect(createCall.data.order).toBe(3)
    expect(categoriesFor("TECHNICAL")).toContain(createCall.data.category)
  })

  it("does not create a second follow-up and never follows up on non-technical types", async () => {
    mockCreatedQuestion()
    const withFollowUp = interviewWith({
      questions: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          content: "Q1",
          category: "Technical / System Design",
          difficulty: "HARD",
          isFollowUp: false,
          answer: { id: "a1" },
        },
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          content: "Follow-up: ...",
          category: "Technical / Debugging",
          difficulty: "HARD",
          isFollowUp: true,
          answer: null,
        },
      ],
    })
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(withFollowUp as never)

    let app = createApp()
    let res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({
        questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        content:
          "I would shard the token buckets per region, fail open for reads, fail closed for writes, and expose a divergence metric.",
      })
      .expect(201)
    expect(res.body.nextQuestion.isFollowUp).toBe(false)

    vi.clearAllMocks()
    useFakeProvider()
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-2",
      questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      content: "My answer.",
      createdAt: new Date(),
    } as never)
    vi.mocked(prisma.evaluation.create).mockResolvedValue({} as never)
    mockCreatedQuestion()
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(
      interviewWith({
        interviewType: "BEHAVIORAL",
        difficulty: "HARD",
        questions: [
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            content: "Q1",
            category: "Behavioral / Conflict",
            difficulty: "HARD",
            isFollowUp: false,
            answer: { id: "a1" },
          },
          {
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            content: "Q2",
            category: "Behavioral / Teamwork",
            difficulty: "HARD",
            isFollowUp: false,
            answer: null,
          },
        ],
      }) as never,
    )
    app = createApp()
    res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({
        questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        content:
          "At my last job I led a cross-functional project that stalled; I set up a weekly unblock meeting and we shipped two weeks later.",
      })
      .expect(201)
    expect(res.body.nextQuestion.isFollowUp).toBe(false)
  })

  it("sanitizes an off-vocabulary category returned by a provider", () => {
    expect(isControlledCategory("Made Up / Category")).toBe(false)
    expect(categoriesFor("HR")).toContain(sanitizeCategory("HR", "Made Up / Category", 2))
    expect(sanitizeCategory("HR", "HR / Motivation", 2)).toBe("HR / Motivation")
  })
})
