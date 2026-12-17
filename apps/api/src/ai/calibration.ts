import { FOLLOW_UP_POLICY, categoriesFor } from "../../../../packages/shared/src/categories.ts"
import type {
  DifficultyValue,
  ExperienceLevelValue,
  InterviewTypeValue,
} from "../../../../packages/shared/src/categories.ts"
import {
  Difficulty,
  ExperienceLevel,
  InterviewType,
} from "../../../../packages/shared/src/enums.ts"

export function toInterviewType(value: string): InterviewTypeValue {
  return value in InterviewType ? (value as InterviewTypeValue) : "GENERAL"
}

export function toDifficulty(value: string): DifficultyValue {
  return value in Difficulty ? (value as DifficultyValue) : "MEDIUM"
}

export function toExperienceLevel(value: string): ExperienceLevelValue {
  return value in ExperienceLevel ? (value as ExperienceLevelValue) : "MID"
}

/**
 * Guarantees the persisted category is always in the controlled vocabulary for
 * the interview type, even if a model ignores the prompt.
 */
export function sanitizeCategory(
  type: InterviewTypeValue,
  candidate: string,
  order: number,
): string {
  const allowed = categoriesFor(type)
  if ((allowed as readonly string[]).includes(candidate)) return candidate
  const index = Math.max(0, order - 1) % allowed.length
  return allowed[index] ?? allowed[0] ?? "General / Introduction"
}

export type CriterionKey =
  | "relevance"
  | "clarity"
  | "completeness"
  | "structure"
  | "communication"
  | "technicalAccuracy"

export type CriterionWeights = Record<CriterionKey, number>

export interface TypeStrategy {
  focus: string
  rules: readonly string[]
}

export const INTERVIEW_TYPE_STRATEGY: Record<InterviewTypeValue, TypeStrategy> = {
  HR: {
    focus: "Motivation, role fit, salary, availability and red flags.",
    rules: [
      "Ask about motivation, fit, expectations and honest self-assessment.",
      "Probe red flags gently but directly (reliability, ownership, honesty).",
      "Expected answer: direct, structured, with a specific reason.",
    ],
  },
  BEHAVIORAL: {
    focus: "Past-tense stories that elicit STAR: conflict, failure, growth.",
    rules: [
      "Always ask for a real past example, never a hypothetical.",
      "Require Situation, Task, Action and Result; probe for the Result if missing.",
      "Cover conflict, failure, leadership, teamwork and growth.",
    ],
  },
  TECHNICAL: {
    focus: "Role-specific depth: trade-offs, debugging and design.",
    rules: [
      "Test concrete knowledge for the jobTitle, not trivia.",
      "Prefer trade-off, debugging and design questions over definitions.",
      "Use categories from the controlled vocabulary for the jobTitle.",
    ],
  },
  SITUATIONAL: {
    focus: "Hypothetical scenarios that test judgement under ambiguity.",
    rules: [
      "Describe a plausible scenario and ask what the candidate would do.",
      "Include ambiguity, competing priorities and stakeholder pressure.",
      "Judge the reasoning and trade-offs, not a single right answer.",
    ],
  },
  GENERAL: {
    focus: "Mixed, conversation-style questions about the candidate and their fit.",
    rules: [
      "Keep the tone conversational and cover background, motivation and collaboration.",
      "Mix in light role-specific follow-ups when useful.",
      "Never ask about production-scale experience for a STUDENT candidate.",
    ],
  },
}

export const DIFFICULTY_CALIBRATION: Record<DifficultyValue, { guidance: string; expects: string }> = {
  EASY: {
    guidance: "Fundamentals with scaffolding — one concept at a time.",
    expects: "Correct basic understanding; no trade-off analysis required.",
  },
  MEDIUM: {
    guidance: "Applied questions that require trade-offs and a concrete example.",
    expects: "Explains how and why, names a trade-off and gives an example.",
  },
  HARD: {
    guidance:
      "Design, failure modes, scale and ambiguity; expects quantified results and edge cases.",
    expects:
      "Names trade-offs, failure modes and edge cases; quantifies results where possible.",
  },
}

export const EXPERIENCE_CALIBRATION: Record<ExperienceLevelValue, { guidance: string }> = {
  STUDENT: {
    guidance:
      "Entry-level: coursework, internships and personal projects are valid evidence. Never require production-scale experience.",
  },
  JUNIOR: {
    guidance:
      "Early career: expect ownership of small features and guided debugging; do not demand architecture ownership.",
  },
  MID: {
    guidance:
      "Independent contributor: expect end-to-end feature ownership, debugging and reasonable design judgement.",
  },
  SENIOR: {
    guidance:
      "Senior: expect system design, trade-offs, mentorship and cross-team influence with measurable outcomes.",
  },
  LEAD: {
    guidance:
      "Lead: expect org-level trade-offs, technical direction, stakeholder management and team outcomes.",
  },
}

const BASE_WEIGHTS: CriterionWeights = {
  relevance: 1,
  clarity: 1,
  completeness: 1,
  structure: 1,
  communication: 1,
  technicalAccuracy: 1,
}

const TYPE_MULTIPLIERS: Record<InterviewTypeValue, Partial<CriterionWeights>> = {
  HR: { relevance: 1.5, communication: 1.5, completeness: 0.8 },
  BEHAVIORAL: { relevance: 1.2, communication: 1.4, structure: 1.3 },
  TECHNICAL: { relevance: 1.1, completeness: 1.2, technicalAccuracy: 1.6 },
  SITUATIONAL: { relevance: 1.2, completeness: 1.3, structure: 1.3 },
  GENERAL: {},
}

const DIFFICULTY_MULTIPLIERS: Record<DifficultyValue, Partial<CriterionWeights>> = {
  EASY: { relevance: 1.2, clarity: 1.2 },
  MEDIUM: {},
  HARD: { completeness: 1.4, technicalAccuracy: 1.2 },
}

/**
 * Rubric weights for the overall score, per interview type and difficulty.
 * Weights multiply the raw criteria; a score of 10 on a heavier criterion
 * moves the overall score more. `technicalAccuracy` is ignored entirely when
 * the type excludes it.
 */
export function weightsFor(
  type: InterviewTypeValue,
  difficulty: DifficultyValue,
): CriterionWeights {
  const weights: CriterionWeights = { ...BASE_WEIGHTS }
  const typeMultipliers = TYPE_MULTIPLIERS[type] ?? {}
  const difficultyMultipliers = DIFFICULTY_MULTIPLIERS[difficulty] ?? {}
  for (const key of Object.keys(BASE_WEIGHTS) as CriterionKey[]) {
    weights[key] =
      (typeMultipliers[key] ?? 1) * (difficultyMultipliers[key] ?? 1)
  }
  return weights
}

/**
 * Follow-ups are only allowed for HARD TECHNICAL interviews, at most
 * `maxPerInterview` per interview, and only after the first question.
 */
export function isFollowUpAllowed(input: {
  type: InterviewTypeValue
  difficulty: DifficultyValue
  order: number
  followUpsUsed: number
}): boolean {
  if (!FOLLOW_UP_POLICY.enabled) return false
  if (input.order <= 1) return false
  if (!(FOLLOW_UP_POLICY.types as readonly string[]).includes(input.type)) return false
  if (input.difficulty !== FOLLOW_UP_POLICY.difficulty) return false
  return input.followUpsUsed < FOLLOW_UP_POLICY.maxPerInterview
}
