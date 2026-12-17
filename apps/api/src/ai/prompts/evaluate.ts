import type { EvaluateAnswerInput } from "../provider.ts"
import {
  DIFFICULTY_CALIBRATION,
  INTERVIEW_TYPE_STRATEGY,
  weightsFor,
} from "../calibration.ts"
import { SYSTEM_PROMPT } from "./system.ts"
import type { BuiltPrompt } from "./question.ts"

export const EVALUATION_PROMPT_VERSION = "evaluate@1"

export function buildEvaluationPrompt(input: EvaluateAnswerInput): BuiltPrompt {
  const strategy = INTERVIEW_TYPE_STRATEGY[input.interviewType]
  const difficulty = DIFFICULTY_CALIBRATION[input.difficulty]
  const weights = weightsFor(input.interviewType, input.difficulty)
  const technicalExcluded =
    input.interviewType === "HR" || input.interviewType === "BEHAVIORAL"

  const lines = [
    "Task: score the candidate's answer against the 6-criterion rubric (0–10 each).",
    `Job title: ${input.jobTitle}`,
    `Interview type: ${input.interviewType} — ${strategy.focus}`,
    `Type rules:\n${strategy.rules.map((rule) => `- ${rule}`).join("\n")}`,
    `Difficulty: ${input.difficulty} — ${difficulty.guidance}`,
    `What a ${input.difficulty} answer must show: ${difficulty.expects}`,
    `Rubric emphasis (server-side weights): relevance ${weights.relevance}, clarity ${weights.clarity}, completeness ${weights.completeness}, structure ${weights.structure}, communication ${weights.communication}, technicalAccuracy ${weights.technicalAccuracy}.`,
    technicalExcluded
      ? `Set technicalAccuracy to null: ${input.interviewType} answers have no technical dimension.`
      : "technicalAccuracy must be a number for this interview type.",
    `<question>${input.question}</question>`,
    `<answer>${input.answer}</answer>`,
    'Return JSON: { "overallScore": number, "relevance": number, "clarity": number, "completeness": number, "structure": number, "communication": number, "technicalAccuracy": number | null, "strengths": string[], "weaknesses": string[], "suggestions": string[], "improvedAnswer": string }.',
  ]

  return {
    version: EVALUATION_PROMPT_VERSION,
    system: SYSTEM_PROMPT,
    user: lines.join("\n\n"),
  }
}
