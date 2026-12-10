# 08 — Engineering Standards

## 1. Git workflow

- **Trunk-based.** `main` is always deployable.
- Branches: `feat/m3-guest-claim`, `fix/eval-empty-strengths`, `chore/bump-prisma`, `docs/api-spec`.
- Commits: Conventional Commits — `feat(api): add retry-evaluation endpoint`.
- PR size target: **< 400 changed lines**. If bigger, split.
- Squash merge. PR title becomes the commit message, so the PR title must be conventional.
- Never commit to `main` directly (branch protection: required review + green CI).
- No `--force` to `main`, ever.
- Rebase your branch on `main` before merging (linear history).

## 2. TypeScript rules

```jsonc
{
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "noImplicitOverride": true,
  "exactOptionalPropertyTypes": true,
  "noFallthroughCasesInSwitch": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true
}
```

- No `any`. `unknown` + a Zod parse at the boundary.
- No non-null assertion (`!`) outside generated code. If you're sure, `assertDefined(x)`.
- Prefer `type` for unions/aliases, `interface` for object contracts that may be extended.
- Discriminated unions for state (`InterviewStatus`, AI result types) — never boolean flags that must be kept in sync.
- Exhaustive switches with a `never` default.

## 3. Lint & format

- ESLint flat config, shared in `packages/config/eslint`.
- Rules that matter beyond defaults: `no-console` (except in `scripts/`), `@typescript-eslint/no-floating-promises`, `import/order`, `no-restricted-imports` (bans `@prisma/client` outside repositories, bans `node:crypto` outside `crypto/`, bans outbound LLM `fetch` outside `ai/protocols`).
- Prettier: 100 cols, single quotes, no semicolons? **No** — pick semicolons, keep it boring.
- Pre-commit: `lint-staged` → eslint --fix + prettier on staged files. Pre-push: typecheck.
- CI re-runs everything anyway; hooks are for speed, not authority.

## 4. Testing matrix

| Layer | Tool | What it must cover | Target |
|---|---|---|---|
| Unit (api) | Vitest | rubric post-processing, state machine, token helpers, weakness normalisation, zod schemas | 90% on `services/` and `ai/` pure code |
| Integration (api) | Vitest + Supertest + test DB | every endpoint happy path + auth/ownership/validation failures | every route has ≥1 success + ≥2 failure tests |
| Contract (ai) | Vitest + fixtures | provider output parses against schemas; repair path works | all 4 AI tasks |
| Component (web) | Vitest + Testing Library | AnswerEditor autosave, CriteriaBars, wizard validation, error states | critical components |
| Integration (web) | Vitest + MSW | full interview flow, AI-failure flow | 2 flows |
| E2E | Playwright | guest interview → report; register+claim; login → dashboard; CV upload | 4 specs |
| Eval | custom script | prompt quality (M7) | manual gate |

Rules:
- Tests use `AI_PROVIDER=fake` by default; no network in CI.
- Each test creates its own data (factories) and cleans up; no shared mutable fixtures.
- Integration tests run against a real Postgres (docker) with migrations applied — not SQLite, not mocks, because we depend on arrays/JSONB.
- Flaky test = broken test. Quarantine + fix within the sprint, or delete it.
- No snapshot tests for UI markup (they rot). Snapshot only for prompt-building output if needed.

## 5. CI pipeline (GitHub Actions)

```yaml
jobs:
  quality:   # ~3 min
    - pnpm install --frozen-lockfile
    - pnpm typecheck
    - pnpm lint
    - pnpm test --coverage
  build:     # ~4 min
    - pnpm build (api + web)
    - bundle size check (fail if initial JS > 250 kB gzip)
  e2e:       # ~6 min, on PR to main
    - docker compose up postgres
    - migrate + seed
    - playwright test
  preview:   # optional, on PR
    - deploy web preview
```

Fail CI on: type errors, lint errors, coverage drop below thresholds, bundle regression, failing E2E.

## 6. Definition of Done (per PR)

- [ ] `pnpm verify` green (typecheck + lint + test + build)
- [ ] Code compiles with strict TS, no `any`, no unused
- [ ] Lint clean
- [ ] Tests written for new logic and passing
- [ ] Zod contract updated in `packages/shared` if the API changed
- [ ] Migration added if the schema changed, and it's named by intent
- [ ] No secret, no PII, no `console.log`
- [ ] Error path handled (what happens when it fails?) and tested
- [ ] Accessible: keyboard reachable, labelled inputs, no focus traps
- [ ] Responsive at 375 px and 1440 px
- [ ] Env vars documented in `.env.example` + schema
- [ ] Docs touched: `04-api-spec.md` / `03-data-model.md` / this plan if behaviour or scope changed
- [ ] PR description says what/why/how-to-test, with a screenshot for UI changes

## 7. Naming conventions

| Thing | Convention | Example |
|---|---|---|
| DB tables | PascalCase singular | `Interview`, `RefreshToken` |
| DB columns | camelCase | `overallScore` |
| API paths | kebab-case, plural nouns | `/interviews/:id/answers` |
| TS files | kebab-case + role suffix | `interview.service.ts`, `evaluation.repo.ts` |
| React components | PascalCase file = component | `ScoreRing.tsx` |
| Hooks | `useX` | `useSubmitAnswer` |
| Zod schemas | camelCase + `Schema` | `createInterviewSchema` |
| Env vars | SCREAMING_SNAKE | `AI_MAX_RETRIES` |
| Prompt versions | `task@n` | `evaluate@2` |

## 8. Error handling rules

- Throw typed `AppError`; never `throw new Error("...")` in service code.
- Never swallow: `catch {}` is a lint error. Either handle, log + rethrow, or convert.
- Every `catch` around AI/provider code logs `{ requestId, task, model, attempt }` with **no user content**.
- Client: every mutation has an `onError` that surfaces an actionable toast; no silent failures.

## 9. Logging rules

- Structured only: `logger.info({ interviewId, userId }, 'interview created')`.
- Levels: `error` (needs a human), `warn` (degraded but handled), `info` (business events), `debug` (dev only).
- **Never log:** passwords, tokens, cookies, CV text, full answers, full AI prompts (log `promptVersion` + token counts instead).
- `requestId` on every line via pino child logger.

## 10. Environment & secrets

- `.env` is gitignored; `.env.example` is committed and complete.
- CI secrets via GitHub Actions secrets; production via host env.
- A rotation runbook lives in `docs/runbooks/secrets.md` (M10).
- If a secret is ever committed: rotate first, rewrite history second, tell the team.

## 11. Dependency policy

- Add a dependency only if it removes >100 lines or solves a genuinely hard problem.
- Pin major versions; use `pnpm` lockfile; no `^` on 0.x packages.
- Review `pnpm audit` weekly; no high/critical at release.
- Prefer well-maintained (last release < 12 months, >1k stars, typed).

## 12. Review checklist (reviewer's job)

1. Does it match the milestone scope? Anything extra → backlog, not this PR.
2. Is the state machine still coherent (interview/answer/evaluation transitions)?
3. Ownership checks on every new endpoint?
4. What happens on AI failure? On concurrent double-submit? On refresh?
5. Is the Zod contract shared, not duplicated?
6. Are scores explainable and consistent?
7. Does the UI handle loading/empty/error?
8. Is anything user-visible slightly wrong in copy?
