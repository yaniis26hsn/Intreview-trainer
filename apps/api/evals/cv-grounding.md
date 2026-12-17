# M6 CV Grounding Review

**Prompt versions:** `cv@1`, `question@3`, `evaluate@2` (now `evaluate@3` since M7 — `E-24`)
**Provider:** deterministic fake provider (offline, reproducible)
**Fixtures:** `tests/helpers/cv-fixtures.ts` — three 2-page text PDFs generated in-memory (`alex`, `priya`, `tom`) and extracted through the real `pdf.service` (`pdf-parse`).
**Reproduce:** `pnpm --filter api exec tsx evals/cv-grounding.ts`

## Fixture profiles (AC1)

| Fixture | Pages | Education | Experience / Projects | Skills | Result |
|---|---|---|---|---|---|
| `alex` (backend) | 2 | University of Manchester, BSc Computer Science | Acme Fintech (Backend Engineer) + RateGuard project | >= 7 | PASS |
| `priya` (data) | 2 | Delft University of Technology, MSc Data Science | Northwind Retail (Data Analyst) + Churn Predictor project | >= 7 | PASS |
| `tom` (frontend) | 2 | University of Applied Sciences Berlin, BA Interaction Design | BrightLabs (Junior Frontend Developer) + Design System project | >= 8 | PASS |

Each fixture yields at least 1 education entry, at least 1 experience or project, and at least 5 skills (asserted in `tests/m6-p1.test.ts`).

## 10-question grounding review (AC2, AC3)

Generated with the fake provider for `TECHNICAL / MEDIUM`, orders 1–4 for `alex`, orders 1–3 for `priya` and `tom` (orders 1, 4, ... are the mandatory CV-reference slots).

| # | Fixture | Order | Generated question | CV facts referenced | Any fact NOT in CV? |
|---|---|---|---|---|---|
| 1 | alex | 1 | Your CV lists the project "RateGuard" using Redis and Node.js. Walk me through the hardest technical trade-off you made on it and the measurable result. | RateGuard, Redis, Node.js | No |
| 2 | alex | 2 | A production endpoint is slow. How do you find the cause? | none (general slot) | No |
| 3 | alex | 3 | How would you model users and orders, and which indexes would you add? | none (general slot) | No |
| 4 | alex | 4 | At Acme Fintech you worked as Backend Engineer (2021 - 2024). Describe the most difficult problem you owned there and how you measured success. | Acme Fintech, Backend Engineer, 2021 - 2024 | No |
| 5 | priya | 1 | Your CV lists the project "Churn Predictor" using Machine Learning and Python. Walk me through the hardest technical trade-off you made on it and the measurable result. | Churn Predictor, Machine Learning, Python | No |
| 6 | priya | 2 | A production endpoint is slow. How do you find the cause? | none (general slot) | No |
| 7 | priya | 3 | How would you model users and orders, and which indexes would you add? | none (general slot) | No |
| 8 | tom | 1 | Your CV lists the project "Design System" using React and TypeScript. Walk me through the hardest technical trade-off you made on it and the measurable result. | Design System, React, TypeScript | No |
| 9 | tom | 2 | A production endpoint is slow. How do you find the cause? | none (general slot) | No |
| 10 | tom | 3 | How would you model users and orders, and which indexes would you add? | none (general slot) | No |

**Review verdict:** 0 hallucinated companies, schools, projects, dates, or skills across all 10 questions. At least one question in the first 3 references a named CV project/technology for every fixture (orders 1). Mandatory slots are deterministic (`(order - 1) % 3 === 0`) and the prompt explicitly forbids inventing CV facts while wrapping the profile in `<cv>` data delimiters.

## Evaluation grounding check

For the same CV profile the fake evaluator adds `"Uses a concrete example from your CV"` when the answer mentions a CV term (project, employer, role, skill or technology) and flags `"No concrete example from your CV"` when the answer stays generic; asserted in `tests/m6-p2.test.ts`.

## Notes / limits

- This review uses the deterministic fake provider. Real-provider re-review of these 10 questions is still pending until real provider adapters are wired; prompt delimiters and rules are in `apps/api/src/ai/prompts/{cv,question,evaluate}.ts` and checked by prompt-builder tests.
- JSON fixtures are generated in memory by `tests/helpers/cv-fixtures.ts` (no binary PDFs committed); the same PDF bytes are used for extraction, profile and API tests.
- Image-only PDFs are marked `CvStatus.FAILED` with "We couldn't read this PDF..." and never crash or block interview creation.
