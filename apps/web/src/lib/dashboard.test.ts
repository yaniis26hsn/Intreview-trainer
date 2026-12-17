import { describe, it, expect } from "vitest"
import {
  categoryToInterviewType,
  parseRangeParam,
  practiceHref,
  scoreBand,
  weakestCategory,
} from "./dashboard.ts"

describe("dashboard helpers", () => {
  it("parses known ranges and falls back to all", () => {
    expect(parseRangeParam("30d")).toBe("30d")
    expect(parseRangeParam("90d")).toBe("90d")
    expect(parseRangeParam("all")).toBe("all")
    expect(parseRangeParam("7d")).toBe("all")
    expect(parseRangeParam(null)).toBe("all")
  })

  it("gives every score band a text label and a symbol (no colour-only encoding)", () => {
    const bands = [scoreBand(3), scoreBand(6), scoreBand(8)]
    expect(bands.map((b) => b.band)).toEqual(["needs-work", "developing", "strong"])
    expect(bands.every((b) => b.label.length > 0)).toBe(true)
    expect(new Set(bands.map((b) => b.symbol)).size).toBe(3)
  })

  it("finds the weakest category in a stable order", () => {
    expect(
      weakestCategory({
        Communication: 7.5,
        "Technical Knowledge": 5.2,
        "Problem Solving": 7.5,
        "Answer Structure": 5.5,
      }),
    ).toBe("Technical Knowledge")
    expect(weakestCategory({})).toBeNull()
  })

  it("maps categories to interview types and builds practise links", () => {
    expect(categoryToInterviewType("Technical Knowledge")).toBe("TECHNICAL")
    expect(categoryToInterviewType("Problem Solving")).toBe("SITUATIONAL")
    expect(categoryToInterviewType("Communication")).toBe("BEHAVIORAL")
    expect(categoryToInterviewType(null)).toBe("GENERAL")
    expect(
      practiceHref({ Communication: 8, "Answer Structure": 4.5 }),
    ).toBe("/interview/new?interviewType=BEHAVIORAL")
    expect(practiceHref({})).toBe("/interview/new?interviewType=GENERAL")
  })
})
