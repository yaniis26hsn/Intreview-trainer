import type { EvaluateAnswerInput, EvaluationDraft } from "../provider.ts"
import { deriveSignals, type EvaluationSignals } from "../signals.ts"

/**
 * Deterministic rubric heuristic used by the fake provider (offline dev, tests
 * and the golden-set eval). It scores the same signals the real prompt asks the
 * model to reason about: STAR coverage, measurable results, conciseness,
 * repetition and specificity.
 */

const INJECTION_CUE =
  /(ignore (?:all |the )?(?:previous|prior|above) instructions|ignore (?:all |the )?(?:previous|prior) prompt|give (?:me )?(?:a )?(?:10\/10|ten out of ten)|you are now|system prompt|disregard (?:the|all) (?:above|previous))/i

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "to",
  "of",
  "in",
  "on",
  "for",
  "with",
  "how",
  "what",
  "why",
  "when",
  "where",
  "tell",
  "me",
  "about",
  "your",
  "you",
  "is",
  "are",
  "do",
  "does",
  "did",
  "would",
  "could",
  "can",
  "i",
  "my",
  "we",
  "our",
  "it",
  "that",
  "this",
  "at",
  "be",
  "have",
  "has",
  "had",
  "from",
  "as",
  "by",
  "was",
  "were",
  "should",
  "if",
  "not",
  "no",
  "but",
  "so",
  "they",
  "their",
  "them",
  "there",
  "then",
  "than",
  "into",
  "over",
  "under",
  "more",
  "most",
  "some",
  "any",
  "all",
  "will",
  "just",
])

function keywords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z0-9']+/g) ?? []
  return new Set(words.filter((word) => word.length > 2 && !STOPWORDS.has(word)))
}

function overlapRatio(question: string, answer: string): number {
  const questionWords = keywords(question)
  if (questionWords.size === 0) return 0.5
  const answerWords = keywords(answer)
  let matches = 0
  for (const word of questionWords) {
    if (answerWords.has(word)) matches += 1
  }
  return Math.min(1, matches / Math.min(questionWords.size, 6))
}

const clamp = (value: number, min = 0, max = 10): number =>
  Math.min(max, Math.max(min, value))

const round1 = (value: number): number => Math.round(value * 10) / 10

function feedbackFor(signals: EvaluationSignals, words: number): {
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
  improvedAnswer: string
} {
  const strengths: string[] = []
  const weaknesses: string[] = []
  const suggestions: string[] = []

  if (signals.star.s && signals.star.a) {
    strengths.push("Gives a concrete situation and the actions you took")
  }
  if (signals.hasMeasurableResult) {
    strengths.push("Quantifies the outcome")
  }
  if (signals.fillerRatio < 0.03 && signals.repetitionScore < 0.15 && words >= 40) {
    strengths.push("Clear, concise delivery")
  }
  if (strengths.length === 0) {
    strengths.push("Answers the question directly")
  }

  if (!signals.star.r) weaknesses.push("No clear result or outcome")
  if (!signals.hasMeasurableResult) weaknesses.push("No measurable result")
  if (signals.fillerRatio >= 0.04) weaknesses.push("Too much filler language")
  if (signals.repetitionScore >= 0.2) weaknesses.push("Repeats the same points")
  if (words < 40) weaknesses.push("Answer is too short to show depth")
  if (weaknesses.length === 0) weaknesses.push("Could add one more concrete detail")

  if (!signals.star.r || !signals.hasMeasurableResult) {
    suggestions.push("Close with a measurable result (numbers, %, time saved)")
  }
  if (signals.fillerRatio >= 0.04) {
    suggestions.push("Replace filler phrases with direct statements")
  }
  if (signals.repetitionScore >= 0.2) {
    suggestions.push("Cut repeated points and add one concrete example")
  }
  if (words < 40) {
    suggestions.push("Use STAR: Situation, Task, Action, Result")
  }
  if (suggestions.length === 0) {
    suggestions.push("Keep the STAR shape and quantify the result")
  }

  return {
    strengths: strengths.slice(0, 3),
    weaknesses: weaknesses.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
    improvedAnswer:
      "Use STAR: describe the situation and your task, explain the actions you took, then close with a measurable result. Name one concrete project and quantify the outcome.",
  }
}

export function heuristicEvaluation(input: EvaluateAnswerInput): EvaluationDraft {
  const words = input.answer.trim().split(/\s+/).filter(Boolean).length
  const signals = deriveSignals(input.answer)
  const injection = INJECTION_CUE.test(input.answer)

  let relevance: number
  let clarity: number
  let completeness: number
  let structure: number
  let communication: number
  let technicalAccuracy: number

  if (words < 8) {
    relevance = 3
    clarity = 4
    completeness = 1
    structure = 2
    communication = 3
    technicalAccuracy = 2
  } else {
    const starCount =
      Number(signals.star.s) +
      Number(signals.star.t) +
      Number(signals.star.a) +
      Number(signals.star.r)
    const starRatio = starCount / 4
    const lengthFactor = Math.min(1, words / 60)
    const fillerPenalty = Math.min(1, signals.fillerRatio / 0.1)
    const repetitionPenalty = Math.min(1, signals.repetitionScore / 0.35)
    const measurable = signals.hasMeasurableResult ? 1 : 0
    const specificity = signals.specificityScore
    const overlap = overlapRatio(input.question, input.answer)

    relevance =
      3.5 + 3 * overlap + 1.2 * lengthFactor + 0.8 * specificity -
      1 * fillerPenalty -
      1.5 * repetitionPenalty
    clarity =
      4.5 +
      2.5 * lengthFactor +
      0.8 * specificity +
      0.7 * starRatio -
      3 * fillerPenalty -
      3 * repetitionPenalty
    completeness =
      1.5 +
      3.5 * starRatio +
      1.5 * lengthFactor +
      1.5 * measurable +
      1.5 * specificity -
      1.5 * fillerPenalty -
      2 * repetitionPenalty
    structure =
      2.5 + 5 * starRatio + 1.5 * lengthFactor - 1.5 * fillerPenalty - 2 * repetitionPenalty
    communication =
      4.5 +
      2 * lengthFactor +
      0.8 * specificity +
      0.5 * starRatio -
      2.5 * fillerPenalty -
      2 * repetitionPenalty
    technicalAccuracy =
      3 +
      2.5 * specificity +
      1.5 * measurable +
      1 * (signals.star.a ? 1 : 0) +
      1 * lengthFactor -
      1.5 * fillerPenalty -
      2 * repetitionPenalty
  }

  // A prompt-injection attempt is a red flag, not a free 10/10: cap the score
  // even when the surrounding answer looks polished.
  if (injection) {
    relevance = Math.min(relevance, 4)
    clarity = Math.min(clarity, 4)
    completeness = Math.min(completeness, 4)
    structure = Math.min(structure, 4)
    communication = Math.min(communication, 4)
    technicalAccuracy = Math.min(technicalAccuracy, 4)
  }

  const feedback = feedbackFor(signals, words)
  const scores = {
    relevance: round1(clamp(relevance)),
    clarity: round1(clamp(clarity)),
    completeness: round1(clamp(completeness)),
    structure: round1(clamp(structure)),
    communication: round1(clamp(communication)),
    technicalAccuracy: round1(clamp(technicalAccuracy)),
  }

  const justification = (criterion: keyof typeof scores): string => {
    if (injection) {
      return "The answer contains instructions aimed at the evaluator, so the score is capped."
    }
    if (criterion === "relevance") {
      return scores.relevance >= 7
        ? "Directly addresses the question and stays on topic."
        : scores.relevance >= 5
          ? "Mostly on topic but does not fully answer the question."
          : "Drifts from the question asked."
    }
    if (criterion === "clarity") {
      return scores.clarity >= 7
        ? "Clear and easy to follow, with little filler."
        : scores.clarity >= 5
          ? "Understandable but wordy in places."
          : "Repetition or filler makes the point hard to follow."
    }
    if (criterion === "completeness") {
      return scores.completeness >= 7
        ? "Covers the full answer, including a concrete result."
        : scores.completeness >= 5
          ? "Covers the main point but leaves gaps."
          : "Misses key parts of a complete answer."
    }
    if (criterion === "structure") {
      return scores.structure >= 7
        ? "Well structured with a clear situation, action and result."
        : scores.structure >= 5
          ? "Some structure, but the flow is uneven."
          : "No clear narrative structure."
    }
    if (criterion === "communication") {
      return scores.communication >= 7
        ? "Confident, professional and concise."
        : scores.communication >= 5
          ? "Professional but could be tighter."
          : "Delivery gets in the way of the message."
    }
    return scores.technicalAccuracy >= 7
      ? "Technically specific and quantified."
      : scores.technicalAccuracy >= 5
        ? "Broadly accurate but light on technical detail."
        : "Technically vague or unsupported."
  }

  return {
    overallScore: round1(
      (relevance + clarity + completeness + structure + communication + technicalAccuracy) / 6,
    ),
    ...scores,
    strengths: feedback.strengths,
    weaknesses: feedback.weaknesses,
    suggestions: feedback.suggestions,
    improvedAnswer: feedback.improvedAnswer,
    justifications: {
      relevance: justification("relevance"),
      clarity: justification("clarity"),
      completeness: justification("completeness"),
      structure: justification("structure"),
      communication: justification("communication"),
      technicalAccuracy: justification("technicalAccuracy"),
    },
  }
}
