import { describe, it, expect, vi, beforeEach } from "vitest"
import request from "supertest"
import { createApp } from "../src/app.ts"
import { prisma } from "../src/lib/prisma.ts"
import { resolveProvider } from "../src/ai/resolve.ts"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import type { CvProfile } from "../src/ai/provider.ts"
import { buildQuestionPrompt } from "../src/ai/prompts/question.ts"
import { buildEvaluationPrompt } from "../src/ai/prompts/evaluate.ts"

const CV_ID = "11111111-1111-4111-8111-111111111111"
const QUESTION_IDS = [
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
]
function questionId(order: number): string {
  return QUESTION_IDS[order - 1] ?? QUESTION_IDS[0]!
}

const PROFILE: CvProfile = {
  education: [
    { institution: "University of Manchester", degree: "BSc Computer Science", years: "2018 - 2021" },
  ],
  experience: [
    {
      company: "Acme Fintech",
      role: "Backend Engineer",
      period: "2021 - 2024",
      highlights: ["Built a ledger reconciliation service"],
    },
  ],
  projects: [
    {
      name: "RateGuard",
      description: "Redis-backed rate limiter for a payments API",
      technologies: ["Node.js", "Redis"],
    },
  ],
  skills: ["TypeScript", "Node.js", "PostgreSQL", "Redis", "Docker"],
  technologies: ["TypeScript", "Node.js", "PostgreSQL", "Redis", "Docker"],
  summaryLine: "Backend engineer focused on reliable payment systems.",
}

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    cvFile: {
      findFirst: vi.fn(),
    },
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

vi.mock("jose", () => ({
  SignJWT: vi.fn(),
  jwtVerify: vi.fn(async (token: string) => {
    if (token === "token-a") {
      return { payload: { sub: "user-a", email: "a@example.com", jti: "jti-a" } }
    }
    throw new Error("invalid token")
  }),
}))

vi.mock("argon2", () => ({
  default: { hash: vi.fn(), verify: vi.fn(), argon2id: "argon2id" },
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
  } as never)
}

beforeEach(() => {
  vi.clearAllMocks()
  useFakeProvider()
  vi.mocked(prisma.usageEvent.findMany).mockResolvedValue([])
  vi.mocked(prisma.cvFile.findFirst).mockResolvedValue({
    id: CV_ID,
    userId: "user-a",
    status: "PARSED",
    extracted: PROFILE,
  } as never)
  vi.mocked(prisma.interview.create).mockImplementation((async (args: {
    data: Record<string, unknown>
  }) => ({
    id: "interview-1",
    ...args.data,
  })) as never)
  vi.mocked(prisma.question.create).mockImplementation((async (args: {
    data: Record<string, unknown>
  }) => ({
    id: questionId(Number(args.data.order)),
    ...args.data,
  })) as never)
  vi.mocked(prisma.interview.update).mockResolvedValue({ id: "interview-1" } as never)
})

function createWithCv(questionCount = 5) {
  const app = createApp()
  return request(app)
    .post("/api/v1/interviews")
    .set("Cookie", "at=token-a")
    .send({
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      questionCount,
      cvId: CV_ID,
    })
}

describe("M6-P2 CV-aware prompts and interview creation", () => {
  it("prompt builders embed the CV inside <cv> and enforce grounding rules", () => {
    const q = buildQuestionPrompt({
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      order: 1,
      total: 5,
      askedCategories: [],
      previousQuestions: [],
      allowFollowUp: false,
      followUpsUsed: 0,
      cvProfile: PROFILE,
    })
    expect(q.version).toBe("question@3")
    expect(q.user).toContain("<cv>")
    expect(q.user).toContain("Never invent")
    expect(q.user).toMatch(/at least 1 in 3/)
    expect(q.user).toContain("RateGuard")

    const nonCvOrder = buildQuestionPrompt({
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      order: 2,
      total: 5,
      askedCategories: [],
      previousQuestions: [],
      allowFollowUp: false,
      followUpsUsed: 0,
      cvProfile: PROFILE,
    })
    expect(nonCvOrder.user).toContain("does not have to")

    const noCv = buildQuestionPrompt({
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      order: 1,
      total: 5,
      askedCategories: [],
      previousQuestions: [],
      allowFollowUp: false,
      followUpsUsed: 0,
    })
    expect(noCv.user).not.toContain("<cv>")

    const e = buildEvaluationPrompt({
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      question: "Tell me about RateGuard.",
      answer: "I built it.",
      cvProfile: PROFILE,
    })
    expect(e.version).toBe("evaluate@3")
    expect(e.user).toContain("<cv>")
    expect(e.user).toMatch(/concrete, specific example/i)
  })

  it("creates an interview from an owned parsed CV and references a CV project in Q1 (AC2)", async () => {
    const res = await createWithCv(5).expect(201)

    const createArgs = vi.mocked(prisma.interview.create).mock.calls[0]![0] as {
      data: Record<string, unknown>
    }
    expect(createArgs.data.cvFileId).toBe(CV_ID)
    expect(createArgs.data.cvProfile).toEqual(PROFILE)
    expect(vi.mocked(prisma.cvFile.findFirst)).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: CV_ID, userId: "user-a" }) }),
    )

    // At least one of the first 3 questions references a named project/technology.
    const firstThree = [res.body.question.content as string]
    const app = createApp()
    let currentQuestionId = res.body.question.id as string
    let cvReferenced = /RateGuard|Redis|Node\.js|Acme Fintech/.test(firstThree[0]!)
    for (let order = 2; order <= 3; order++) {
      vi.mocked(prisma.interview.findFirst).mockResolvedValue({
        id: "interview-1",
        userId: "user-a",
        guestToken: null,
        jobTitle: "Backend Engineer",
        experienceLevel: "MID",
        interviewType: "TECHNICAL",
        difficulty: "MEDIUM",
        questionCount: 5,
        status: "IN_PROGRESS",
        providerConfigId: null,
        providerLabel: null,
        model: null,
        cvProfile: PROFILE,
        questions: [
          ...Array.from({ length: order - 2 }, (_, index) => ({
            id: questionId(index + 1),
            content: firstThree[index]!,
            category: "Technical / System Design",
            difficulty: "MEDIUM",
            isFollowUp: false,
            answer: { id: `answer-${index + 1}` },
          })),
          {
            id: currentQuestionId,
            content: firstThree[firstThree.length - 1]!,
            category: "Technical / System Design",
            difficulty: "MEDIUM",
            isFollowUp: false,
            answer: null,
          },
        ],
      } as never)
      vi.mocked(prisma.answer.create).mockResolvedValue({
        id: `answer-${order}`,
        questionId: currentQuestionId,
        content: "answer",
        createdAt: new Date(),
      } as never)
      vi.mocked(prisma.evaluation.create).mockResolvedValue({ id: `eval-${order}` } as never)

      const next = await request(app)
        .post("/api/v1/interviews/interview-1/answers")
        .set("Cookie", "at=token-a")
        .send({ questionId: currentQuestionId, content: "I built RateGuard with Redis." })
        .expect(201)
      const content = next.body.nextQuestion.content as string
      firstThree.push(content)
      if (/RateGuard|Redis|Node\.js|Acme Fintech/.test(content)) cvReferenced = true
      currentQuestionId = next.body.nextQuestion.id as string
    }
    expect(cvReferenced).toBe(true)
  })

  it("rejects a CV the caller does not own with 404 and does not create the interview", async () => {
    vi.mocked(prisma.cvFile.findFirst).mockResolvedValue(null)
    const res = await createWithCv().expect(404)
    expect(res.body.error.code).toBe("NOT_FOUND")
    expect(vi.mocked(prisma.interview.create)).not.toHaveBeenCalled()
  })

  it("rejects a FAILED CV with a readable 400", async () => {
    vi.mocked(prisma.cvFile.findFirst).mockResolvedValue({
      id: CV_ID,
      userId: "user-a",
      status: "FAILED",
      extracted: null,
    } as never)
    const res = await createWithCv().expect(400)
    expect(res.body.error.code).toBe("CV_NOT_READY")
    expect(vi.mocked(prisma.interview.create)).not.toHaveBeenCalled()
  })

  it("rejects a guest trying to attach a CV with 401", async () => {
    const app = createApp()
    await request(app)
      .post("/api/v1/interviews")
      .set("Cookie", "guest=guest-123")
      .send({
        jobTitle: "Backend Engineer",
        interviewType: "TECHNICAL",
        questionCount: 3,
        cvId: CV_ID,
      })
      .expect(401)
    expect(vi.mocked(prisma.interview.create)).not.toHaveBeenCalled()
  })
})

describe("M6-P2 CV-aware evaluation", () => {
  function mockInterviewForAnswer() {
    vi.mocked(prisma.interview.findFirst).mockResolvedValue({
      id: "interview-1",
      userId: "user-a",
      guestToken: null,
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      questionCount: 1,
      status: "IN_PROGRESS",
      providerConfigId: null,
      providerLabel: null,
      model: null,
      cvProfile: PROFILE,
      questions: [
        {
          id: questionId(1),
          content: "Tell me about RateGuard.",
          category: "Technical / System Design",
          difficulty: "MEDIUM",
          isFollowUp: false,
          answer: null,
        },
      ],
    } as never)
    vi.mocked(prisma.answer.create).mockResolvedValue({
      id: "answer-1",
      questionId: questionId(1),
      content: "answer",
      createdAt: new Date(),
    } as never)
    vi.mocked(prisma.evaluation.create).mockResolvedValue({ id: "eval-1" } as never)
  }

  it("calls out the use of a concrete CV example in the evaluation", async () => {
    mockInterviewForAnswer()
    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "at=token-a")
      .send({
        questionId: questionId(1),
        content: "On RateGuard I used Redis sliding windows and cut p99 latency by 40%.",
      })
      .expect(201)

    expect(res.body.evaluation.strengths.join(" ")).toMatch(/concrete example from your CV/i)
    expect(vi.mocked(prisma.evaluation.create).mock.calls[0]![0].data.promptVersion).toBe(
      "evaluate@3",
    )
  })

  it("flags a generic answer that ignores the CV", async () => {
    mockInterviewForAnswer()
    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers")
      .set("Cookie", "at=token-a")
      .send({
        questionId: questionId(1),
        content: "I always try to write clean code and communicate well with my team.",
      })
      .expect(201)

    expect(res.body.evaluation.weaknesses.join(" ")).toMatch(/No concrete example from your CV/i)
    expect(res.body.evaluation.suggestions.join(" ")).toMatch(/CV/i)
  })
})
