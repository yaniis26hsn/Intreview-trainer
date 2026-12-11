import { describe, it, expect } from "vitest"
import { createInterviewSchema } from "../../../../packages/shared/src/schemas/createInterview.schema.ts"

describe("createInterviewSchema", () => {
  it("accepts a valid interview payload", () => {
    const result = createInterviewSchema.safeParse({
      jobTitle: "Backend Engineer",
      experienceLevel: "MID",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 5,
    })
    expect(result.success).toBe(true)
  })

  it("rejects a too-short job title", () => {
    const result = createInterviewSchema.safeParse({ jobTitle: "x" })
    expect(result.success).toBe(false)
  })
})
