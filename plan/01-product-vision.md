# 01 — Product Vision & Scope

## 1. The problem

Candidates get almost no interview reps before the real thing:

- Real interviews are high-stakes, low-frequency, and you only learn *after* failing.
- Human mock interviews cost money, need scheduling, and are biased by one person's style.
- Generic question lists give you *what* to answer, never *how well* you answered.
- People know they "need to improve" but not **which** dimension is weak (structure? specifics? clarity?).

**Interview Trainer** closes the feedback loop: simulate → answer → get scored, diagnosed, and rewritten → track the trend → practise what's weak.

## 2. Target users

| Persona | Situation | Primary need | Features they'll live in |
|---------|-----------|--------------|--------------------------|
| **P1 — The student / new grad** | First job hunt, no interview experience | Learn the shape of a good answer, low pressure | M1–M2, STAR guidance, improved answers |
| **P2 — The working dev (2–6 yrs)** | Interviewing for the next level, out of practice | Sharp, technical, realistic drills with hard feedback | M2, M4 (technical/hard), M7 (technical accuracy) |
| **P3 — The career switcher** | Non-traditional background, weak on behavioural framing | Turn experience into structured stories | M2, M6 (CV), M9 (training plan) |
| **P4 — The "repeat offender"** | Failed 3+ loops, doesn't know why | Objective diagnosis over time | M5 dashboard, M9 plan, weakness tracking |

**Not our user (yet):** recruiters, bootcamps buying seats, people wanting live human coaching.

## 3. Value proposition

> *"Practise a real interview in 10 minutes, get a score and a rewritten answer for every question, and watch the score climb."*

Three things must be true for the product to be worth using:

1. **The questions feel real.** Role-aware, level-aware, not generic listicles.
2. **The feedback is specific.** Not "good answer"; it must name the missing measurable result.
3. **Progress is visible.** A number that moves is the retention loop.

If we ship ten features and miss these three, we've failed.

## 4. Core user journeys

### J1 — First contact, zero friction (M1–M2)
Landing page → "Try 3 questions free" → pick role + type → **no account, no key** → answer 3 questions → see real per-answer feedback → hit the gate.

Then one honest gate:

> "That's the demo. Connect your AI provider to run full interviews — your key, your budget, no markup."

→ 4 preset buttons (OpenRouter · OpenAI · Anthropic · Ollama) → paste key → **Test** → green tick → account created → full interview unlocked.

Success: a stranger sees real value in under 4 minutes without an account, and understands *why* the key is needed when asked.

### J1b — The local-model user (free, private)
Has Ollama running. Picks the Ollama preset, `http://localhost:11434/v1`, no key needed, model `llama3.1`. Zero cost, full privacy, works offline. This is a real persona for developer candidates — and it's free marketing.

### J2 — The returning improver (M3–M5)
Logs in → dashboard shows trend and weakest category → starts a new interview pre-targeted at that weakness → compares to previous → keeps history.

### J3 — The personalised candidate (M6–M9)
Uploads CV → interview questions reference their real projects → after 3 interviews gets a training plan ("2 behavioural, 1 STAR drill, 1 project deep-dive") → optionally runs a voice interview for realism.

## 5. Success metrics (instrumented from M0)

| Metric | Definition | v1.0 target |
|--------|------------|-------------|
| Activation | % of new visitors who complete ≥1 full interview in first session | ≥ 40% |
| Demo → configured | % of demo users who connect a provider | ≥ 25% |
| Completion rate | started → completed interviews | ≥ 60% |
| Repeat rate | users with ≥2 interviews | ≥ 25% |
| Score movement | median (interview 3 − interview 1) per user | ≥ +0.5 / 10 |
| Cost | AI spend per completed interview | ≤ $0.15 (and **$0 of it is ours** — BYOK) |
| Latency | p95 non-AI API response | < 300 ms |
| AI latency | time to first streamed token | < 2.5 s |
| Reliability | AI calls succeeding after retries | ≥ 99% |

These numbers decide milestone scope: if activation is low at M5, M6 (CV) slides right.

## 6. In scope for v1.0

- Job title, experience level, interview type (5), difficulty (3), question count
- **Bring-your-own-key AI provider** (OpenRouter, OpenAI, Anthropic, Groq, Gemini, Ollama/local, custom endpoint), multiple configs, one default, connection test
- 3-question free demo on a capped server key
- AI interviewer: dynamic question generation, follow-ups
- Per-answer evaluation across 6 criteria + strengths / weaknesses / suggestions / improved answer
- End-of-interview report: overall score, per-question, strongest/weakest areas, recommendations
- Accounts, interview history, progress dashboard
- CV upload → personalised questions
- Voice mode (speak question, dictate answer) — **optional flag**, not a hard dependency
- Personalised training plan

## 7. Explicitly out of scope for v1.0

| Out of scope | Why | Revisit |
|---|---|---|
| Live video / avatar interviewer | Cost, latency, no proven value yet | post-1.0 |
| Recruiter/employer portal | Different product, different buyer | never for v1 |
| Coding sandbox with code execution | Huge security + infra surface | post-1.0 (parked) |
| Payments / subscriptions | Free product first; users already pay their own AI provider, so there's no marginal cost to cover; monetise only if a clear value-add exists | post-1.0 |
| Native mobile apps | Responsive web is enough | post-1.0 |
| Multi-language interviews | Prompt + UI + eval cost; do after English is solid | post-1.0 |
| Real-time prosody/speech analysis | Needs specialist models | post-1.0 |

## 8. Product principles (use these to settle arguments)

1. **One question on the screen.** The UI should feel like an interview, not a form.
2. **Every criticism is paired with an action.** "Vague conclusion" alone is useless; "give the measurable result of your action" is useful.
3. **Never lose an answer.** Autosave drafts; optimistic UI; retry without data loss.
4. **AI failure is a product failure.** Timeouts and provider outages must degrade to a clear message + retry, never a blank screen or a lost interview.
5. **Voice is a garnish, not a table stake.** If the voice provider is down, the text interview must still work.
6. **Privacy is a feature.** CVs are user-owned, deletable in one click, never in logs.
7. **No silent magic.** Every AI-derived number shows *what it's based on* (criteria breakdown), so users trust it.

## 9. Naming & branding

- Product name: **Interview Trainer** (spelled with a space; no hyphen in UI copy).
- Package scope: `@itrainer/*`
- Repo folder currently `Intreview trainer` — see `D-12`.
- UI voice: direct, second person, no exclamation marks, no emoji in the interview surface.
