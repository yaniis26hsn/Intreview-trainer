/**
 * Prints the M4 type-calibration sample table (3 questions for every
 * type × difficulty) using the deterministic fake provider.
 *
 * Run: pnpm --filter api exec tsx evals/generate-calibration.ts
 */
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { categoriesFor } from "../../../packages/shared/src/categories.ts"
import type {
  DifficultyValue,
  InterviewTypeValue,
} from "../../../packages/shared/src/categories.ts"

const TYPES: InterviewTypeValue[] = [
  "HR",
  "BEHAVIORAL",
  "TECHNICAL",
  "SITUATIONAL",
  "GENERAL",
]
const DIFFICULTIES: DifficultyValue[] = ["EASY", "MEDIUM", "HARD"]

async function main() {
  const provider = new FakeProvider()
  const rows: string[] = [
    "| Type | Difficulty | # | Category | Question | On-type | On-level |",
    "|---|---|---|---|---|---|---|",
  ]

  for (const interviewType of TYPES) {
    for (const difficulty of DIFFICULTIES) {
      for (const order of [1, 2, 3]) {
        const q = await provider.generateQuestion({
          jobTitle: "Software Engineer",
          experienceLevel: "MID",
          interviewType,
          difficulty,
          order,
          total: 3,
          askedCategories: [],
          previousQuestions: [],
        })
        const inVocab = categoriesFor(interviewType).includes(q.category)
        const content = q.content.replace(/\|/g, "\\|")
        rows.push(
          `| ${interviewType} | ${difficulty} | ${order} | ${q.category} | ${content} | ${inVocab ? "PASS" : "FAIL"} | PENDING |`,
        )
      }
    }
  }

  process.stdout.write(rows.join("\n") + "\n")
}

main().catch((error: unknown) => {
  process.stderr.write(String(error) + "\n")
  process.exitCode = 1
})
