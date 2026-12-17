import { prisma } from "../lib/prisma.ts"

export const STATS_RANGES = ["30d", "90d", "all"] as const
export type StatsRange = (typeof STATS_RANGES)[number]

export interface StatsInterviewRow {
  id: string
  jobTitle: string
  interviewType: string
  difficulty: string
  status: string
  overallScore: number | null
  createdAt: Date
  completedAt: Date | null
}

export interface StatsEvaluationRow {
  communication: number
  technicalAccuracy: number | null
  completeness: number
  structure: number
  weaknesses: string[]
}

export interface StatsTotals {
  interviews: number
  completed: number
  averageScore: number | null
  bestScore: number | null
}

export interface ProgressionPoint {
  date: string
  score: number
  interviewId: string
  jobTitle: string
  interviewType: string
}

export interface CommonWeakness {
  label: string
  count: number
}

export interface RecentInterview {
  id: string
  jobTitle: string
  interviewType: string
  difficulty: string
  status: string
  overallScore: number | null
  createdAt: string
  completedAt: string | null
}

export interface StatsResponse {
  totals: StatsTotals
  byCategory: Record<string, number>
  progression: ProgressionPoint[]
  commonWeaknesses: CommonWeakness[]
  recentInterviews: RecentInterview[]
  range: StatsRange
}

const round1 = (value: number): number => Math.round(value * 10) / 10

/** Lowercase, trim, collapse inner whitespace and strip trailing punctuation. */
export function normalizeWeakness(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,!?;:]+$/g, "").trim()
}

/**
 * Groups exact matches after normalisation, keeps the first-seen label for
 * display, and returns the top `limit` weaknesses by count (ties sorted by
 * label for deterministic output).
 */
export function aggregateWeaknesses(
  evaluations: Array<{ weaknesses: readonly string[] }>,
  limit = 5,
): CommonWeakness[] {
  const groups = new Map<string, { label: string; count: number }>()

  for (const evaluation of evaluations) {
    for (const raw of evaluation.weaknesses) {
      const key = normalizeWeakness(raw)
      if (!key) continue
      const existing = groups.get(key)
      if (existing) {
        existing.count += 1
      } else {
        groups.set(key, { label: raw.trim(), count: 1 })
      }
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return round1(values.reduce((sum, value) => sum + value, 0) / values.length)
}

function averageOptional(values: Array<number | null>): number | null {
  return average(values.filter((value): value is number => typeof value === "number"))
}

/** Earliest createdAt included in the range; null means no lower bound. */
export function rangeStart(range: StatsRange, now: Date = new Date()): Date | null {
  if (range === "all") return null
  const days = range === "30d" ? 30 : 90
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
}

export function computeStats(input: {
  interviews: StatsInterviewRow[]
  evaluations: StatsEvaluationRow[]
  range: StatsRange
}): StatsResponse {
  const { interviews, evaluations, range } = input

  const completed = interviews.filter((interview) => interview.status === "COMPLETED")
  const completedScores = completed
    .map((interview) => interview.overallScore)
    .filter((score): score is number => typeof score === "number")

  const totals: StatsTotals = {
    interviews: interviews.length,
    completed: completed.length,
    averageScore: average(completedScores),
    bestScore: completedScores.length > 0 ? round1(Math.max(...completedScores)) : null,
  }

  // Category averages derived from per-answer evaluations:
  // Communication <- communication, Technical Knowledge <- technicalAccuracy,
  // Problem Solving <- completeness, Answer Structure <- structure.
  const categoryValues: Record<string, Array<number | null>> = {
    Communication: evaluations.map((evaluation) => evaluation.communication),
    "Technical Knowledge": evaluations.map((evaluation) => evaluation.technicalAccuracy),
    "Problem Solving": evaluations.map((evaluation) => evaluation.completeness),
    "Answer Structure": evaluations.map((evaluation) => evaluation.structure),
  }

  const byCategory: Record<string, number> = {}
  for (const [category, values] of Object.entries(categoryValues)) {
    const avg = averageOptional(values)
    if (avg !== null) byCategory[category] = avg
  }

  const progression: ProgressionPoint[] = completed
    .filter(
      (interview): interview is StatsInterviewRow & {
        overallScore: number
        completedAt: Date
      } => typeof interview.overallScore === "number" && interview.completedAt !== null,
    )
    .sort(
      (a, b) =>
        a.completedAt.getTime() - b.completedAt.getTime() || a.id.localeCompare(b.id),
    )
    .map((interview) => ({
      date: interview.completedAt.toISOString().slice(0, 10),
      score: round1(interview.overallScore),
      interviewId: interview.id,
      jobTitle: interview.jobTitle,
      interviewType: interview.interviewType,
    }))

  const recentInterviews: RecentInterview[] = [...interviews]
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
    )
    .slice(0, 5)
    .map((interview) => ({
      id: interview.id,
      jobTitle: interview.jobTitle,
      interviewType: interview.interviewType,
      difficulty: interview.difficulty,
      status: interview.status,
      overallScore:
        typeof interview.overallScore === "number"
          ? round1(interview.overallScore)
          : null,
      createdAt: interview.createdAt.toISOString(),
      completedAt: interview.completedAt ? interview.completedAt.toISOString() : null,
    }))

  return {
    totals,
    byCategory,
    progression,
    commonWeaknesses: aggregateWeaknesses(evaluations),
    recentInterviews,
    range,
  }
}

export const statsService = {
  async getForUser(userId: string, range: StatsRange): Promise<StatsResponse> {
    const cutoff = rangeStart(range)
    const dateFilter = cutoff ? { gte: cutoff } : undefined

    const interviews = (await prisma.interview.findMany({
      where: {
        userId,
        status: { not: "ABANDONED" },
        ...(dateFilter ? { createdAt: dateFilter } : {}),
      },
      select: {
        id: true,
        jobTitle: true,
        interviewType: true,
        difficulty: true,
        status: true,
        overallScore: true,
        createdAt: true,
        completedAt: true,
      },
      orderBy: { createdAt: "asc" },
    })) as StatsInterviewRow[]

    const evaluations = (await prisma.evaluation.findMany({
      where: {
        answer: {
          question: {
            interview: {
              userId,
              status: { not: "ABANDONED" },
              ...(dateFilter ? { createdAt: dateFilter } : {}),
            },
          },
        },
      },
      select: {
        communication: true,
        technicalAccuracy: true,
        completeness: true,
        structure: true,
        weaknesses: true,
      },
    })) as StatsEvaluationRow[]

    return computeStats({ interviews, evaluations, range })
  },
}
