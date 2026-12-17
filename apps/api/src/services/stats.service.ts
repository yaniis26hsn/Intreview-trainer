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

const WEAKNESS_STOPWORDS = new Set([
  "no",
  "not",
  "the",
  "a",
  "an",
  "of",
  "to",
  "in",
  "and",
  "or",
  "with",
  "for",
  "without",
  "does",
  "doesn",
  "don",
  "is",
  "are",
  "was",
  "were",
  "lacks",
  "lack",
  "lacking",
  "missing",
  "misses",
  "more",
  "much",
  "too",
  "very",
  "your",
  "you",
  "their",
  "its",
  "it",
  "be",
  "been",
  "has",
  "have",
  "had",
  "that",
  "this",
  "can",
  "could",
  "should",
  "would",
  "need",
  "needs",
  "needed",
  "use",
  "uses",
  "using",
  "include",
  "includes",
  "including",
  "answer",
  "answers",
  "response",
])

function stemWeaknessToken(token: string): string {
  if (token.length > 4 && token.endsWith("ing")) return token.slice(0, -3)
  if (token.length > 4 && token.endsWith("ed")) return token.slice(0, -2)
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1)
  return token
}

const WEAKNESS_TOKEN_ALIASES: Record<string, string> = {
  outcome: "result",
  impact: "result",
  illustration: "example",
  illustrations: "example",
}

function weaknessTokens(normalized: string): Set<string> {
  const prepared = normalized.replace(/trade[\s-]?offs?/g, "tradeoff")
  const tokens = prepared.match(/[a-z0-9]+/g) ?? []
  return new Set(
    tokens
      .filter((token) => token.length > 1 && !WEAKNESS_STOPWORDS.has(token))
      .map(stemWeaknessToken)
      .map((token) => WEAKNESS_TOKEN_ALIASES[token] ?? token),
  )
}

function compactWeakness(normalized: string): string {
  return normalized.replace(/[^a-z0-9]/g, "")
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        (current[j - 1] ?? 0) + 1,
        (previous[j] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      )
    }
    previous = current
  }
  return previous[b.length] ?? 0
}

/**
 * Deterministic similarity between two weakness labels in [0, 1]. Combines
 * token overlap (after stopword removal and light stemming) with a compact
 * edit-distance ratio. Used instead of embeddings because no module installs
 * are allowed (decision E-25).
 */
export function weaknessSimilarity(a: string, b: string): number {
  const normA = normalizeWeakness(a)
  const normB = normalizeWeakness(b)
  if (!normA || !normB) return 0
  if (normA === normB) return 1

  const setA = weaknessTokens(normA)
  const setB = weaknessTokens(normB)
  let tokenSim = 0
  if (setA.size > 0 && setB.size > 0) {
    let intersection = 0
    for (const token of setA) {
      if (setB.has(token)) intersection += 1
    }
    const union = setA.size + setB.size - intersection
    const jaccard = union > 0 ? intersection / union : 0
    const containment = intersection / Math.min(setA.size, setB.size)
    tokenSim = Math.max(jaccard, containment * 0.85)
  }

  const compactA = compactWeakness(normA)
  const compactB = compactWeakness(normB)
  const maxLength = Math.max(compactA.length, compactB.length)
  const editSim =
    maxLength > 0 ? 1 - levenshtein(compactA, compactB) / maxLength : 0
  return Math.max(tokenSim, editSim)
}

/** Labels at or above this similarity are merged into the same cluster. */
export const WEAKNESS_SIMILARITY_THRESHOLD = 0.6

const weaknessClusterCache = new Map<string, CommonWeakness[]>()
const WEAKNESS_CACHE_MAX = 100

/** Clears the in-memory weakness-cluster cache (used between tests). */
export function clearWeaknessClusterCache(): void {
  weaknessClusterCache.clear()
}

function weaknessCacheKey(
  evaluations: Array<{ weaknesses: readonly string[] }>,
  limit: number,
): string {
  const parts: string[] = []
  for (const evaluation of evaluations) {
    for (const raw of evaluation.weaknesses) {
      const normalized = normalizeWeakness(raw)
      if (normalized) parts.push(normalized)
    }
  }
  return `${limit}\u0002${parts.join("\u0001")}`
}

/**
 * Clusters near-duplicate weaknesses (e.g. "No measurable results" and
 * "Lacks measurable result") deterministically, keeps the first-seen label for
 * display, and returns the top `limit` clusters by count (ties sorted by label).
 * Results are cached in memory by the exact input list.
 */
export function aggregateWeaknesses(
  evaluations: Array<{ weaknesses: readonly string[] }>,
  limit = 5,
): CommonWeakness[] {
  const cacheKey = weaknessCacheKey(evaluations, limit)
  const cached = weaknessClusterCache.get(cacheKey)
  if (cached) return cached.map((entry) => ({ ...entry }))

  const clusters: Array<{
    label: string
    norm: string
    count: number
  }> = []

  for (const evaluation of evaluations) {
    for (const raw of evaluation.weaknesses) {
      const norm = normalizeWeakness(raw)
      if (!norm) continue
      const match = clusters.find(
        (cluster) =>
          cluster.norm === norm ||
          weaknessSimilarity(cluster.norm, norm) >= WEAKNESS_SIMILARITY_THRESHOLD,
      )
      if (match) {
        match.count += 1
      } else {
        clusters.push({ label: raw.trim(), norm, count: 1 })
      }
    }
  }

  const result = clusters
    .map((cluster) => ({ label: cluster.label, count: cluster.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)

  if (weaknessClusterCache.size >= WEAKNESS_CACHE_MAX) {
    weaknessClusterCache.clear()
  }
  weaknessClusterCache.set(cacheKey, result)
  return result.map((entry) => ({ ...entry }))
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
