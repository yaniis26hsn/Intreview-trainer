import { z } from "zod"
import type { CriterionKey, CriterionWeights } from "../ai/calibration.ts"

const EvaluationDraftSchema = z.object({
  overallScore: z.number().min(0).max(10),
  relevance: z.number().min(0).max(10),
  clarity: z.number().min(0).max(10),
  completeness: z.number().min(0).max(10),
  structure: z.number().min(0).max(10),
  communication: z.number().min(0).max(10),
  technicalAccuracy: z.number().min(0).max(10).optional().nullable(),
  strengths: z.array(z.string()).min(1).max(3),
  weaknesses: z.array(z.string()).max(3),
  suggestions: z.array(z.string()).max(3),
  improvedAnswer: z.string().max(400),
})

export interface RawEvaluation {
  overallScore?: number
  relevance?: number
  clarity?: number
  completeness?: number
  structure?: number
  communication?: number
  technicalAccuracy?: number | null
  strengths?: string[]
  weaknesses?: string[]
  suggestions?: string[]
  improvedAnswer?: string
}

export interface ProcessedEvaluation {
  overallScore: number
  relevance: number
  clarity: number
  completeness: number
  structure: number
  communication: number
  technicalAccuracy: number | null
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
  improvedAnswer: string
}

/**
 * Post-process an AI evaluation to guarantee score consistency and actionable output.
 */
export function processEvaluation(
  raw: RawEvaluation,
  {
    includeTechnicalAccuracy = true,
    weights,
  }: {
    includeTechnicalAccuracy?: boolean
    weights?: Partial<CriterionWeights>
  } = {},
): ProcessedEvaluation {
  const relevance = typeof raw.relevance === "number" ? raw.relevance : 5
  const clarity = typeof raw.clarity === "number" ? raw.clarity : 5
  const completeness = typeof raw.completeness === "number" ? raw.completeness : 5
  const structure = typeof raw.structure === "number" ? raw.structure : 5
  const communication = typeof raw.communication === "number" ? raw.communication : 5

  let technicalAccuracy: number | null = null
  if (includeTechnicalAccuracy) {
    technicalAccuracy =
      typeof raw.technicalAccuracy === "number" ? raw.technicalAccuracy : null
  }

  // Compute weighted mean of present criteria (excluding null technicalAccuracy).
  // Without explicit weights this is a plain mean (backwards compatible).
  const criteriaEntries: Array<[CriterionKey, number]> = [
    ["relevance", relevance],
    ["clarity", clarity],
    ["completeness", completeness],
    ["structure", structure],
    ["communication", communication],
  ]
  if (technicalAccuracy !== null) {
    criteriaEntries.push(["technicalAccuracy", technicalAccuracy])
  }

  let weightedSum = 0
  let weightTotal = 0
  for (const [key, value] of criteriaEntries) {
    const weight = weights?.[key] ?? 1
    weightedSum += value * weight
    weightTotal += weight
  }
  const overallScore = weightTotal > 0 ? weightedSum / weightTotal : 0

  // Pair weaknesses with suggestions
  const weaknesses = (raw.weaknesses ?? []).slice(0, 3)
  const suggestions = (raw.suggestions ?? []).slice(0, 3)

  // Ensure every weakness has a suggestion
  while (suggestions.length < weaknesses.length) {
    suggestions.push("Consider expanding your answer with more specific detail.")
  }
  // Trim suggestions if they exceed weaknesses
  while (suggestions.length > weaknesses.length && weaknesses.length > 0) {
    suggestions.pop()
  }
  // If there are weaknesses but no suggestions at all, add a generic one
  if (weaknesses.length > 0 && suggestions.length === 0) {
    suggestions.push("Provide more concrete examples to support your points.")
  }

  // Clamp improved answer to ~400 words
  let improvedAnswer = typeof raw.improvedAnswer === "string" ? raw.improvedAnswer : ""
  const words = improvedAnswer.split(/\s+/).filter((w) => w.length > 0)
  if (words.length > 400) {
    improvedAnswer = words.slice(0, 400).join(" ")
  }

  // Ensure at least one strength
  const strengths = (raw.strengths ?? []).slice(0, 3)
  if (strengths.length === 0) {
    strengths.push("You provided a complete response to the question.")
  }

  return {
    overallScore: Math.round(overallScore * 10) / 10,
    relevance,
    clarity,
    completeness,
    structure,
    communication,
    technicalAccuracy,
    strengths,
    weaknesses,
    suggestions,
    improvedAnswer,
  }
}

export function validateEvaluation(input: unknown): RawEvaluation {
  return EvaluationDraftSchema.parse(input) as RawEvaluation
}
