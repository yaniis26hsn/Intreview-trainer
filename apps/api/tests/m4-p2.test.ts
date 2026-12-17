import { describe, it, expect } from "vitest"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { InterviewType, Difficulty, ExperienceLevel } from "../../../packages/shared/src/enums.ts"
import {
  categoriesFor,
  isControlledCategory,
} from "../../../packages/shared/src/categories.ts"
import {
  buildQuestionPrompt,
  buildEvaluationPrompt,
  QUESTION_PROMPT_VERSION,
  EVALUATION_PROMPT_VERSION,
} from "../src/ai/prompts/index.ts"
import { processEvaluation } from "../src/services/evaluation.service.ts"
import type { GenerateQuestionInput } from "../src/ai/provider.ts"

const TYPES = Object.values(InterviewType)
const DIFFICULTIES = Object.values(Difficulty)
const EXPERIENCES = Object.values(ExperienceLevel)

function questionInput(
  overrides: Partial<GenerateQuestionInput> = {},
): GenerateQuestionInput {
  return {
    jobTitle: "Backend Engineer",
    experienceLevel: "MID",
    interviewType: "TECHNICAL",
    difficulty: "MEDIUM",
    order: 1,
    total: 5,
    askedCategories: [],
    previousQuestions: [],
    ...overrides,
  }
}

describe("M4-P2 type-aware fake question generation", () => {
  it("keeps every category in the controlled vocabulary over 200 generated questions (AC5)", async () => {
    const provider = new FakeProvider()
    for (let i = 0; i < 200; i++) {
      const interviewType = TYPES[i % TYPES.length] ?? "GENERAL"
      const difficulty = DIFFICULTIES[i % DIFFICULTIES.length] ?? "MEDIUM"
      const experienceLevel = EXPERIENCES[i % EXPERIENCES.length] ?? "MID"
      const order = (i % 8) + 1
      const q = await provider.generateQuestion(
        questionInput({ interviewType, difficulty, experienceLevel, order }),
      )
      expect(isControlledCategory(q.category)).toBe(true)
      expect(categoriesFor(interviewType)).toContain(q.category)
      expect(q.content.length).toBeGreaterThan(0)
      expect(q.difficulty).toBe(difficulty)
    }
  })

  it("produces three valid questions per type and difficulty", async () => {
    const provider = new FakeProvider()
    for (const interviewType of TYPES) {
      for (const difficulty of DIFFICULTIES) {
        for (const order of [1, 2, 3]) {
          const q = await provider.generateQuestion(
            questionInput({ interviewType, difficulty, order }),
          )
          expect(isControlledCategory(q.category)).toBe(true)
          expect(categoriesFor(interviewType)).toContain(q.category)
          expect(q.content.length).toBeGreaterThan(10)
          expect(q.isFollowUp).toBe(false)
        }
      }
    }
  })

  it("is deterministic for identical inputs", async () => {
    const provider = new FakeProvider()
    const input = questionInput({ interviewType: "HR", difficulty: "HARD" })
    const first = await provider.generateQuestion(input)
    const second = await provider.generateQuestion(input)
    expect(second).toEqual(first)
  })
})

describe("M4-P2 evaluation calibration", () => {
  it("never yields technicalAccuracy for BEHAVIORAL or HR (AC2)", async () => {
    const provider = new FakeProvider()
    for (const interviewType of ["BEHAVIORAL", "HR"] as const) {
      const raw = await provider.evaluateAnswer({
        jobTitle: "Backend Engineer",
        interviewType,
        difficulty: "MEDIUM",
        question: "Tell me about a conflict.",
        answer:
          "I worked with a teammate who disagreed on an approach; I set up a short experiment, we reviewed the data together and agreed on a plan.",
      })
      const processed = processEvaluation(raw, {
        includeTechnicalAccuracy: false,
      })
      expect(processed.technicalAccuracy).toBeNull()
    }
  })

  it("scores a deliberately shallow HARD TECHNICAL answer below 5 (AC3)", async () => {
    const provider = new FakeProvider()
    const raw = await provider.evaluateAnswer({
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      question: "Design a multi-region rate limiter.",
      answer: "Just use a database.",
    })
    expect(raw.overallScore).toBeLessThan(5)
    const processed = processEvaluation(raw, {
      includeTechnicalAccuracy: true,
    })
    expect(processed.overallScore).toBeLessThan(5)
  })

  it("never asks a STUDENT GENERAL question for production-scale experience (AC4)", async () => {
    const provider = new FakeProvider()
    const productionScale = /\b(production|production-scale|at scale|scale|millions|high-traffic|enterprise)\b/i
    for (const difficulty of DIFFICULTIES) {
      for (let order = 1; order <= 15; order++) {
        const q = await provider.generateQuestion(
          questionInput({
            interviewType: "GENERAL",
            experienceLevel: "STUDENT",
            difficulty,
            order,
          }),
        )
        expect(q.content).not.toMatch(productionScale)
      }
    }
  })
})

describe("M4-P2 prompt builders", () => {
  it("builds a question prompt carrying strategy, calibration, level and categories", () => {
    const prompt = buildQuestionPrompt(
      questionInput({
        interviewType: "BEHAVIORAL",
        difficulty: "HARD",
        experienceLevel: "SENIOR",
        jobTitle: "Engineering Manager",
      }),
    )
    expect(prompt.version).toBe(QUESTION_PROMPT_VERSION)
    expect(prompt.system).toContain("one question at a time")
    expect(prompt.user).toContain("Behavioral")
    expect(prompt.user).toContain("STAR")
    expect(prompt.user).toContain("HARD")
    expect(prompt.user).toContain("SENIOR")
    expect(prompt.user).toContain("Behavioral / Conflict")
    expect(prompt.user).toContain("Engineering Manager")
  })

  it("builds an evaluation prompt that excludes technicalAccuracy for HR", () => {
    const prompt = buildEvaluationPrompt({
      jobTitle: "Backend Engineer",
      interviewType: "HR",
      difficulty: "EASY",
      question: "Why this role?",
      answer: "I like the mission and the team.",
    })
    expect(prompt.version).toBe(EVALUATION_PROMPT_VERSION)
    expect(prompt.user).toContain("Set technicalAccuracy to null")
    expect(prompt.user).toContain("HR")
    expect(prompt.user).toContain("<answer>")
  })

  it("builds an evaluation prompt that requires technicalAccuracy for TECHNICAL", () => {
    const prompt = buildEvaluationPrompt({
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      question: "Design a rate limiter.",
      answer: "I would use a token bucket with Redis.",
    })
    expect(prompt.user).toContain("technicalAccuracy must be a number")
    expect(prompt.user).toContain("TECHNICAL")
  })
})

describe("M4-P2 follow-up support", () => {
  it("allows one follow-up only for HARD TECHNICAL after question 1", async () => {
    const provider = new FakeProvider()
    const allowed = await provider.generateQuestion(
      questionInput({
        interviewType: "TECHNICAL",
        difficulty: "HARD",
        order: 2,
        allowFollowUp: true,
        followUpsUsed: 0,
      }),
    )
    expect(allowed.isFollowUp).toBe(true)

    const notAllowed = await provider.generateQuestion(
      questionInput({
        interviewType: "TECHNICAL",
        difficulty: "HARD",
        order: 1,
        allowFollowUp: true,
        followUpsUsed: 0,
      }),
    )
    expect(notAllowed.isFollowUp).toBe(false)

    const second = await provider.generateQuestion(
      questionInput({
        interviewType: "TECHNICAL",
        difficulty: "HARD",
        order: 3,
        allowFollowUp: true,
        followUpsUsed: 1,
      }),
    )
    expect(second.isFollowUp).toBe(false)

    const behavior = await provider.generateQuestion(
      questionInput({
        interviewType: "BEHAVIORAL",
        difficulty: "HARD",
        order: 2,
        allowFollowUp: true,
        followUpsUsed: 0,
      }),
    )
    expect(behavior.isFollowUp).toBe(false)
  })
})
