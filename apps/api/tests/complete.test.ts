import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      findFirst: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    answer: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
    evaluation: {
      count: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    question: {
      deleteMany: vi.fn(),
    },
    usageEvent: {
      create: vi.fn(),
    },
  },
}))

vi.mock("../src/ai/resolve.ts", () => ({
  resolveProvider: vi.fn(),
}))

import { resolveProvider } from "../src/ai/resolve.ts"

describe("POST /api/v1/interviews/:id/complete", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockInterview = {
    id: "interview-1",
    jobTitle: "Backend Engineer",
    interviewType: "TECHNICAL",
    difficulty: "HARD",
    questionCount: 2,
    status: "IN_PROGRESS",
    providerConfigId: null,
    overallScore: null,
    questions: [
      {
        id: "q-1",
        order: 1,
        content: "Question 1?",
        category: "General",
        difficulty: "HARD",
        answer: {
          id: "a-1",
          content: "My answer 1.",
        },
        evaluation: {
          id: "e-1",
          overallScore: 8,
          relevance: 8,
          clarity: 8,
          completeness: 8,
          structure: 7,
          communication: 8,
          technicalAccuracy: 8,
          strengths: ["Clear"],
          weaknesses: ["Brief"],
          suggestions: ["Add detail"],
          improvedAnswer: "Better answer 1.",
        },
      },
      {
        id: "q-2",
        order: 2,
        content: "Question 2?",
        category: "Behavioral",
        difficulty: "HARD",
        answer: {
          id: "a-2",
          content: "My answer 2.",
        },
        evaluation: {
          id: "e-2",
          overallScore: 6,
          relevance: 7,
          clarity: 6,
          completeness: 5,
          structure: 6,
          communication: 7,
          technicalAccuracy: null,
          strengths: ["Okay"],
          weaknesses: ["Vague"],
          suggestions: ["Be specific"],
          improvedAnswer: "Better answer 2.",
        },
      },
    ],
  }

  const mockSummary = {
    overallScore: 7,
    byCategory: { Communication: 7, "Technical Knowledge": 7, "Problem Solving": 7 },
    strongestAreas: ["Communication"],
    weakestAreas: ["Completeness"],
    recommendations: ["Practice more"],
    suggestedTopics: ["Behavioral questions"],
    closingMessage: "Great job!",
  }

  it("completes an interview and generates a summary", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview)
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        generateSummary: vi.fn().mockResolvedValue(mockSummary),
      } as any,
      resolved: { protocol: "OPENAI_COMPATIBLE", baseUrl: "", apiKey: "", model: "fake", preset: "OPENAI" },
    })
    vi.mocked(prisma.interview.update).mockResolvedValue({})

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/complete")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.interview.status).toBe("COMPLETED")
    expect(res.body.interview.overallScore).toBe(7) // (8+6)/2 = 7
    expect(res.body.interview.summary.closingMessage).toBe("Great job!")
    expect(vi.mocked(prisma.interview.update)).toHaveBeenCalledWith({
      where: { id: "interview-1" },
      data: {
        status: "COMPLETED",
        completedAt: expect.any(Date),
        overallScore: 7,
        summary: expect.objectContaining({
          promptVersion: "summary@1",
          model: expect.any(String),
        }),
      },
    })
  })

  it("returns 404 for non-existent interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/missing/complete")
      .set("Cookie", "guest=guest-123")
      .expect(404)
  })

  it("returns 409 when not all questions answered", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...mockInterview,
      questions: [
        { ...mockInterview.questions[0], answer: { id: "a-1", content: "My answer 1." } },
        { ...mockInterview.questions[1], answer: null },
      ],
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/complete")
      .set("Cookie", "guest=guest-123")
      .expect(409)
  })

  it("returns 409 when already completed", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...mockInterview,
      status: "COMPLETED",
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/complete")
      .set("Cookie", "guest=guest-123")
      .expect(409)
  })
})

describe("POST /api/v1/interviews/:id/answers/:answerId/retry-evaluation", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockEvaluation = {
    overallScore: 7,
    relevance: 7,
    clarity: 7,
    completeness: 7,
    structure: 7,
    communication: 7,
    technicalAccuracy: 7,
    strengths: ["Clear"],
    weaknesses: ["Brief"],
    suggestions: ["Add detail"],
    improvedAnswer: "Better answer.",
  }

  it("retries evaluation for an answer", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      providerConfigId: null,
    })
    vi.mocked(prisma.answer.findFirst).mockResolvedValue({
      id: "answer-1",
      questionId: "question-1",
      content: "My answer.",
      question: {
        id: "question-1",
        content: "Question?",
        category: "General",
        difficulty: "HARD",
      },
      evaluation: null,
    })
    vi.mocked(prisma.evaluation.count).mockResolvedValue(0)
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        evaluateAnswer: vi.fn().mockResolvedValue(mockEvaluation),
      } as any,
      resolved: { protocol: "OPENAI_COMPATIBLE", baseUrl: "", apiKey: "", model: "fake", preset: "OPENAI" },
    })
    vi.mocked(prisma.evaluation.create).mockResolvedValue({})

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers/answer-1/retry-evaluation")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.evaluation.overallScore).toBe(7)
    expect(vi.mocked(prisma.evaluation.create)).toHaveBeenCalledWith({
      data: {
        answerId: "answer-1",
        overallScore: 7,
        relevance: 7,
        clarity: 7,
        completeness: 7,
        structure: 7,
        communication: 7,
        technicalAccuracy: 7,
        strengths: ["Clear"],
        weaknesses: ["Brief"],
        suggestions: ["Add detail"],
        improvedAnswer: "Better answer.",
        justifications: expect.objectContaining({ relevance: expect.any(String) }),
        signals: expect.objectContaining({ hasMeasurableResult: false }),
        promptVersion: "evaluate@3",
        model: expect.any(String),
        latencyMs: expect.any(Number),
      },
    })
  })

  it("returns 409 when retry limit (3) reached", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      providerConfigId: null,
    })
    vi.mocked(prisma.answer.findFirst).mockResolvedValue({
      id: "answer-1",
      questionId: "question-1",
      content: "My answer.",
      question: {
        id: "question-1",
        content: "Question?",
        category: "General",
        difficulty: "HARD",
      },
      evaluation: null,
    })
    vi.mocked(prisma.evaluation.count).mockResolvedValue(3)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/answers/answer-1/retry-evaluation")
      .set("Cookie", "guest=guest-123")
      .expect(409)
  })

  it("returns 404 for non-existent answer", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      providerConfigId: null,
    })
    vi.mocked(prisma.answer.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/answers/answer-1/retry-evaluation")
      .set("Cookie", "guest=guest-123")
      .expect(404)
  })

  it("updates existing evaluation on retry", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      providerConfigId: null,
    })
    vi.mocked(prisma.answer.findFirst).mockResolvedValue({
      id: "answer-1",
      questionId: "question-1",
      content: "My answer.",
      question: {
        id: "question-1",
        content: "Question?",
        category: "General",
        difficulty: "HARD",
      },
      evaluation: {
        id: "eval-1",
        overallScore: 5,
        relevance: 5,
        clarity: 5,
        completeness: 5,
        structure: 5,
        communication: 5,
        technicalAccuracy: null,
        strengths: [],
        weaknesses: [],
        suggestions: [],
        improvedAnswer: "",
      },
    })
    vi.mocked(prisma.evaluation.count).mockResolvedValue(1)
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        evaluateAnswer: vi.fn().mockResolvedValue(mockEvaluation),
      } as any,
      resolved: { protocol: "OPENAI_COMPATIBLE", baseUrl: "", apiKey: "", model: "fake", preset: "OPENAI" },
    })
    vi.mocked(prisma.evaluation.update).mockResolvedValue({})

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers/answer-1/retry-evaluation")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.evaluation.overallScore).toBe(7)
    expect(vi.mocked(prisma.evaluation.update)).toHaveBeenCalledWith({
      where: { id: "eval-1" },
      data: expect.objectContaining({
        overallScore: 7,
        promptVersion: "evaluate@3",
      }),
    })
  })
})
