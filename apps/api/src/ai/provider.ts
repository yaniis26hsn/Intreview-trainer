import { InterviewType, Difficulty, ExperienceLevel } from "../../../../packages/shared/src/enums.ts"
import type { CriterionKey } from "./calibration.ts"

export type EvaluationJustifications = Partial<Record<CriterionKey, string>>

type ExperienceLevelValue = keyof typeof ExperienceLevel
type InterviewTypeValue = keyof typeof InterviewType
type DifficultyValue = keyof typeof Difficulty

export interface GenerateQuestionInput {
  jobTitle: string
  experienceLevel: ExperienceLevelValue
  interviewType: InterviewTypeValue
  difficulty: DifficultyValue
  order: number
  total: number
  askedCategories: string[]
  previousQuestions: string[]
  /** True when a follow-up question is allowed for this slot (HARD TECHNICAL only). */
  allowFollowUp?: boolean
  /** Number of follow-ups already asked in this interview. */
  followUpsUsed?: number
  /** Extracted CV profile when the interview is linked to a CV. */
  cvProfile?: CvProfile | null
}

export interface EvaluateAnswerInput {
  jobTitle: string
  interviewType: InterviewTypeValue
  difficulty: DifficultyValue
  question: string
  answer: string
  /** Extracted CV profile when the interview is linked to a CV. */
  cvProfile?: CvProfile | null
}

export interface SummaryInput {
  questions: Array<{ content: string; score: number; category: string }>
}

export interface AnalyzeCvInput {
  text: string
}

export interface QuestionDraft {
  content: string
  category: string
  difficulty: DifficultyValue
  isFollowUp: boolean
}

export interface EvaluationDraft {
  overallScore: number
  relevance: number
  clarity: number
  completeness: number
  structure: number
  communication: number
  technicalAccuracy?: number
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
  improvedAnswer: string
  /** One-line "why this score" per criterion (evaluate@3+). */
  justifications?: EvaluationJustifications
}

export interface InterviewSummary {
  overallScore: number
  byCategory: Record<string, number>
  strongestAreas: string[]
  weakestAreas: string[]
  recommendations: string[]
  suggestedTopics: string[]
  closingMessage: string
}

export interface CvProfile {
  education: Array<{ institution: string; degree: string; years?: string }>
  experience: Array<{ company: string; role: string; period?: string; highlights: string[] }>
  projects: Array<{ name: string; description: string; technologies: string[] }>
  skills: string[]
  technologies: string[]
  summaryLine: string
}

export interface ResolvedProvider {
  protocol: "OPENAI_COMPATIBLE" | "ANTHROPIC"
  baseUrl: string
  apiKey: string
  model: string
  preset: string
}

export interface InterviewAi {
  generateQuestion(_input: GenerateQuestionInput): Promise<QuestionDraft>
  evaluateAnswer(_input: EvaluateAnswerInput): Promise<EvaluationDraft>
  generateSummary(_input: SummaryInput): Promise<InterviewSummary>
  analyzeCv(_input: AnalyzeCvInput): Promise<CvProfile>
  ping(): Promise<{ ok: boolean; latencyMs: number; model: string }>
}
