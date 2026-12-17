import { z } from "zod"
import type { CriterionKey, CriterionWeights } from "../ai/calibration.ts"
import type { EvaluationJustifications } from "../ai/provider.ts"
import { deriveSignals, type EvaluationSignals } from "../ai/signals.ts"

const JustificationMapSchema = z
  .object({
    relevance: z.string().max(240).optional(),
    clarity: z.string().max(240).optional(),
    completeness: z.string().max(240).optional(),
    structure: z.string().max(240).optional(),
    communication: z.string().max(240).optional(),
    technicalAccuracy: z.string().max(240).optional(),
  })
  .partial()
  .optional()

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
  justifications: JustificationMapSchema,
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
  justifications?: EvaluationJustifications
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
  justifications: Record<CriterionKey, string>
  signals: EvaluationSignals
}

interface ScoreLike {
  relevance: number
  clarity: number
  completeness: number
  structure: number
  communication: number
  technicalAccuracy: number | null
}

function defaultJustification(criterion: CriterionKey, score: number): string {
  const high = score >= 7.5
  const mid = score >= 5
  switch (criterion) {
    case "relevance":
      return high
        ? "Directly addresses the question and stays on topic."
        : mid
          ? "Mostly relevant but drifts from parts of the question."
          : "Does not address the question asked."
    case "clarity":
      return high
        ? "Clear and easy to follow, with little filler."
        : mid
          ? "Understandable but wordy in places."
          : "Hard to follow; filler or repetition obscures the point."
    case "completeness":
      return high
        ? "Covers the full answer, including a concrete result."
        : mid
          ? "Covers the main point but leaves important gaps."
          : "Misses key parts of a complete answer."
    case "structure":
      return high
        ? "Well structured with a clear situation, action and result."
        : mid
          ? "Some structure, but the flow is uneven."
          : "No clear narrative structure."
    case "communication":
      return high
        ? "Confident, professional and concise."
        : mid
          ? "Professional but could be more concise."
          : "Delivery gets in the way of the message."
    case "technicalAccuracy":
      return high
        ? "Technically accurate with concrete specifics."
        : mid
          ? "Broadly accurate but lacks technical detail."
          : "Technically vague or unsupported."
  }
}

function buildJustifications(
  scores: ScoreLike,
  raw: EvaluationJustifications | undefined,
): Record<CriterionKey, string> {
  const criteria: CriterionKey[] = [
    "relevance",
    "clarity",
    "completeness",
    "structure",
    "communication",
    "technicalAccuracy",
  ]
  const result = {} as Record<CriterionKey, string>
  for (const criterion of criteria) {
    const fromModel = raw?.[criterion]?.trim()
    const score = scores[criterion]
    result[criterion] =
      score === null
        ? "Not scored for this interview type."
        : fromModel && fromModel.length > 0
          ? fromModel
          : defaultJustification(criterion, score)
  }
  return result
}

/**
 * Post-process an AI evaluation to guarantee score consistency and actionable output.
 */
export function processEvaluation(
  raw: RawEvaluation,
  {
    includeTechnicalAccuracy = true,
    weights,
    answer = "",
  }: {
    includeTechnicalAccuracy?: boolean
    weights?: Partial<CriterionWeights>
    answer?: string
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

  const justifications = buildJustifications(
    { relevance, clarity, completeness, structure, communication, technicalAccuracy },
    raw.justifications,
  )
  const signals = deriveSignals(answer)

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
    justifications,
    signals,
  }
}

export function validateEvaluation(input: unknown): RawEvaluation {
  return EvaluationDraftSchema.parse(input) as RawEvaluation
}
