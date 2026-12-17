import { describe, it, expect, vi } from "vitest"
import request from "supertest"
import { createApp } from "../src/app.ts"
import { QUESTION_CATEGORIES } from "../../../packages/shared/src/categories.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {},
}))

describe("M4-P4 GET /api/v1/meta/config", () => {
  it("returns public meta config with ranges, enums, microcopy and categories", async () => {
    const app = createApp()
    const res = await request(app).get("/api/v1/meta/config").expect(200)

    expect(res.body.questionCountRange).toEqual([1, 20])
    expect(res.body.interviewTypes.map((t: { value: string }) => t.value)).toEqual(
      Object.keys(QUESTION_CATEGORIES),
    )
    expect(res.body.difficulties.map((d: { value: string }) => d.value)).toEqual([
      "EASY",
      "MEDIUM",
      "HARD",
    ])
    expect(res.body.experienceLevels.map((e: { value: string }) => e.value)).toEqual([
      "STUDENT",
      "JUNIOR",
      "MID",
      "SENIOR",
      "LEAD",
    ])

    for (const type of res.body.interviewTypes) {
      expect(type.label.length).toBeGreaterThan(0)
      expect(type.description.length).toBeGreaterThan(0)
      expect(type.exampleQuestion.length).toBeGreaterThan(0)
      expect(type.categories).toEqual(QUESTION_CATEGORIES[type.value as keyof typeof QUESTION_CATEGORIES])
    }

    for (const difficulty of res.body.difficulties) {
      expect(difficulty.label.length).toBeGreaterThan(0)
      expect(difficulty.description.length).toBeGreaterThan(0)
    }

    expect(res.body.followUp).toEqual({
      enabled: true,
      types: ["TECHNICAL"],
      difficulty: "HARD",
      maxPerInterview: 1,
    })
  })

  it("is cached and requires no authentication", async () => {
    const app = createApp()
    const res = await request(app)
      .get("/api/v1/meta/config")
      .set("Cookie", "")
      .expect(200)
    expect(res.headers["cache-control"]).toContain("max-age=3600")
  })
})
