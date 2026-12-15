import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    answer: {
      create: vi.fn(),
    },
    evaluation: {
      create: vi.fn(),
    },
    question: {
      create: vi.fn(),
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

describe("POST /api/v1/interviews/:id/answers", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockInterview = {
    id: "interview-1",
    jobTitle: "Backend Engineer",
    experienceLevel: "MID",
    interviewType: "TECHNICAL",
    difficulty: "HARD",
    questionCount: 5,
    status: "IN_PROGRESS",
    providerConfigId: null,
    questions: [
      {
        id: "11111111-1111-1111-1111-111111111111",
        content: "Tell me about yourself.",
        category: "General / Introduction",
        difficulty: "HARD",
        answer: null,
      },
    ],
  }

  const mockEvaluation = {
    overallScore: 7,
    relevance: 7,
    clarity: 7,
    completeness: 7,
    structure: 7,
    communication: 7,
    technicalAccuracy: 7,
    strengths: ["Clear introduction"],
    weaknesses: ["Needs more detail"],
    suggestions: ["Add a concrete example"],
    improvedAnswer: "I'm a software engineer...",
  }

  const mockQuestion = {
    content: "What is your greatest weakness?",
    category: "Behavioral / Weakness",
    difficulty: "HARD",
  }

  it("submits an answer, evaluates it, and returns the next question", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview)
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: "11111111-1111-1111-1111-111111111111",
      content: "My answer.",
      createdAt: new Date(),
    })
    vi.mocked(prisma.evaluation.create).mockResolvedValue({})
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        evaluateAnswer: vi.fn().mockResolvedValue(mockEvaluation),
        generateQuestion: vi.fn().mockResolvedValue(mockQuestion),
      } as any,
      resolved: { protocol: "OPENAI_COMPATIBLE", baseUrl: "", apiKey: "", model: "fake", preset: "OPENAI" },
    })
    vi.mocked(prisma.question.create).mockResolvedValue({
      id: "question-2",
      order: 2,
      content: mockQuestion.content,
      category: mockQuestion.category,
      difficulty: mockQuestion.difficulty,
      isFollowUp: false,
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "My answer is quite detailed and explains my background well." })
      .expect(201)

    expect(res.body.answer.id).toBe("answer-1")
    expect(res.body.evaluation.overallScore).toBe(7)
    expect(res.body.nextQuestion).toBeDefined()
    expect(res.body.nextQuestion.content).toBe(mockQuestion.content)
    expect(res.body.interviewStatus).toBe("IN_PROGRESS")
    expect(res.body.progress).toEqual({ answered: 1, total: 5 })
  })

  it("marks interview complete on last answer", async () => {
    const singleQuestionInterview = { ...mockInterview, questionCount: 1 }
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(singleQuestionInterview)
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: "11111111-1111-1111-1111-111111111111",
      content: "My answer.",
      createdAt: new Date(),
    })
    vi.mocked(prisma.evaluation.create).mockResolvedValue({})
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        evaluateAnswer: vi.fn().mockResolvedValue(mockEvaluation),
        generateQuestion: vi.fn().mockResolvedValue(mockQuestion),
      } as any,
      resolved: { protocol: "OPENAI_COMPATIBLE", baseUrl: "", apiKey: "", model: "fake", preset: "OPENAI" },
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "My answer is quite detailed and explains my background well." })
      .expect(201)

    expect(res.body.interviewStatus).toBe("COMPLETED")
    expect(res.body.nextQuestion).toBeNull()
    expect(vi.mocked(prisma.interview.update)).toHaveBeenCalledWith({
      where: { id: "interview-1" },
      data: {
        status: "COMPLETED",
        completedAt: expect.any(Date),
        overallScore: 7,
      },
    })
  })

  it("returns 404 for non-existent interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/missing/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "My answer is quite detailed and explains my background well." })
      .expect(404)
  })

  it("returns 409 when answer already exists", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...mockInterview,
      questions: [{ ...mockInterview.questions[0], answer: { id: "existing-answer" } }],
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "My answer is quite detailed and explains my background well." })
      .expect(409)
  })

  it("returns 400 for invalid input (content too short)", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview)

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "short" })
      .expect(400)

    expect(vi.mocked(prisma.answer.create)).not.toHaveBeenCalled()
  })

  it("returns 400 when no provider configured", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview)
    vi.mocked(resolveProvider).mockReturnValue({
      error: {
        code: "PROVIDER_REQUIRED",
        message: "Connect an AI provider to run interviews.",
        details: { suggestedPresets: ["OPENROUTER", "OPENAI"] },
      },
    })

    const app = createApp()
    await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: "11111111-1111-1111-1111-111111111111", content: "My answer is quite detailed and explains my background well." })
      .expect(400)

    // Answer is persisted even when no provider — answers are never lost
    expect(vi.mocked(prisma.answer.create)).toHaveBeenCalled()
  })
})
