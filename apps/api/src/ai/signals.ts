/**
 * Deterministic answer signals used by the deeper evaluation prompt and stored
 * alongside each evaluation. These are intentionally computed locally so the
 * values are reproducible, cheap and never depend on a model returning them.
 */

export interface StarSignals {
  s: boolean
  t: boolean
  a: boolean
  r: boolean
}

export interface EvaluationSignals {
  /** Situation / Task / Action / Result coverage detected in the answer. */
  star: StarSignals
  /** True when the answer contains a quantified outcome (%, time, money, count). */
  hasMeasurableResult: boolean
  /** 0 = no repeated phrasing, 1 = highly repetitive. */
  repetitionScore: number
  /** Share of words that are filler ("um", "basically", "kind of", ...). */
  fillerRatio: number
  /** 0 = generic, 1 = concrete names/numbers/specific detail. */
  specificityScore: number
}

const SITUATION_CUE =
  /\b(?:at (?:my|our|the|a) [a-z]+|when i (?:was|worked|joined|started)|in my (?:last|previous|current|first) (?:role|job|company|project)|during (?:my|a|the)|while (?:working|i was)|last (?:year|month|quarter|week)|on (?:a|the|my) (?:project|team|account))\b/i

const TASK_CUE =
  /\b(?:my (?:task|goal|job|role|responsibility|objective|mission)|i (?:needed|had|was asked|was responsible|had to|was tasked)|responsible for|tasked with|the goal was|i wanted to|we needed to|i was expected to)\b/i

const ACTION_CUE =
  /\b(?:i (?:built|designed|implemented|led|created|wrote|refactored|migrated|analysed|analyzed|developed|fixed|debugged|introduced|automated|coordinated|proposed|set up|ran|owned|reviewed|tested|deployed|reduced|cut|improved)|first,? |then,? |next,? |finally,? |by (?:using|adding|splitting|measuring|moving|replacing))\b/i

const RESULT_CUE =
  /\b(?:as a result|which (?:reduced|increased|improved|cut|saved|led|lowered)|resulted in|reduced|increased|improved|cut|saved|delivered|achieved|outcome|impact|brought down|grew|paid off)\b/i

const MEASURABLE_CUE =
  /(?:\b\d+(?:[.,]\d+)?\s*(?:%|percent\b|x\b|ms\b|s\b|sec(?:ond)?s?\b|min(?:ute)?s?\b|hours?\b|days?\b|weeks?\b|months?\b|years?\b|k\b|m\b|million\b|billion\b|thousand\b|users?\b|customers?\b|requests?\b|stores?\b|transactions?\b|points?\b|people\b|tickets?\b)|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand|million)\s+(?:percent\b|million\b|thousand\b|users?\b|customers?\b|requests?\b|stores?\b|transactions?\b|people\b|hours?\b|days?\b))/i

const FILLER_CUE =
  /\b(?:um+|uh+|basically|actually|literally|honestly|you know|kind of|sort of|i mean|whatever|blah|stuff like that)\b/gi

const WORD_PATTERN = /[a-z0-9']+/g

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

function trigrams(tokens: string[]): string[] {
  const result: string[] = []
  for (let index = 0; index + 2 < tokens.length; index += 1) {
    result.push(`${tokens[index]} ${tokens[index + 1]} ${tokens[index + 2]}`)
  }
  return result
}

export function deriveSignals(answer: string): EvaluationSignals {
  const words = answer.toLowerCase().match(WORD_PATTERN) ?? []
  const contentWords = words.filter((word) => word.length > 2)

  const star: StarSignals = {
    s: SITUATION_CUE.test(answer),
    t: TASK_CUE.test(answer),
    a: ACTION_CUE.test(answer),
    r: RESULT_CUE.test(answer),
  }
  const hasMeasurableResult = MEASURABLE_CUE.test(answer)

  let repetitionScore = 0
  if (contentWords.length >= 6) {
    const grams = trigrams(contentWords)
    if (grams.length > 0) {
      const unique = new Set(grams).size
      repetitionScore = round(1 - unique / grams.length, 2)
    }
  }

  const fillerMatches = answer.match(FILLER_CUE) ?? []
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length
  const fillerRatio = round(fillerMatches.length / Math.max(1, wordCount), 3)

  const uniqueContent = new Set(contentWords).size
  const uniqueRatio = contentWords.length > 0 ? uniqueContent / contentWords.length : 0
  const numericCount = (answer.match(/\b\d+(?:[.,]\d+)?\b/g) ?? []).length
  const specificityScore = round(
    clamp01(
      0.45 * uniqueRatio +
        0.3 * (hasMeasurableResult ? 1 : 0) +
        0.25 * Math.min(1, numericCount / 5),
    ),
    2,
  )

  return {
    star,
    hasMeasurableResult,
    repetitionScore,
    fillerRatio,
    specificityScore,
  }
}
