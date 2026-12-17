# 10 — Decisions, Deviations & Risks

**Status:** ✅ **All decisions approved 2026-12-10** — "go with all recommendations", D-15 explicitly confirmed.
Nothing here is a proposal any more; it is the agreed spec. From this point, any change needs a **new** `D-nn` entry and sign-off — existing decisions are not edited in place.

**How to change something later:** open a new `D-nn` with what/why/cost, get sign-off, then implement. The history of *why* matters as much as the decision.

---

## A. Deviation log

### D-01 — Add a foundation milestone (M0)
**Status:** ✅ approved 2026-12-10
**Change:** Insert `M0 — Foundation & Scaffold` before V0.1.
**Reason:** CI, strict TS, lint, env validation, a monorepo, a DB container, and an error envelope are not features — they are the tax that makes every later milestone cheaper. Without them, M1's code is written twice: once fast, once properly.
**Cost:** 0.5–1 week with no user-visible output.
**If rejected:** we start at M1 and accept that M1's code will be retrofitted in M2–M3.

### D-02 — Postgres + Prisma from V0.1, with anonymous guest sessions
**Status:** ✅ approved 2026-12-10
**Change:** README V0.1 says *"No authentication or persistent history."* Proposal: keep *no authentication* (true to the spirit — zero friction), but persist interviews in Postgres under an anonymous `guestToken` cookie.
**Reason:** an interview is a multi-request flow with AI latency, refreshes, and dropped connections. In-memory state means "refresh = lose your interview", which is a bad first impression and a rewrite at V0.3. Guest rows also give us data to claim at registration — a genuinely good onboarding moment.
**Cost:** ~1 extra day in M1 (schema + cookie + ownership scoping).
**If rejected:** M1 uses in-memory sessions; M3 rewrites the interview flow and throws away anonymous usage data.

### D-03 — Interview type & difficulty exist from M1; V0.4 becomes calibration
**Status:** ✅ approved 2026-12-10
**Change:** README puts interview types and difficulty in V0.4. Proposal: the *fields* and *enums* exist in M1 (they're in the create-interview form and prompt), and V0.4 delivers the full category vocabulary, per-type prompt strategies, per-type rubric weights, and difficulty calibration.
**Reason:** the schema, the create endpoint, the wizard, and the prompt all change together. Adding a column and rewriting four prompts later is strictly more work than doing it now. `questionCount` already implies we design the create payload once.
**Cost:** ~0.5 day extra in M1/M2 (enum plumbing, wizard fields).
**If rejected:** M1 ships a fixed "GENERAL/MEDIUM" interview; M4 re-touches schema, form, prompt, and tests.

### D-04 — Answer submission returns the evaluation and next question
**Status:** ✅ approved 2026-12-10
**Change:** README has `POST /answers`, `POST /next-question`, `GET /evaluations/:answerId` as separate calls. Proposal: `POST /interviews/:id/answers` does all three atomically and returns `{ answer, evaluation, nextQuestion }`. The separate evaluation endpoint survives only as `retry-evaluation`.
**Reason:** three calls means three failure states, a UI that must orchestrate partial success, and a window where an answer exists without an evaluation. One transaction is simpler to build, test, and reason about — and it halves perceived latency.
**Cost:** none; it removes work.
**If rejected:** we build an orchestrator on the client and an explicit "evaluation pending" state machine on the server.

### D-05 — No `Progress` table
**Status:** ✅ approved 2026-12-10
**Change:** README's entity diagram has `User → Progress`. Proposal: delete it; compute stats from interviews.
**Reason:** progress is a derived value. Storing it means every scoring or prompt change requires a backfill, and any bug produces permanently wrong statistics. Aggregating ≤ a few hundred interviews per user is microseconds.
**Cost:** none.
**If rejected:** we add a table, a backfill job, and a consistency test.

### D-06 — Structured evaluation instead of a `feedback` blob
**Status:** ✅ approved 2026-12-10
**Change:** README's `Evaluation` has `score, relevance, clarity, completeness, structure, feedback, strengths, weaknesses, improvedAnswer`. Proposal:
- add `communication` and `technicalAccuracy?` (README's feature list has 6 criteria; the schema only has 4)
- add `suggestions String[]` (the feature list and every example show suggestions)
- drop the prose `feedback` in favour of the arrays + per-criterion scores
- store `promptVersion`, `model`, token counts, latency

**Reason:** the README contradicts itself — features require six criteria and suggestions, the schema defines four and none. The schema must match the feature list. Provenance fields let us explain score changes.
**Cost:** none.
**If rejected:** we build UI for criteria the DB can't store.

### D-07 — Monorepo with a shared contracts package
**Status:** ✅ approved 2026-12-10
**Change:** one repo, `apps/api` + `apps/web` + `packages/shared` (Zod schemas, enums, types).
**Reason:** contract drift is the #1 bug class in split repos, and we're a two-person team writing both sides — duplication is pure cost.
**Cost:** slightly more CI setup (handled in M0).
**If rejected:** two repos, duplicated validation, and an inevitably stale API client.

### D-08 — V0.7 reframed as a quality track
**Status:** ✅ approved 2026-12-10
**Change:** README V0.7 = "Advanced AI Evaluation" as a list of things the AI evaluates. Proposal: M7 delivers the deeper rubric **and** the measurement harness (golden set, MAE, stability, injection tests).
**Reason:** "evaluates STAR structure" is a sentence in a prompt. What makes it real is knowing whether the new prompt is better than the old one. Without measurement, every prompt change is a coin flip on the core value of the product.
**Cost:** ~2 extra days for the golden set and runner.
**If rejected:** we ship new criteria with no way to detect regressions.

### D-09 — `GET /api/v1/stats` instead of `/progress`
**Status:** ✅ approved 2026-12-10
**Change:** rename the endpoint.
**Reason:** `/progress` implies the dropped table and suggests a time-series; the endpoint returns aggregates. Naming should describe the resource.
**Cost:** none.

### D-10 — Add deployment, observability, and release to the plan
**Status:** ✅ approved 2026-12-10
**Change:** M10 exists; the README has no deployment story.
**Reason:** a product you can't show publicly isn't a product, and hosting usually surfaces 10 bugs that local dev hides (cookies across domains, connection pooling, migrations on release).
**Cost:** ~1–1.5 weeks.
**If rejected:** the app stays local; the v1.0 milestone is "code complete, not deployed".

### D-11 — `/api/v1` prefix from day one
**Status:** ✅ approved 2026-12-10
**Change:** README uses `/api/...`.
**Reason:** free forward compatibility. Costs one string.
**Cost:** none.

### D-12 — Repo folder name typo
**Status:** ✅ approved 2026-12-10 — rename during M0
**Change:** the folder is `Intreview trainer`; the product is "Interview Trainer".
**Reason:** renaming after commits/links exist is annoying; renaming before is free.
**Cost:** none now, more later.
**Ask:** rename now or keep? (Cosmetic — no impact on the plan.)

### D-13 — BYOK multi-provider AI, delivered in M3
**Status:** ✅ approved 2026-12-10 — phasing confirmed: BYOK in **M3**, M1–M2 on the server key
**Change:** users connect their own AI provider and key. Supported via two protocols (`OPENAI_COMPATIBLE`, `ANTHROPIC`) and seven presets (OpenRouter, OpenAI, Anthropic, Groq, Gemini, Ollama/local, custom URL). Multiple configs per user, one default, connection test, model picker.
**Reason:** it's the stated product requirement, and it removes our only real operating cost. It also unlocks the local-model persona (free, private, offline).
**The constraint you need to know:** a stored secret needs an owner. We cannot hold a per-user key before accounts exist. So:
- **M1–M2:** one server key from env (`FALLBACK_AI_*`). No user keys, no BYOK UI.
- **M3:** the vault, the UI, the resolution ladder, the demo gate.
**Cost:** ~2–3 extra days in M3 (schema, crypto, CRUD, UI, test endpoint, SSRF guard).
**If you want BYOK earlier:** we'd have to move accounts to M2 and shift everything after it — possible, but it buys nothing since M1–M2 aren't public yet.

### D-14 — Capped free demo mode
**Status:** ✅ approved 2026-12-10
**Change:** guests get 3 questions on our key, with full evaluation (the hook), then a hard gate to connect a provider.
**Reason:** "bring your own key" is a real friction step. A stranger will not paste an API key before seeing whether the feedback is any good. Without demo mode, activation collapses.
**Cost:** ~1 day in M3 (caps, budget, gate UI) + a small ongoing spend (~$0.01/user).
**If rejected:** every visitor must sign up *and* obtain a key before seeing any value. That will show up as a ~90% drop-off.

### D-15 — Provider key security (encryption + SSRF)
**Status:** ✅ approved 2026-12-10
**Change:** AES-256-GCM at rest with an env master key, `keyLast4` in the UI only, plus an SSRF allowlist policy for custom base URLs.
**Reason:** we now hold users' credentials. A plaintext column or a log line is a credential leak; an unguarded `baseUrl` lets a user make our server read cloud metadata (a classic SSRF privilege escalation).
**Cost:** ~0.5 day (crypto helper already in M0, SSRF checks, tests).
**If rejected:** do not ship BYOK.

### D-16 — Agent execution playbook
**Status:** ✅ approved 2026-12-10 (Q-06)
**Change:** every milestone is decomposed into self-contained work packets (`12-execution-playbook.md`): exact files, inline contract, `Verify` commands, out-of-scope list. Agent implements → `pnpm verify` → PR → senior review → chief merges.
**Reason:** the chief is the decision-maker, not the typist; an agent without a packet invents its own architecture.
**Cost:** ~1 hour per milestone to author packets; saves days of rework.

### D-17 — Model freedom vs quality floor
**Status:** ✅ approved 2026-12-10 *(new — surfaced while explaining the decisions)* — **option A**: any model, recommended badge, warning for small models
**Change:** users may type **any** model id. The UI badges a "recommended" set and shows a one-line warning when a small model is chosen ("models under ~7B give noisy scores").
**Options:**
- (A) Free choice + warning — maximum flexibility, occasional bad scores from bad models
- (B) Curated allowlist — consistent quality, but "any provider" becomes a lie and new models are unavailable
- (C) Minimum-parameter gate — blocks tiny models automatically, but parameters aren't comparable across vendors and it blocks good small models
**Reason:** the score is our brand. A user who runs a 3B local model and gets nonsense will blame the product, not the model.
**Cost:** ~2 h (badge list + warning copy). M3.
**If rejected:** pick B, and accept that the board's "any provider" promise narrows.

---

## B. Sign-off summary — complete ✅

| ID | Decision | Your call | Date |
|----|----------|-----------|------|
| D-01 | Add M0 Foundation | ✅ approved | 2026-12-10 |
| D-02 | DB + guest sessions in V0.1 | ✅ approved | 2026-12-10 |
| D-03 | Types/difficulty enums in M1 | ✅ approved | 2026-12-10 |
| D-04 | Answer endpoint returns eval + next Q | ✅ approved | 2026-12-10 |
| D-05 | No Progress table | ✅ approved | 2026-12-10 |
| D-06 | Structured evaluation fields | ✅ approved | 2026-12-10 |
| D-07 | Monorepo + shared contracts | ✅ approved | 2026-12-10 |
| D-08 | V0.7 = quality track | ✅ approved | 2026-12-10 |
| D-09 | `/stats` rename | ✅ approved | 2026-12-10 |
| D-10 | Add M10 deploy/release | ✅ approved | 2026-12-10 |
| D-11 | `/api/v1` prefix | ✅ approved | 2026-12-10 |
| D-12 | Rename repo folder | ✅ approved — do it in M0 | 2026-12-10 |
| D-13 | BYOK providers, shipped in M3 | ✅ approved (phasing: M3) | 2026-12-10 |
| D-14 | Capped free demo mode | ✅ approved | 2026-12-10 |
| D-15 | Key encryption + SSRF guard | ✅ approved — explicitly confirmed | 2026-12-10 |
| D-16 | Agent execution playbook | ✅ approved | 2026-12-10 |
| D-17 | Model freedom vs quality floor | ✅ approved (option A) | 2026-12-10 |

---

## C. Risk register

| ID | Risk | L | I | Mitigation | Trigger to act |
|----|------|---|---|---|---|
| R-01 | **Evaluation quality is mediocre** → the core value fails | M | H | Golden set from M2, formalised in M7; prompt iteration budgeted; manual spot-checks each milestone | MAE > 1.0 or a strong answer scoring < 6 |
| R-02 | **AI cost exceeds budget** | M | M | Per-user caps, length caps, circuit breaker, cost dashboard, small models by default | > $50/mo or > $0.15/interview |
| R-03 | **AI latency ruins the interview** (30 s waits) | H | M | Streaming (M7), skeletons, "skip evaluation", timeouts, retry | p95 eval > 12 s |
| R-04 | **Provider outage / rate limit** | M | M | `fake` provider for dev, fallback model, retry + circuit breaker, clear error copy | 2 outages in a month |
| R-05 | **Scope creep** (CV + voice + training in one sprint) | H | H | This plan; anything extra → `11-backlog.md`; milestone gates | A PR touching two milestones |
| R-06 | **Voice STT quality is too poor to be useful** | H | M | Provider decision at M8 start; text always available; voice is a flag, not a gate | > 20% transcript edit rate |
| R-07 | **CV parsing fails on real CVs** (tables, columns, images) | H | M | 3 fixture CVs + 5 real anonymised ones; clear failure state; DOCX in backlog | > 20% parse failures |
| R-08 | **Prompt injection manipulates scores** | M | H | Schema validation, server-side arithmetic, golden injection cases | Any golden-case failure at M7 |
| R-09 | **Security incident** (IDOR, token theft) | L | H | Ownership in repositories, httpOnly cookies, tests per endpoint, pre-release checklist | Any `security.*` log spike |
| R-10 | **Dashboard is wrong** (bad aggregates) | M | M | Hand-computed expectations in tests; seeded dataset; range consistency | A user disputes a number |
| R-11 | **Solo-dev bus factor / plan rots** | M | M | This plan; decision log; DoD includes doc updates | Docs older than 2 milestones |
| R-12 | **Browser STT changes/deprecates** (Chrome-only features) | M | L | Abstracted `SttProvider`, server fallback | Feature detection fails on a major browser |
| R-13 | **Time overrun** | H | M | Cut list at the bottom of `07-milestones.md`; demoable product at M2 | 2 milestones slip > 50% |
| R-14 | **BYOK onboarding friction kills activation** | H | H | Demo mode (`D-14`), 7 presets, "Test" button, deep links to key pages, Ollama as the free option | Demo→configured < 15% |
| R-15 | **Provider key leak or SSRF** | M | H | AES-256-GCM, no plaintext caching, redaction, SSRF allowlist, release checklist item | Any key string in a response/log |
| R-16 | **Agent drift** (agent invents architecture or over-scopes) | H | M | Packets with exact files + contracts + out-of-scope, `pnpm verify`, senior review gate | PR touching >1 milestone or an unapproved contract change |
| R-17 | **Weak user model gives bad scores** (7B local) | H | M | Post-processor tolerance, golden set run on the weakest supported model, honest "we recommend >7B" note | Golden MAE > 1.5 on a supported preset |
| R-18 | **Provider API drift** (a vendor changes its payload) | M | M | Two protocols only, contract fixtures from 3 real providers, `PROVIDER_UNREACHABLE`/`KEY_INVALID` mapping | A preset stops working |

L/I = likelihood / impact.

---

## D. Open questions (need your answer to unblock)

### Answered

| ID | Question | Answer | Consequence |
|----|----------|--------|-------------|
| Q-05 | Which AI provider/key do you have? | **The user supplies any provider** (e.g. an OpenRouter key) | Full BYOK design (`D-13`); two protocols + 7 presets; shipped in M3; demo mode needed (`D-14`) |
| Q-06 | How many hours per week can *you* commit? | **Not the constraint** — a coding agent does the work; the chief decides and reviews | `12-execution-playbook.md` (`D-16`); estimates stay for sequencing, not for capacity planning |

### Answered by recommendation (2026-12-10)

| ID | Question | Decision | Consequence |
|----|----------|----------|-------------|
| Q-01 | Portfolio, real product, or both? | **C — both** (build like a real product, don't chase users) | Email reset, privacy policy, analytics, support inbox are in scope for M10 |
| Q-02 | Email verification + password reset? | **B — password reset only** (~1 day, free-tier email service); skip verification | No locked-out users; signup stays frictionless |
| Q-03 | Voice provider | **Deferred to M8 start** — browser Web Speech first, provider interface behind it | No cost now; a paid speech service remains an option |
| Q-04 | Deploy topology | **Same domain (reverse proxy)** | Avoids cookie/CORS bugs; decided at M10 |
| Q-07 | Public repo? | **B — public from M2** | Commit history is the portfolio; gitleaks + no secrets in repo |
| Q-08 | Demo budget | **Yes, ~$2/day capped**, kill switch | ~100–130 demo visitors/day max |
| Q-09 | Team/shared keys, paid tier? | **A — no.** Keys are per-user, free forever | Keeps schema and business simple; post-1.0 at the earliest |
| Q-10 | Account-less local (Ollama) mode? | **A — signup required after the demo** | History/progress retained; mitigate privacy concern with delete-everything + no-training promise |
| Q-05 | Which provider do users get? | **Any** — BYOK, 2 protocols, 7 presets (`D-13`) | Demo mode required (`D-14`) |
| Q-06 | Your time commitment? | Not the constraint — an agent does the work (`D-16`) | Estimates are sequencing, not capacity |

**Nothing is open.** Work is unblocked.

---

## E. Decisions already made (no sign-off needed — engineering judgement)

| # | Decision | Why |
|---|---|---|
| E-01 | Express 5, not 4 | Native async error handling; no `express-async-errors` |
| E-02 | TanStack Query, not Redux | Server state is the only complex state |
| E-03 | Vite SPA, not Next.js | No SSR need; less server surface |
| E-04 | Cursor pagination, not offset | Stable under inserts |
| E-05 | Scores as `Float`, displayed rounded | Aggregates stay meaningful |
| E-06 | `technicalAccuracy` nullable | HR answers have no technical dimension |
| E-07 | Zod everywhere, including env and AI output | One validation tool, one error shape |
| E-08 | Test DB is real Postgres | We depend on arrays/JSONB |
| E-09 | pnpm workspaces | Fastest, strictest, workspace-native |
| E-10 | No microservices, no queue in v1 | Two-person team; add when measured |
| E-11 | `promptVersion` stored per evaluation | Explainable score drift |
| E-12 | 404 instead of 403 for non-owners | No existence leak |
| E-13 | `POST /interviews` generates question #1; `GET /interviews/:id` returns top-level `question`/`progress`/`interviewStatus`; answers count all questions | Closes an M1/M2 flow gap that made M4 calibration undemonstrable (in-memory mock tests hid it) |
| E-14 | A HARD TECHNICAL follow-up occupies a normal question slot (order) and counts toward `questionCount`; `FOLLOW_UP_POLICY` controls it | Keeps the `(interviewId, order)` timeline simple without a second counter; no schema change |
| E-15 | Providers are resolved before creating the interview; model-emitted categories are sanitized through `sanitizeCategory` | Avoids orphan interviews on `PROVIDER_REQUIRED`; guarantees the controlled vocabulary even if a model drifts |
| E-16 | Golden calibration review samples **45** questions (5 types × 3 difficulties × 3), not 27; baseline is the deterministic fake provider | 27 is arithmetic from an earlier 3-type catalogue; 45 is a strict superset. Real-provider re-run is blocked until provider adapters exist |
| E-17 | M5 `/stats` is computed on demand from `Interview` + `Evaluation` rows. `byCategory` maps answer criteria: communication→Communication, technicalAccuracy→Technical Knowledge, completeness→Problem Solving, structure→Answer Structure; the response adds `recentInterviews` (newest 5, incl. in-progress) and progression points carry `jobTitle`/`interviewType` so the tooltip can show them; ABANDONED interviews are excluded | No schema change; reuses existing stored evaluations and keeps every dashboard block in one consistent response scoped by userId and range |
| E-18 | Dashboard accessibility (AC7) is verified by documented manual grayscale review (`apps/web/evals/dashboard-accessibility.md`) plus unit tests that every score band carries a text label and symbol; no screenshot-snapshot pipeline exists in the repo | Same verification option the milestone allows; avoids adding a Playwright visual baseline pipeline in M5 scope |
| E-19 | M6 interview CV linkage stores both `Interview.cvFileId` (SetNull on delete) and a `cvProfile` JSON snapshot at creation; questions/evaluation read the snapshot via the shared Zod schema | Keeps CV grounding stable if the CV is edited/deleted mid-interview, avoids extra joins/ownership queries on every answer, and keeps the mock-Prisma test style simple |
| E-20 | PDF parsing uses `pdf-parse` (pdfjs-based) v2 `PDFParse` in-process with a 5 s timeout; page limit 30; `/Encrypt` marker rejected; magic bytes `%PDF-` enforced before storage; encrypted/corrupt/image-only PDFs become `CvStatus.FAILED` rather than HTTP errors | Matches plan/09-security upload controls without native binaries; 5 s timeout guards parser hangs; FAILED keeps the row for the UI error state while never blocking interview creation |
| E-21 | CV storage uses a `StorageDriver` interface with a private local filesystem driver (`.storage`, gitignored, keys `cv/{userId}/{uuid}.pdf`) in dev/tests and a server-side SigV4 S3/R2 driver in prod; no public/presigned GET endpoint is exposed in v1 because the profile is stored on the row and the original PDF is never served to the browser | Objects stay private; only the server reads/deletes them; presigned GET can be added later if download becomes a feature. Storage keys are checked against path traversal and only metadata counts are logged (never CV text/filename) |
| E-22 | Profile editing uses `PATCH /cv/:id` with the same shared `CvProfile` schema and the CV page edits skill/technology chips client-side before saving; CV uploads are rate-limited to 5 per user per day via an in-memory limiter that is reset between tests | Plan M6 allows editable chips; persisting edits keeps the interview snapshot intentional (the user sees what will be used). In-memory limiter matches the existing rate-limit middleware (E-10: no queue/Redis in v1) |
| E-23 | M6 fixture CVs are three deterministic 2-page PDFs generated in-memory by `tests/helpers/cv-fixtures.ts` rather than committed binaries; the 10-question hallucination review is in `apps/api/evals/cv-grounding.md` and reproducible via `evals/cv-grounding.ts` with the fake provider | Keeps the repo free of binary fixtures and makes AC1/AC2/AC3 reproducible offline; real-provider re-review remains blocked until real adapters exist |
| E-24 | M7 evaluation prompt is `evaluate@3` (plan said `evaluate@2`, but M6 already shipped `evaluate@2`): adds explicit STAR, filler ratio, measurable-results, repetition, specificity and prompt-injection rules plus per-criterion `justifications`. Derived signals (`star: {s,t,a,r}`, `hasMeasurableResult`, `repetitionScore`, `fillerRatio`, `specificityScore`) are computed deterministically locally in `src/ai/signals.ts` and stored in new nullable `Evaluation.signals` / `Evaluation.justifications` JSON columns; justifications are returned to the UI, signals stay server-side (not extra bars) | Version bump keeps stored `promptVersion` explainable; local derivation avoids an extra model call and is testable; nullable columns are backward compatible and a Prisma migration/`db push` is still needed when a real Postgres is available (schema generated with `prisma generate`) |
| E-25 | M7 near-duplicate weakness clustering is a deterministic local algorithm in `stats.service.ts` (normalised tokens + stopword removal/light stemming/aliases, similarity = max(token overlap, compact Levenshtein ratio), greedy threshold 0.6, first-seen representative, in-memory cache bounded to 100 entries) instead of an embedding pass | New modules may not be installed; local clustering is reproducible offline, cached, and preserves M5's exact-match behaviour and top-5 ordering. Documented output: `evals/weakness-clustering.md` |
| E-26 | M7 golden set is 40 human-reference cases (10 per band) in `apps/api/evals/golden/cases.json` with 3 embedded prompt-injection cases; `pnpm eval` runs the deterministic FakeProvider heuristic, prints per-criterion/overall MAE, band summary/confusion, injection results and diff vs the committed reconstructed `evaluate@2` baseline (`golden/baseline.evaluate@2.json`) and exits non-zero on AC failure. Tests guard shape and thresholds | Only the offline fake provider exists so a real-provider baseline cannot be generated yet; the reconstructed baseline documents the legacy lenient behaviour and the golden set is provider-agnostic for a later real run |
| E-27 | M7 stability (10 answers × 3 runs) and injection checks are a script + library (`evals/stability.ts`, `stability-lib.ts`) asserted by tests; the prompt-change eval rule is review-gated in `evals/m7-quality-review.md`, not CI. Fake provider determinism makes observed spread 0.00; real-provider noise re-runs remain blocked | Matches AC3/AC4/AC7 while being honest that offline measurements come from the deterministic provider; CI guards the harness and thresholds but a human reviewer enforces attached eval runs for prompt-only PRs |
| E-28 | M7 streaming (`POST /interviews/:id/answers?stream=1`) is SSE with events `ack` → `evaluation` → `next` → `done`, or `error` with `answerId`/`retryable`. The answer row is persisted and `ack` flushed before the provider call; the evaluation row is persisted before the `evaluation` event. No `token` events because the provider interface returns the full evaluation object. The web client parses SSE incrementally, accepts plain JSON as fallback, retries non-streaming if the stream request fails, and on a dropped stream shows "Retry evaluation" using the saved `ack.answer.id` | Satisfies AC5 with the existing provider abstraction (no new provider token API in scope) and fixes the earlier retry URL that used the question id instead of the answer id; API spec updated to the actual event contract |
