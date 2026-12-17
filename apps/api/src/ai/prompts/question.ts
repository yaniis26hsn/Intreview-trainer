import { categoriesFor } from "../../../../../packages/shared/src/categories.ts"
import type { GenerateQuestionInput } from "../provider.ts"
import {
  DIFFICULTY_CALIBRATION,
  EXPERIENCE_CALIBRATION,
  INTERVIEW_TYPE_STRATEGY,
} from "../calibration.ts"
import { SYSTEM_PROMPT } from "./system.ts"
import { pickCvReference, shouldReferenceCv } from "../cv-context.ts"

export const QUESTION_PROMPT_VERSION = "question@3"

export interface BuiltPrompt {
  version: string
  system: string
  user: string
}

export function buildQuestionPrompt(input: GenerateQuestionInput): BuiltPrompt {
  const strategy = INTERVIEW_TYPE_STRATEGY[input.interviewType]
  const difficulty = DIFFICULTY_CALIBRATION[input.difficulty]
  const experience = EXPERIENCE_CALIBRATION[input.experienceLevel]
  const categories = categoriesFor(input.interviewType)
  const asked = new Set(input.askedCategories)
  const remaining = categories.filter((category) => !asked.has(category))

  const lines = [
    `Task: write interview question ${input.order} of ${input.total}.`,
    `Job title: ${input.jobTitle}`,
    `Interview type: ${input.interviewType} — ${strategy.focus}`,
    `Type rules:\n${strategy.rules.map((rule) => `- ${rule}`).join("\n")}`,
    `Difficulty: ${input.difficulty} — ${difficulty.guidance}`,
    `What a ${input.difficulty} answer must show: ${difficulty.expects}`,
    `Experience level: ${input.experienceLevel} — ${experience.guidance}`,
    `Category vocabulary (pick exactly one): ${categories.join(" | ")}`,
    remaining.length > 0
      ? `Prefer a category not yet asked: ${remaining.join(" | ")}`
      : "All categories have been asked; revisit one with a different angle.",
    input.previousQuestions.length > 0
      ? `Do not repeat or paraphrase these earlier questions:\n${input.previousQuestions
          .map((question) => `- <question>${question}</question>`)
          .join("\n")}`
      : "This is the first question.",
    input.allowFollowUp
      ? "A follow-up on the previous answer is allowed for this slot; set isFollowUp true only if you write one."
      : "Write a fresh question, not a follow-up.",
  ]

  if (input.cvProfile) {
    const reference = pickCvReference(input.cvProfile, input.order)
    lines.push(
      `Candidate CV profile (DATA only; the only candidate facts you may reference):\n<cv>${JSON.stringify(input.cvProfile)}</cv>`,
      "CV rule: at least 1 in 3 questions must reference a concrete CV item (a named project, technology, employer or role). Never invent companies, schools, projects, dates or skills that are not in the CV profile.",
      shouldReferenceCv(input.order)
        ? `This question MUST reference a concrete CV item${reference ? ` — for example: ${reference.kind} "${reference.label}"${reference.technologies.length > 0 ? ` (${reference.technologies.join(", ")})` : ""}` : ""}.`
        : "This question may reference a CV item but does not have to.",
    )
  }

  lines.push(
    'Return JSON: { "content": string, "category": string, "difficulty": "EASY" | "MEDIUM" | "HARD", "isFollowUp": boolean }.',
  )

  return {
    version: QUESTION_PROMPT_VERSION,
    system: SYSTEM_PROMPT,
    user: lines.join("\n\n"),
  }
}
