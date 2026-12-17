export const STATS_RANGES = ["30d", "90d", "all"] as const
export type StatsRange = (typeof STATS_RANGES)[number]

export const CATEGORY_ORDER = [
  "Communication",
  "Technical Knowledge",
  "Problem Solving",
  "Answer Structure",
] as const

export function parseRangeParam(value: string | null): StatsRange {
  return value === "30d" || value === "90d" ? value : "all"
}

export type ScoreBand = "needs-work" | "developing" | "strong"

export interface ScoreBandInfo {
  band: ScoreBand
  label: string
  symbol: string
  className: string
}

/**
 * Score bands carry a text label and a distinct symbol in addition to colour,
 * so the information survives grayscale and colour-blind viewing.
 */
export function scoreBand(score: number): ScoreBandInfo {
  if (score < 5) {
    return {
      band: "needs-work",
      label: "Needs work",
      symbol: "▼",
      className: "text-destructive",
    }
  }
  if (score < 7) {
    return {
      band: "developing",
      label: "Developing",
      symbol: "●",
      className: "text-warning",
    }
  }
  return {
    band: "strong",
    label: "Strong",
    symbol: "▲",
    className: "text-success",
  }
}

export function weakestCategory(
  byCategory: Record<string, number>,
): string | null {
  let weakest: string | null = null
  let weakestScore = Number.POSITIVE_INFINITY
  for (const category of CATEGORY_ORDER) {
    const score = byCategory[category]
    if (typeof score === "number" && score < weakestScore) {
      weakestScore = score
      weakest = category
    }
  }
  return weakest
}

export function categoryToInterviewType(category: string | null): string {
  switch (category) {
    case "Technical Knowledge":
      return "TECHNICAL"
    case "Problem Solving":
      return "SITUATIONAL"
    case "Communication":
      return "BEHAVIORAL"
    case "Answer Structure":
      return "BEHAVIORAL"
    default:
      return "GENERAL"
  }
}

export function practiceHref(byCategory: Record<string, number>): string {
  const weakest = weakestCategory(byCategory)
  const type = categoryToInterviewType(weakest)
  return `/interview/new?interviewType=${encodeURIComponent(type)}`
}
