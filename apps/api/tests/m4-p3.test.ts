import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"
import { processEvaluation } from "../src/services/evaluation.service.ts"
import { weightsFor } from "../src/ai/calibration.ts"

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

const baseRaw = {
  overallScore: 5,
  relevance: 5,
  clarity: 5,
  completeness: 5,
  structure: 5,
  communication: 5,
  technicalAccuracy: 5,
  strengths: ["A strength"],
  weaknesses: ["A weakness"],
  suggestions: ["A suggestion"],
  improvedAnswer: "An improved answer.",
}

describe("M4-P3 weighted evaluation", () => {
  it("weights communication and relevance higher for HR than a plain mean", () => {
    const raw = {
      ...baseRaw,
      relevance: 10,
      communication: 10,
      clarity: 4,
      completeness: 4,
      structure: 4,
      technicalAccuracy: 4,
    }
    const plain = processEvaluation(raw, { includeTechnicalAccuracy: false })
    const weighted = processEvaluation(raw, {
      includeTechnicalAccuracy: false,
      weights: weightsFor("HR", "MEDIUM"),
    })
    expect(plain.overallScore).toBe(6.4)
    expect(weighted.overallScore).toBe(7.1)
    expect(weighted.overallScore).toBeGreaterThan(plain.overallScore)
  })

  it("weights technical accuracy higher for TECHNICAL than a plain mean", () => {
    const raw = { ...baseRaw, technicalAccuracy: 10 }
    const plain = processEvaluation(raw)
    const weighted = processEvaluation(raw, {
      weights: weightsFor("TECHNICAL", "MEDIUM"),
    })
    // plain: (5*5 + 10) / 6 = 5.8 ; weighted: (5*1.1 + 5 + 5*1.2 + 5 + 5 + 10*1.6) / 6.9 = 6.2
    expect(plain.overallScore).toBe(5.8)
    expect(weighted.overallScore).toBe(6.2)
    expect(weighted.overallScore).toBeGreaterThan(plain.overallScore)
  })

  it("ignores weights for technicalAccuracy when it is excluded", () => {
    const raw = { ...baseRaw, technicalAccuracy: 10 }
    const processed = processEvaluation(raw, {
      includeTechnicalAccuracy: false,
      weights: weightsFor("TECHNICAL", "HARD"),
    })
    expect(processed.technicalAccuracy).toBeNull()
    expect(processed.overallScore).toBe(5)
  })
})

describe("M4-P3 controllers apply type/difficulty weights", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function mockInterview(overrides: Record<string, unknown>) {
    return {
      id: "interview-1",
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 1,
      status: "IN_PROGRESS",
      providerConfigId: null,
      questions: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          content: "Design a rate limiter.",
          category: "Technical / System Design",
          difficulty: "HARD",
          answer: null,
        },
      ],
      ...overrides,
    }
  }

  function mockProvider(raw: typeof baseRaw) {
    vi.mocked(resolveProvider).mockReturnValue({
      provider: {
        evaluateAnswer: vi.fn().mockResolvedValue(raw),
        generateQuestion: vi.fn(),
      } as never,
      resolved: {
        protocol: "OPENAI_COMPATIBLE",
        baseUrl: "",
        apiKey: "",
        model: "fake",
        preset: "OPENAI",
      },
    })
  }

  it("returns a weighted overall score on a HARD TECHNICAL answer", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(
      mockInterview({}) as never,
    )
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: "11111111-1111-1111-1111-111111111111",
      content: "A detailed answer.",
      createdAt: new Date(),
    })
    vi.mocked(prisma.evaluation.create).mockResolvedValue({})
    mockProvider({ ...baseRaw, technicalAccuracy: 10 })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({
        questionId: "11111111-1111-1111-1111-111111111111",
        content:
          "I would use a token bucket in Redis, with a fallback to in-memory on failure, and measure p99 latency and rejection rate.",
      })
      .expect(201)

    // TECHNICAL/HARD weights: relevance 1.1, completeness 1.68, technical 1.92, others 1
    // (5*1.1 + 5 + 5*1.68 + 5 + 5 + 10*1.92) / 7.7 = 48.1 / 7.7 = 6.246 -> 6.2
    expect(res.body.evaluation.overallScore).toBe(6.2)
  })

  it("stores technicalAccuracy null for a BEHAVIORAL interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(
      mockInterview({ interviewType: "BEHAVIORAL", difficulty: "MEDIUM" }) as never,
    )
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: "11111111-1111-1111-1111-111111111111",
      content: "A detailed answer.",
      createdAt: new Date(),
    })
    vi.mocked(prisma.evaluation.create).mockResolvedValue({})
    mockProvider({
      ...baseRaw,
      relevance: 8,
      clarity: 8,
      completeness: 8,
      structure: 8,
      communication: 8,
      technicalAccuracy: 9,
    })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "guest=guest-123")
      .send({
        questionId: "11111111-1111-1111-1111-111111111111",
        content:
          "At my last job I resolved a conflict by setting up a short experiment and letting the data guide our decision.",
      })
      .expect(201)

    expect(res.body.evaluation.technicalAccuracy).toBeNull()
    expect(res.body.evaluation.overallScore).toBe(8)
    expect(vi.mocked(prisma.evaluation.create)).toHaveBeenCalledWith({
      data: expect.objectContaining({ technicalAccuracy: null }),
    })
  })
})
