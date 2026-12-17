import { describe, it, expect } from "vitest"
import {
  ALL_CATEGORIES,
  QUESTION_CATEGORIES,
  categoriesFor,
  isControlledCategory,
  FOLLOW_UP_POLICY,
} from "../../../packages/shared/src/categories.ts"
import { InterviewType, Difficulty } from "../../../packages/shared/src/enums.ts"
import { weightsFor, isFollowUpAllowed, DIFFICULTY_CALIBRATION } from "../src/ai/calibration.ts"

const TYPES = Object.values(InterviewType)
const DIFFICULTIES = Object.values(Difficulty)

describe("M4-P1 controlled category vocabulary", () => {
  it("gives every interview type a non-empty vocabulary inside ALL_CATEGORIES", () => {
    for (const type of TYPES) {
      const cats = categoriesFor(type)
      expect(cats.length).toBeGreaterThanOrEqual(4)
      for (const cat of cats) {
        expect(ALL_CATEGORIES).toContain(cat)
        expect(QUESTION_CATEGORIES[type]).toContain(cat)
      }
    }
  })

  it("rejects categories outside the controlled vocabulary", () => {
    expect(isControlledCategory("Technical / System Design")).toBe(true)
    expect(isControlledCategory("General / Introduction")).toBe(true)
    expect(isControlledCategory("Made Up / Category")).toBe(false)
    expect(isControlledCategory("")).toBe(false)
  })

  it("has unique category strings across types", () => {
    const flattened = Object.values(QUESTION_CATEGORIES).flat()
    expect(new Set(flattened).size).toBe(flattened.length)
  })
})

describe("M4-P1 rubric weights", () => {
  it("weights communication and relevance up for HR", () => {
    const w = weightsFor("HR", "MEDIUM")
    expect(w.communication).toBeGreaterThan(w.clarity)
    expect(w.relevance).toBeGreaterThan(w.structure)
  })

  it("weights technical accuracy up for TECHNICAL", () => {
    const w = weightsFor("TECHNICAL", "MEDIUM")
    expect(w.technicalAccuracy).toBeGreaterThan(w.communication)
    expect(w.completeness).toBeGreaterThan(w.clarity)
  })

  it("adds edge-case emphasis to completeness at HARD", () => {
    const easy = weightsFor("TECHNICAL", "EASY")
    const hard = weightsFor("TECHNICAL", "HARD")
    expect(hard.completeness).toBeGreaterThan(easy.completeness)
  })

  it("keeps neutral weights for GENERAL / MEDIUM", () => {
    const w = weightsFor("GENERAL", "MEDIUM")
    expect(Object.values(w).every((v) => v === 1)).toBe(true)
  })

  it("defines calibration guidance for every difficulty", () => {
    for (const d of DIFFICULTIES) {
      expect(DIFFICULTY_CALIBRATION[d].guidance.length).toBeGreaterThan(0)
      expect(DIFFICULTY_CALIBRATION[d].expects.length).toBeGreaterThan(0)
    }
  })
})

describe("M4-P1 follow-up policy", () => {
  it("allows one follow-up for HARD TECHNICAL after question 1", () => {
    expect(
      isFollowUpAllowed({ type: "TECHNICAL", difficulty: "HARD", order: 2, followUpsUsed: 0 }),
    ).toBe(true)
    expect(FOLLOW_UP_POLICY.maxPerInterview).toBe(1)
  })

  it("blocks a second follow-up and follow-ups on question 1", () => {
    expect(
      isFollowUpAllowed({ type: "TECHNICAL", difficulty: "HARD", order: 3, followUpsUsed: 1 }),
    ).toBe(false)
    expect(
      isFollowUpAllowed({ type: "TECHNICAL", difficulty: "HARD", order: 1, followUpsUsed: 0 }),
    ).toBe(false)
  })

  it("blocks follow-ups outside HARD TECHNICAL", () => {
    expect(
      isFollowUpAllowed({ type: "TECHNICAL", difficulty: "EASY", order: 2, followUpsUsed: 0 }),
    ).toBe(false)
    expect(
      isFollowUpAllowed({ type: "BEHAVIORAL", difficulty: "HARD", order: 2, followUpsUsed: 0 }),
    ).toBe(false)
  })
})
