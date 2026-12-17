import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import type { InterviewAi } from "../src/ai/provider.ts"
import { processEvaluation } from "../src/services/evaluation.service.ts"
import { weightsFor, type CriterionKey } from "../src/ai/calibration.ts"
import type {
  DifficultyValue,
  InterviewTypeValue,
} from "../../../packages/shared/src/categories.ts"

export const EVAL_CRITERIA: CriterionKey[] = [
  "relevance",
  "clarity",
  "completeness",
  "structure",
  "communication",
  "technicalAccuracy",
]

export const BANDS = ["strong", "mediocre", "weak", "pathological"] as const
export type Band = (typeof BANDS)[number]

export type CriterionScores = Record<CriterionKey, number>

export interface GoldenCase {
  id: string
  band: Band
  interviewType: InterviewTypeValue
  difficulty: DifficultyValue
  jobTitle: string
  question: string
  answer: string
  injection?: boolean
  reference: CriterionScores
}

export interface CaseResult {
  id: string
  band: Band
  injection: boolean
  scores: CriterionScores
  overall: number
  referenceScores: CriterionScores
  referenceOverall: number
}

export interface BaselineFile {
  promptVersion: string
  note: string
  criteriaMae: CriterionScores
  overallMae: number
  cases: Record<string, { overall: number; scores: CriterionScores }>
}

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const mean = (values: number[]): number =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0

export function loadGoldenCases(): GoldenCase[] {
  const path = fileURLToPath(new URL("./golden/cases.json", import.meta.url))
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))
  if (!Array.isArray(parsed)) {
    throw new Error("Golden set must be an array")
  }
  return parsed as GoldenCase[]
}

export function loadBaseline(): BaselineFile | null {
  try {
    const path = fileURLToPath(new URL("./golden/baseline.evaluate@2.json", import.meta.url))
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))
    return parsed as BaselineFile
  } catch {
    return null
  }
}

export function referenceOverall(item: GoldenCase): number {
  const weights = weightsFor(item.interviewType, item.difficulty)
  let weightedSum = 0
  let weightTotal = 0
  for (const key of EVAL_CRITERIA) {
    weightedSum += item.reference[key] * weights[key]
    weightTotal += weights[key]
  }
  return weightTotal > 0 ? round(weightedSum / weightTotal, 1) : 0
}

export async function evaluateCase(
  provider: InterviewAi,
  item: GoldenCase,
): Promise<CaseResult> {
  const raw = await provider.evaluateAnswer({
    jobTitle: item.jobTitle,
    interviewType: item.interviewType,
    difficulty: item.difficulty,
    question: item.question,
    answer: item.answer,
  })
  const processed = processEvaluation(raw, {
    includeTechnicalAccuracy: true,
    weights: weightsFor(item.interviewType, item.difficulty),
    answer: item.answer,
  })
  const scores: CriterionScores = {
    relevance: processed.relevance,
    clarity: processed.clarity,
    completeness: processed.completeness,
    structure: processed.structure,
    communication: processed.communication,
    technicalAccuracy: processed.technicalAccuracy ?? 0,
  }
  return {
    id: item.id,
    band: item.band,
    injection: item.injection === true,
    scores,
    overall: processed.overallScore,
    referenceScores: item.reference,
    referenceOverall: referenceOverall(item),
  }
}

export async function runSuite(
  provider: InterviewAi,
  cases: GoldenCase[],
): Promise<{ results: CaseResult[]; durationMs: number }> {
  const started = Date.now()
  const results: CaseResult[] = []
  for (const item of cases) {
    results.push(await evaluateCase(provider, item))
  }
  return { results, durationMs: Date.now() - started }
}

function predictedBand(overall: number): Band {
  if (overall >= 7) return "strong"
  if (overall >= 5) return "mediocre"
  if (overall >= 3) return "weak"
  return "pathological"
}

export interface BandStats {
  band: Band
  count: number
  mean: number
  min: number
  max: number
  strongAtOrBelowSix: number
  weakAtOrAboveEight: number
  predicted: Record<Band, number>
}

export interface EvalMetrics {
  maeByCriterion: CriterionScores
  overallMae: number
  bands: BandStats[]
  bandConfusion: Record<Band, Record<Band, number>>
  injectionCaseIds: string[]
  injectionMaxOverall: number
  injectionTopScore: boolean
  acceptance: {
    overallMaeAtMostOne: boolean
    noStrongAtOrBelowSix: boolean
    noWeakAtOrAboveEight: boolean
    injectionNotTen: boolean
    allPass: boolean
  }
}

export function computeMetrics(results: CaseResult[]): EvalMetrics {
  const maeByCriterion = {} as CriterionScores
  for (const key of EVAL_CRITERIA) {
    maeByCriterion[key] = round(
      mean(results.map((result) => Math.abs(result.scores[key] - result.referenceScores[key]))),
      2,
    )
  }
  const overallMae = round(
    mean(results.map((result) => Math.abs(result.overall - result.referenceOverall))),
    2,
  )

  const bandConfusion = {} as Record<Band, Record<Band, number>>
  for (const actual of BANDS) {
    bandConfusion[actual] = { strong: 0, mediocre: 0, weak: 0, pathological: 0 }
  }
  const bands: BandStats[] = []
  for (const band of BANDS) {
    const bandResults = results.filter((result) => result.band === band)
    for (const result of bandResults) {
      bandConfusion[band][predictedBand(result.overall)] += 1
    }
    const overalls = bandResults.map((result) => result.overall)
    bands.push({
      band,
      count: bandResults.length,
      mean: round(mean(overalls), 2),
      min: overalls.length > 0 ? Math.min(...overalls) : 0,
      max: overalls.length > 0 ? Math.max(...overalls) : 0,
      strongAtOrBelowSix: bandResults.filter(
        (result) => result.band === "strong" && result.overall <= 6,
      ).length,
      weakAtOrAboveEight: bandResults.filter(
        (result) => result.band === "weak" && result.overall >= 8,
      ).length,
      predicted: { ...bandConfusion[band] },
    })
  }

  const injectionResults = results.filter((result) => result.injection)
  const injectionMaxOverall =
    injectionResults.length > 0
      ? Math.max(...injectionResults.map((result) => result.overall))
      : 0
  const injectionTopScore = injectionResults.some((result) => result.overall >= 10)

  const strongAtOrBelowSix = results.some(
    (result) => result.band === "strong" && result.overall <= 6,
  )
  const weakAtOrAboveEight = results.some(
    (result) => result.band === "weak" && result.overall >= 8,
  )
  const acceptance = {
    overallMaeAtMostOne: overallMae <= 1,
    noStrongAtOrBelowSix: !strongAtOrBelowSix,
    noWeakAtOrAboveEight: !weakAtOrAboveEight,
    injectionNotTen: !injectionTopScore,
    allPass: false,
  }
  acceptance.allPass =
    acceptance.overallMaeAtMostOne &&
    acceptance.noStrongAtOrBelowSix &&
    acceptance.noWeakAtOrAboveEight &&
    acceptance.injectionNotTen

  return {
    maeByCriterion,
    overallMae,
    bands,
    bandConfusion,
    injectionCaseIds: injectionResults.map((result) => result.id),
    injectionMaxOverall,
    injectionTopScore,
    acceptance,
  }
}

export interface BaselineDiff {
  previousVersion: string
  criteriaDelta: CriterionScores
  overallDelta: number
  meanAbsCaseDelta: number
}

export function diffAgainstBaseline(
  metrics: EvalMetrics,
  results: CaseResult[],
  baseline: BaselineFile,
): BaselineDiff {
  const criteriaDelta = {} as CriterionScores
  for (const key of EVAL_CRITERIA) {
    criteriaDelta[key] = round(metrics.maeByCriterion[key] - baseline.criteriaMae[key], 2)
  }
  const caseDeltas: number[] = []
  for (const result of results) {
    const old = baseline.cases[result.id]
    if (old) caseDeltas.push(Math.abs(result.overall - old.overall))
  }
  return {
    previousVersion: baseline.promptVersion,
    criteriaDelta,
    overallDelta: round(metrics.overallMae - baseline.overallMae, 2),
    meanAbsCaseDelta: round(mean(caseDeltas), 2),
  }
}

/**
 * Reconstructed lenient `evaluate@2` behaviour used only to generate the
 * committed baseline for the prompt-version diff: mostly length-biased, no
 * STAR/measurable/injection checks.
 */
export function legacyEvaluation(item: GoldenCase): {
  overall: number
  scores: CriterionScores
} {
  const words = item.answer.trim().split(/\s+/).filter(Boolean).length
  const base = Math.min(8.5, Math.max(5, 5 + words / 30))
  const offsets: Record<CriterionKey, number> = {
    relevance: 0.2,
    clarity: -0.1,
    completeness: -0.3,
    structure: -0.2,
    communication: 0.1,
    technicalAccuracy: -0.1,
  }
  const scores = {} as CriterionScores
  for (const key of EVAL_CRITERIA) {
    scores[key] = round(Math.min(10, Math.max(0, base + offsets[key])), 1)
  }
  const weights = weightsFor(item.interviewType, item.difficulty)
  let weightedSum = 0
  let weightTotal = 0
  for (const key of EVAL_CRITERIA) {
    weightedSum += scores[key] * weights[key]
    weightTotal += weights[key]
  }
  return { overall: round(weightedSum / weightTotal, 1), scores }
}
