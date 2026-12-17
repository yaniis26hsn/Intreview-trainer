import { describe, it, expect, vi, beforeEach } from "vitest"
import request from "supertest"
import { createApp } from "../src/app.ts"
import { prisma } from "../src/lib/prisma.ts"
import {
  aggregateWeaknesses,
  computeStats,
  normalizeWeakness,
  rangeStart,
} from "../src/services/stats.service.ts"
import type {
  StatsEvaluationRow,
  StatsInterviewRow,
} from "../src/services/stats.service.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      findMany: vi.fn(),
    },
    evaluation: {
      findMany: vi.fn(),
    },
  },
}))

vi.mock("jose", () => ({
  SignJWT: vi.fn(),
  jwtVerify: vi.fn().mockResolvedValue({
    payload: { sub: "user-1", email: "test@example.com", jti: "jti-1" },
  }),
}))

vi.mock("argon2", () => ({
  default: {
    hash: vi.fn(),
    verify: vi.fn(),
    argon2id: "argon2id",
  },
}))

function makeInterview(
  index: number,
  overrides: Partial<StatsInterviewRow> = {},
): StatsInterviewRow {
  const day = String(index + 1).padStart(2, "0")
  return {
    id: `interview-${index + 1}`,
    jobTitle: "Backend Engineer",
    interviewType: "TECHNICAL",
    difficulty: "MEDIUM",
    status: "COMPLETED",
    overallScore: 7,
    createdAt: new Date(`2026-01-${day}T10:00:00Z`),
    completedAt: new Date(`2026-01-${day}T11:00:00Z`),
    ...overrides,
  }
}

describe("M5-P1 weakness normalisation", () => {
  it("normalises case, whitespace and trailing punctuation", () => {
    expect(normalizeWeakness("  No Measurable Results.  ")).toBe(
      "no measurable results",
    )
    expect(normalizeWeakness("no measurable results!")).toBe("no measurable results")
    expect(normalizeWeakness("No   measurable\tresults?")).toBe(
      "no measurable results",
    )
  })

  it("groups 'No measurable results' and 'no measurable results.' together (AC4)", () => {
    const aggregated = aggregateWeaknesses([
      { weaknesses: ["No measurable results", "Vague"] },
      { weaknesses: ["no measurable results.", "No trade-offs"] },
      { weaknesses: ["NO MEASURABLE RESULTS!"] },
    ])
    expect(aggregated[0]).toEqual({ label: "No measurable results", count: 3 })
    expect(aggregated.slice(1)).toEqual([
      { label: "No trade-offs", count: 1 },
      { label: "Vague", count: 1 },
    ])
  })

  it("keeps only the top 5 and ignores blank entries", () => {
    const aggregated = aggregateWeaknesses([
      {
        weaknesses: [
          "One",
          "Two",
          "Three",
          "Four",
          "Five",
          "Six",
          "   ",
          "...",
        ],
      },
      { weaknesses: ["Two", "Three", "Two"] },
    ])
    expect(aggregated).toHaveLength(5)
    expect(aggregated[0]).toEqual({ label: "Two", count: 3 })
    expect(aggregated[1]).toEqual({ label: "Three", count: 2 })
  })
})

describe("M5-P1 computeStats with 12 interviews / 10 completed (AC1)", () => {
  const scores = [6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 6.2, 7.8, 7.2, 8.4]
  const completed: StatsInterviewRow[] = scores.map((score, index) =>
    makeInterview(index, {
      overallScore: score,
      // deliberately out of chronological order in the input
      completedAt: new Date(
        `2026-02-${String(28 - index).padStart(2, "0")}T11:00:00Z`,
      ),
    }),
  )
  const inProgress: StatsInterviewRow[] = [
    makeInterview(10, {
      status: "IN_PROGRESS",
      overallScore: null,
      completedAt: null,
      jobTitle: "Frontend Engineer",
      createdAt: new Date("2026-03-10T10:00:00Z"),
    }),
    makeInterview(11, {
      status: "IN_PROGRESS",
      overallScore: null,
      completedAt: null,
      createdAt: new Date("2026-03-11T10:00:00Z"),
    }),
  ]
  const evaluations: StatsEvaluationRow[] = [
    {
      communication: 8,
      technicalAccuracy: 6,
      completeness: 7,
      structure: 5,
      weaknesses: ["No measurable results", "Vague"],
    },
    {
      communication: 7,
      technicalAccuracy: null,
      completeness: 8,
      structure: 6,
      weaknesses: ["no measurable results.", "No trade-offs"],
    },
  ]

  it("matches hand-computed KPI totals", () => {
    const stats = computeStats({
      interviews: [...completed, ...inProgress],
      evaluations,
      range: "all",
    })
    expect(stats.totals).toEqual({
      interviews: 12,
      completed: 10,
      averageScore: 7.3,
      bestScore: 8.5,
    })
  })

  it("computes category averages and skips null technicalAccuracy", () => {
    const stats = computeStats({
      interviews: [...completed, ...inProgress],
      evaluations,
      range: "all",
    })
    expect(stats.byCategory).toEqual({
      Communication: 7.5,
      "Technical Knowledge": 6,
      "Problem Solving": 7.5,
      "Answer Structure": 5.5,
    })
  })

  it("orders progression by completedAt and carries job title + link id (AC2 data)", () => {
    const stats = computeStats({
      interviews: [...completed, ...inProgress],
      evaluations,
      range: "all",
    })
    expect(stats.progression).toHaveLength(10)
    expect(stats.progression[0]).toMatchObject({
      date: "2026-02-19",
      score: 8.4,
      interviewId: "interview-10",
      jobTitle: "Backend Engineer",
    })
    expect(stats.progression[9]).toMatchObject({
      date: "2026-02-28",
      score: 6,
      interviewId: "interview-1",
    })
    for (let i = 1; i < stats.progression.length; i++) {
      expect(stats.progression[i]!.date >= stats.progression[i - 1]!.date).toBe(true)
    }
  })

  it("returns recent interviews newest first, limited to 5", () => {
    const stats = computeStats({
      interviews: [...completed, ...inProgress],
      evaluations,
      range: "all",
    })
    expect(stats.recentInterviews).toHaveLength(5)
    expect(stats.recentInterviews[0]?.createdAt).toBe(
      new Date("2026-03-11T10:00:00Z").toISOString(),
    )
    expect(stats.recentInterviews[1]?.jobTitle).toBe("Frontend Engineer")
  })

  it("returns null averages and empty blocks when there is no completed data", () => {
    const stats = computeStats({ interviews: [], evaluations: [], range: "all" })
    expect(stats.totals).toEqual({
      interviews: 0,
      completed: 0,
      averageScore: null,
      bestScore: null,
    })
    expect(stats.byCategory).toEqual({})
    expect(stats.progression).toEqual([])
    expect(stats.commonWeaknesses).toEqual([])
    expect(stats.recentInterviews).toEqual([])
  })

  it("computes range cutoffs consistently", () => {
    const now = new Date("2026-04-01T00:00:00Z")
    expect(rangeStart("all", now)).toBeNull()
    expect(rangeStart("30d", now)?.toISOString()).toBe("2026-03-02T00:00:00.000Z")
    expect(rangeStart("90d", now)?.toISOString()).toBe("2026-01-01T00:00:00.000Z")
  })
})

describe("M5-P1 GET /api/v1/stats", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns stats for the authenticated user (default range all)", async () => {
    vi.mocked(prisma.interview.findMany).mockResolvedValue([
      makeInterview(0, { overallScore: 8.4 }),
    ] as never)
    vi.mocked(prisma.evaluation.findMany).mockResolvedValue([] as never)

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/stats")
      .set("Cookie", "at=fake-token")
      .expect(200)

    expect(res.body.range).toBe("all")
    expect(res.body.totals).toEqual({
      interviews: 1,
      completed: 1,
      averageScore: 8.4,
      bestScore: 8.4,
    })
    expect(vi.mocked(prisma.interview.findMany)).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", status: { not: "ABANDONED" } },
      }),
    )
  })

  it("applies the 30d range consistently to both queries (AC3 backend)", async () => {
    vi.mocked(prisma.interview.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.evaluation.findMany).mockResolvedValue([] as never)

    const app = createApp()
    const res = await request(app)
      .get("/api/v1/stats?range=30d")
      .set("Cookie", "at=fake-token")
      .expect(200)

    expect(res.body.range).toBe("30d")
    const interviewArgs = vi.mocked(prisma.interview.findMany).mock.calls[0]?.[0] as {
      where: { createdAt?: { gte: Date } }
    }
    expect(interviewArgs.where.createdAt?.gte).toBeInstanceOf(Date)

    const evaluationArgs = vi.mocked(prisma.evaluation.findMany).mock.calls[0]?.[0] as {
      where: { answer: { question: { interview: { createdAt?: { gte: Date } } } } }
    }
    expect(
      evaluationArgs.where.answer.question.interview.createdAt?.gte,
    ).toBeInstanceOf(Date)
  })

  it("rejects an invalid range with 400 VALIDATION_ERROR", async () => {
    const app = createApp()
    const res = await request(app)
      .get("/api/v1/stats?range=7d")
      .set("Cookie", "at=fake-token")
      .expect(400)
    expect(res.body.error.code).toBe("VALIDATION_ERROR")
  })

  it("rejects guests without an account (401)", async () => {
    const app = createApp()
    await request(app)
      .get("/api/v1/stats")
      .set("Cookie", "guest=guest-123")
      .expect(401)
    await request(app).get("/api/v1/stats").expect(401)
    expect(vi.mocked(prisma.interview.findMany)).not.toHaveBeenCalled()
  })
})

describe("M5-P1 stats aggregation performance (AC6, pure computation)", () => {
  it("computes stats for 200 interviews under 300 ms p95", () => {
    const interviews: StatsInterviewRow[] = Array.from({ length: 200 }, (_, i) =>
      makeInterview(i, {
        overallScore: 5 + (i % 5),
        createdAt: new Date(2026, 0, 1 + (i % 28)),
        completedAt: new Date(2026, 0, 1 + (i % 28), 12),
      }),
    )
    const evaluations: StatsEvaluationRow[] = Array.from({ length: 1000 }, (_, i) => ({
      communication: 5 + (i % 5),
      technicalAccuracy: i % 3 === 0 ? null : 4 + (i % 6),
      completeness: 6,
      structure: 7,
      weaknesses: [`Weakness ${i % 20}`, "No measurable results."],
    }))

    const samples: number[] = []
    for (let run = 0; run < 20; run++) {
      const start = performance.now()
      const stats = computeStats({ interviews, evaluations, range: "all" })
      samples.push(performance.now() - start)
      expect(stats.totals.interviews).toBe(200)
    }
    samples.sort((a, b) => a - b)
    const p95 = samples[Math.floor(samples.length * 0.95) - 1] ?? samples.at(-1) ?? 0
    expect(p95).toBeLessThan(300)
  })
})
