import { CV_FIXTURE_TEXTS, buildFixturePdf } from "../tests/helpers/cv-fixtures.ts"
import { extractPdfText } from "../src/services/pdf.service.ts"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import type { CvProfile } from "../src/ai/provider.ts"

/**
 * Prints 10 CV-grounded questions (3 fixtures) for the manual grounding review
 * recorded in evals/cv-grounding.md. Uses the deterministic fake provider so the
 * output is reproducible without any API key.
 */
async function main() {
  const provider = new FakeProvider()
  const plan: Array<{ fixture: keyof typeof CV_FIXTURE_TEXTS; orders: number[] }> = [
    { fixture: "alex", orders: [1, 2, 3, 4] },
    { fixture: "priya", orders: [1, 2, 3] },
    { fixture: "tom", orders: [1, 2, 3] },
  ]

  const results: Array<Record<string, unknown>> = []
  for (const { fixture, orders } of plan) {
    const extraction = await extractPdfText(buildFixturePdf([...CV_FIXTURE_TEXTS[fixture]]))
    if (!extraction.ok) {
      throw new Error(`fixture ${fixture} failed extraction`)
    }
    const cvProfile = await provider.analyzeCv({ text: extraction.text })
    for (const order of orders) {
      const generated = await provider.generateQuestion({
        jobTitle: "Software Engineer",
        experienceLevel: "MID",
        interviewType: "TECHNICAL",
        difficulty: "MEDIUM",
        order,
        total: 5,
        askedCategories: [],
        previousQuestions: [],
        allowFollowUp: false,
        followUpsUsed: 0,
        cvProfile: cvProfile as CvProfile,
      })
      results.push({
        fixture,
        order,
        category: generated.category,
        content: generated.content,
      })
    }
  }

  process.stdout.write(JSON.stringify(results, null, 2) + "\n")
}

void main()
