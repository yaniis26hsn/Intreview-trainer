export const SEEDED_WEAKNESS_EVALUATIONS: Array<{ weaknesses: string[] }> = [
  { weaknesses: ["No measurable results", "Vague answer"] },
  { weaknesses: ["Lacks measurable result", "Too much filler"] },
  { weaknesses: ["Missing concrete examples", "Vague"] },
  { weaknesses: ["No concrete example", "No measurable result"] },
  { weaknesses: ["Excessive filler language", "No trade-offs"] },
  { weaknesses: ["Vague answer", "No tradeoffs"] },
  { weaknesses: ["No trade-offs discussed", "Missing concrete example"] },
  { weaknesses: ["Lacks measurable outcome", "Too vague"] },
  { weaknesses: ["No measurable results", "Excessive filler"] },
]

export const EXPECTED_CLUSTERS = [
  { label: "No measurable results", count: 5 },
  { label: "Vague answer", count: 4 },
  { label: "Missing concrete examples", count: 3 },
  { label: "No trade-offs", count: 3 },
  { label: "Too much filler", count: 3 },
]
