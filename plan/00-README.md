# Interview Trainer — Engineering Plan

**Status:** Draft v1 — awaiting chief sign-off
**Owner:** Senior Engineer
**Co-owner:** Chief (product)

`README.md` describes *what* the product is. This folder describes *how we ship it*: architecture, data model, contracts, milestones, standards, security, and every decision that deviates from the README.

> Rule of the house: **nothing changes silently.** If a milestone, an API contract, or a schema changes, it gets an entry in `10-decisions-and-risks.md` with an ID (`D-01`, `D-02`, …) and your sign-off.

---

## Document map

| # | File | Covers | Read when |
|---|------|--------|-----------|
| 00 | `00-README.md` | Index, status, conventions | always |
| 01 | `01-product-vision.md` | Users, journeys, success metrics, v1.0 scope & non-goals | start of a milestone |
| 02 | `02-architecture.md` | Repo layout, stack, runtime topology, layering, deploy | onboarding, infra work |
| 03 | `03-data-model.md` | Prisma schema draft, enums, indexes, migration policy | any DB work |
| 04 | `04-api-spec.md` | Endpoints, payloads, errors, pagination, streaming | any API/frontend integration |
| 05 | `05-ai-service.md` | Provider abstraction, prompts, structured output, cost, evals | any AI work |
| 06 | `06-frontend.md` | Routes, screens, state strategy, components, UX rules | any UI work |
| **07** | **`07-milestones.md`** | **M0→M10: goal, scope, tasks, acceptance criteria, demo** | **planning & review** |
| 08 | `08-engineering-standards.md` | Git, lint, testing matrix, CI, Definition of Done | every PR |
| 09 | `09-security.md` | Threat model, auth, uploads, prompt injection, secrets | auth/CV/anything user-facing |
| 10 | `10-decisions-and-risks.md` | **Deviation log (needs your sign-off)** + risk register + open questions | every milestone boundary |
| 11 | `11-backlog.md` | Post-v1.0 parking lot | when scope creeps |
| 12 | `12-execution-playbook.md` | **Agent work packets, PR loop, guardrails, kickoff prompt** | before handing work to a coding agent |

---

## Reading order for a new contributor

1. `01-product-vision.md` — why the product exists.
2. `02-architecture.md` — how the code is laid out.
3. `07-milestones.md` — what we build next.
4. `08-engineering-standards.md` — how we build it.
5. `12-execution-playbook.md` — how the agent builds a packet.
6. Everything else as needed.

---

## Conventions

- **Milestones:** `M0` … `M10`. `Mn` maps to README version `V0.n`, except `M0` (new foundation) and `M10` (release).
- **Status markers:** ⬜ not started · 🚧 in progress · ✅ done · ⏸ blocked
- **Effort:** given in *focused weeks* for one senior dev. Part-time, multiply by your availability factor.
- **IDs:** decisions `D-nn`, risks `R-nn`, open questions `Q-nn`.
- **Code scope:** package scope `@itrainer/*`. Product name: **Interview Trainer**.

---

## Current status board

| Milestone | Status | Notes |
|-----------|--------|-------|
| M0 — Foundation & Scaffold | ✅ complete | All code written, typecheck/lint/test/build green. D-12 rename blocked (session inside folder). |
| M1 — V0.1 Basic Interview Chat | ✅ | guest sessions, create/answer flow, wizard + room UI |
| M2 — V0.2 Answer Evaluation | ✅ | evaluation post-processor, complete/retry, report page |
| M3 — V0.3 Accounts & Persistence | ✅ | auth, BYOK providers & demo gate (D-13/D-14), history/settings |
| M4 — V0.4 Types & Difficulty | ✅ | enum exists from M1; M4 = full catalog + calibration (D-03) |
| M5 — V0.5 Progress Dashboard | ✅ | computed stats, no `Progress` table (D-05) |
| M6 – V0.6 CV-Based Interviews | ✅ | PDF upload/profile/delete, CV-grounded questions & evaluation, CV page + wizard selector (E-19..E-21) |
| M7 — V0.7 Advanced Evaluation | ✅ | quality track (D-08): `evaluate@3` rubric, golden-set `pnpm eval`, stability/injection harness, weakness clustering, "Why this score?", streaming (E-24..E-28) |
| M8 — V0.8 Voice Interviews | ⬜ | provider decision pending (Q-03) |
| M9 — V0.9 Personalized Training | ⬜ | |
| M10 — V1.0 Hardening & Release | ⬜ | |

---

## Deviation summary — 17 items, **all approved 2026-12-10**

Full reasoning in `10-decisions-and-risks.md`. Short version:

| ID | Change vs README | Why it matters |
|----|------------------|----------------|
| D-01 | Add **M0 Foundation** milestone | Without CI/lint/env-validation/monorepo we pay for it in every later milestone |
| D-02 | Postgres + Prisma from **V0.1**, anonymous guest sessions | "No persistence" would force a full rewrite at V0.3 |
| D-03 | Interview `type` + `difficulty` **enums exist in M1**; V0.4 becomes "full catalog + calibration" | Schema + prompts are touched in M1 anyway; retrofitting means a migration and prompt rewrite |
| D-04 | Answer submission **returns the evaluation + next question** in one call; drop `POST /next-question` as primary | One round trip, atomic, no half-finished interviews |
| D-05 | **No `Progress` table** — stats are computed | Denormalized progress drifts and needs backfills; aggregates are cheap at our scale |
| D-06 | `feedback` blob → explicit arrays (`strengths[]`, `weaknesses[]`, `suggestions[]`) + per-criterion scores | README schema is missing `suggestions` and 2 of the 6 criteria |
| D-07 | **Monorepo** (`apps/api`, `apps/web`, `packages/shared`) with shared Zod contracts | Frontend/backend can't drift; validation written once |
| D-08 | V0.7 reframed as a **quality track** (prompt versions, golden set, regression evals) rather than a feature drop | "Advanced evaluation" is not a feature, it's a measurable quality bar |
| D-09 | Progress endpoint is `GET /api/v1/stats` | `progress` implies the dropped table; `stats` says what it returns |
| D-10 | Add **deployment + observability** to M10 (README has no deploy story at all) | A project you can't demo publicly is a folder, not a product |
| D-11 | `/api/v1` prefix from day 1 | Free forward compatibility for a client you can't update (mobile, third parties) |
| D-12 | Repo folder is spelled `Intreview trainer` | Cosmetic; rename before first commit or live with it — your call |
| D-13 | **BYOK multi-provider AI** (OpenRouter/OpenAI/Anthropic/Groq/Gemini/Ollama/custom), shipped in **M3**, not M1 | A per-user secret needs an owner; M1–M2 use one server key. This is your Q-05 answer |
| D-14 | Capped **free demo mode** (3 questions, server key) + "connect your provider" gate | Asking a stranger for an API key before showing value kills activation |
| D-15 | Provider keys encrypted with AES-256-GCM + SSRF guard on custom base URLs | We now store secrets on behalf of users; this is not optional |
| D-16 | **Agent execution playbook** (work packets, `pnpm verify`, PR loop) | Your Q-06 answer: the agent writes, you decide, I review |
| D-17 | **Model freedom**: any model + "recommended" badge and a warning for tiny models | A 3B local model produces nonsense scores, and users blame the product, not the model |

---

## How to use this plan day to day

- Start each milestone by re-reading its section in `07-milestones.md` and its acceptance criteria.
- Do not start a milestone before the previous one's acceptance criteria are met (except M0 → M1 overlap on UI shell).
- If a task doesn't fit any milestone, it goes to `11-backlog.md`. It does not get "just done".
- At the end of a milestone: update the status board above, append a line to the decision log, demo against the script in `07`.
