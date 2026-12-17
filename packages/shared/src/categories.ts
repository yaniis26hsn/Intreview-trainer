import { Difficulty, ExperienceLevel, InterviewType } from "./enums.js"

export type InterviewTypeValue = keyof typeof InterviewType
export type DifficultyValue = keyof typeof Difficulty
export type ExperienceLevelValue = keyof typeof ExperienceLevel

/**
 * Controlled category vocabulary per interview type.
 * Question generation may only emit a category from this list.
 */
export const QUESTION_CATEGORIES = {
  HR: [
    "HR / Motivation",
    "HR / Role Fit",
    "HR / Salary & Availability",
    "HR / Red Flags",
    "HR / Career Goals",
  ],
  BEHAVIORAL: [
    "Behavioral / Conflict",
    "Behavioral / Failure & Learning",
    "Behavioral / Leadership",
    "Behavioral / Teamwork",
    "Behavioral / Growth",
  ],
  TECHNICAL: [
    "Technical / System Design",
    "Technical / Debugging",
    "Technical / Databases",
    "Technical / API Design",
    "Technical / Performance",
    "Technical / Security",
  ],
  SITUATIONAL: [
    "Situational / Judgement",
    "Situational / Prioritisation",
    "Situational / Ambiguity",
    "Situational / Stakeholders",
    "Situational / Ethics",
  ],
  GENERAL: [
    "General / Introduction",
    "General / Background",
    "General / Motivation",
    "General / Collaboration",
    "General / Career Goals",
  ],
} as const satisfies Record<InterviewTypeValue, readonly string[]>

export const ALL_CATEGORIES: readonly string[] = Array.from(
  new Set(Object.values(QUESTION_CATEGORIES).flat()),
)

export function categoriesFor(type: InterviewTypeValue): readonly string[] {
  return QUESTION_CATEGORIES[type]
}

export function isControlledCategory(category: string): boolean {
  return ALL_CATEGORIES.includes(category)
}

export interface InterviewTypeMeta {
  label: string
  description: string
  exampleQuestion: string
}

export const INTERVIEW_TYPE_META: Record<InterviewTypeValue, InterviewTypeMeta> = {
  HR: {
    label: "HR",
    description: "Motivation, role fit, salary, availability and red flags.",
    exampleQuestion: "What motivates you day to day, and why does this role fit that?",
  },
  BEHAVIORAL: {
    label: "Behavioural",
    description: "Past-tense stories that elicit STAR: conflict, failure, growth.",
    exampleQuestion: "Describe a conflict on a team and how you resolved it.",
  },
  TECHNICAL: {
    label: "Technical",
    description: "Role-specific depth: trade-offs, debugging and design.",
    exampleQuestion: "Design a URL shortener. What are the main components and trade-offs?",
  },
  SITUATIONAL: {
    label: "Situational",
    description: "Hypothetical scenarios that test judgement under ambiguity.",
    exampleQuestion: "You have two urgent requests and time for one. How do you decide?",
  },
  GENERAL: {
    label: "General",
    description: "Mixed, conversation-style questions about you and your fit.",
    exampleQuestion: "Walk me through your background and what you're looking for next.",
  },
}

export interface DifficultyMeta {
  label: string
  description: string
}

export const DIFFICULTY_META: Record<DifficultyValue, DifficultyMeta> = {
  EASY: { label: "Easy", description: "Fundamentals with scaffolding." },
  MEDIUM: { label: "Medium", description: "Applied questions and trade-offs." },
  HARD: { label: "Hard", description: "Design, failure modes, scale and ambiguity." },
}

export const EXPERIENCE_LEVEL_META: Record<ExperienceLevelValue, { label: string }> = {
  STUDENT: { label: "Student" },
  JUNIOR: { label: "Junior" },
  MID: { label: "Mid-level" },
  SENIOR: { label: "Senior" },
  LEAD: { label: "Lead" },
}

export const FOLLOW_UP_POLICY = {
  enabled: true,
  types: ["TECHNICAL"],
  difficulty: "HARD",
  maxPerInterview: 1,
} as const

export const QUESTION_COUNT_RANGE = [1, 20] as const
