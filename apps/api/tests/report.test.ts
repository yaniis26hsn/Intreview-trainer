import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp } from "../src/app.ts"
import request from "supertest"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
    answer: {
      deleteMany: vi.fn(),
    },
    evaluation: {
      deleteMany: vi.fn(),
    },
    question: {
      deleteMany: vi.fn(),
    },
  },
}))

describe("GET /api/v1/interviews/:id/report", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockInterview = {
    id: "interview-1",
    jobTitle: "Backend Engineer",
    interviewType: "TECHNICAL",
    difficulty: "HARD",
    questionCount: 2,
    status: "COMPLETED",
    overallScore: 7,
    completedAt: new Date("2026-12-12T14:58:40Z"),
    summary: {
      overallScore: 7,
      byCategory: { Communication: 7, "Technical Knowledge": 7, "Problem Solving": 7 },
      strongestAreas: ["Communication"],
      weakestAreas: ["Completeness"],
      recommendations: ["Practice STAR method answers"],
      suggestedTopics: ["Behavioral questions"],
      closingMessage: "Great job!",
      promptVersion: "summary@1",
      model: "fake",
    },
    questions: [
      {
        id: "q-1",
        order: 1,
        content: "Tell me about yourself.",
        category: "General",
        difficulty: "HARD",
        answer: {
          id: "a-1",
          content: "My answer 1.",
        },
        evaluation: {
          overallScore: 8,
          relevance: 8,
          clarity: 8,
          completeness: 8,
          structure: 7,
          communication: 8,
          technicalAccuracy: 8,
          strengths: ["Clear introduction"],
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

  it("returns the full report for a completed interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview)

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/interviews/interview-1/report")
      .set("Cookie", "guest=guest-123")
      .expect(200)

    expect(res.body.interview.id).toBe("interview-1")
    expect(res.body.interview.status).toBe("COMPLETED")
    expect(res.body.interview.overallScore).toBe(7)
    expect(res.body.summary.closingMessage).toBe("Great job!")
    expect(res.body.summary.strongestAreas).toEqual(["Communication"])
    expect(res.body.summary.weakestAreas).toEqual(["Completeness"])
    expect(res.body.questions).toHaveLength(2)
    expect(res.body.questions[0].evaluation.overallScore).toBe(8)
    expect(res.body.questions[1].evaluation.overallScore).toBe(6)
  })

  it("returns 404 for non-existent interview", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue(null)

    const app = createApp()
    await request(app)
      .get("/api/v1/interviews/missing/report")
      .set("Cookie", "guest=guest-123")
      .expect(404)
  })

  it("returns 409 when interview is not completed", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...mockInterview,
      status: "IN_PROGRESS",
    })

    const app = createApp()
    await request(app)
      .get("/api/v1/interviews/interview-1/report")
      .set("Cookie", "guest=guest-123")
      .expect(409)
  })

  it("returns 404 when interview has no summary", async () => {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      ...mockInterview,
      summary: null,
    })

    const app = createApp()
    await request(app)
      .get("/api/v1/interviews/interview-1/report")
      .set("Cookie", "guest=guest-123")
      .expect(404)
  })
})
