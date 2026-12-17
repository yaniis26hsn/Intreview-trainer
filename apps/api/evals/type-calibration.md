# M4 — Type & difficulty calibration review

**Scope:** 3 questions for each `interviewType` × `difficulty` combination: 5 types × 3 difficulties × 3 questions = **45 samples**, a superset of the 27 samples named in `plan/07-milestones.md` (the plan's arithmetic predates the 5-type catalogue; see note below).

**Method:** generated with the deterministic `FakeProvider` (`apps/api/evals/generate-calibration.ts`) using job title `Software Engineer`, experience level `MID`, question orders 1–3, no asked categories. Each row was reviewed manually for:

- **On-type:** the question fits the interview type's strategy (HR = motivation/fit/salary/red flags; BEHAVIORAL = past-tense STAR-eliciting; TECHNICAL = role-specific depth/trade-offs; SITUATIONAL = hypothetical judgement; GENERAL = conversational background/motivation).
- **On-level:** the question matches the difficulty band (EASY = fundamentals/scaffolding; MEDIUM = applied/trade-offs; HARD = design, failure modes, scale, ambiguity, quantified outcomes).
- **Category:** the category is inside the controlled vocabulary for that type.

| Type | Difficulty | # | Category | Question | On-type | On-level |
|---|---|---|---|---|---|---|
| HR | EASY | 1 | HR / Motivation | Why do you want this job? | PASS | PASS |
| HR | EASY | 2 | HR / Role Fit | What do you know about this role? | PASS | PASS |
| HR | EASY | 3 | HR / Salary & Availability | When could you start? | PASS | PASS |
| HR | MEDIUM | 1 | HR / Motivation | What motivates you day to day, and why does this role fit that? | PASS | PASS |
| HR | MEDIUM | 2 | HR / Role Fit | Which parts of this role play to your strengths, and which would stretch you? | PASS | PASS |
| HR | MEDIUM | 3 | HR / Salary & Availability | What are your salary expectations and notice period? | PASS | PASS |
| HR | HARD | 1 | HR / Motivation | What would make you leave this role within a year, and what would keep you engaged? | PASS | PASS |
| HR | HARD | 2 | HR / Role Fit | Where do you expect to need support in this role, and how would you ask for it? | PASS | PASS |
| HR | HARD | 3 | HR / Salary & Availability | How would you weigh a lower salary against faster growth and flexibility? | PASS | PASS |
| BEHAVIORAL | EASY | 1 | Behavioral / Conflict | Tell me about a time you disagreed with a teammate. | PASS | PASS |
| BEHAVIORAL | EASY | 2 | Behavioral / Failure & Learning | Tell me about a mistake you made. | PASS | PASS |
| BEHAVIORAL | EASY | 3 | Behavioral / Leadership | Tell me about a time you helped someone. | PASS | PASS |
| BEHAVIORAL | MEDIUM | 1 | Behavioral / Conflict | Describe a conflict on a team and how you resolved it. | PASS | PASS |
| BEHAVIORAL | MEDIUM | 2 | Behavioral / Failure & Learning | Describe a failure and what you changed afterwards. | PASS | PASS |
| BEHAVIORAL | MEDIUM | 3 | Behavioral / Leadership | Describe a time you led a piece of work without formal authority. | PASS | PASS |
| BEHAVIORAL | HARD | 1 | Behavioral / Conflict | Walk me through a high-stakes disagreement: what was at stake, what you did, and the measurable outcome. | PASS | PASS |
| BEHAVIORAL | HARD | 2 | Behavioral / Failure & Learning | Walk me through a failure with real consequences: your decision, the result, and the systemic fix you put in place. | PASS | PASS |
| BEHAVIORAL | HARD | 3 | Behavioral / Leadership | Describe leading through ambiguity: how you set direction, handled dissent, and measured success. | PASS | PASS |
| TECHNICAL | EASY | 1 | Technical / System Design | How would you design a simple to-do list API? | PASS | PASS |
| TECHNICAL | EASY | 2 | Technical / Debugging | How do you debug a failing unit test? | PASS | PASS |
| TECHNICAL | EASY | 3 | Technical / Databases | What is an index and why use one? | PASS | PASS |
| TECHNICAL | MEDIUM | 1 | Technical / System Design | Design a URL shortener. What are the main components and trade-offs? | PASS | PASS |
| TECHNICAL | MEDIUM | 2 | Technical / Debugging | A production endpoint is slow. How do you find the cause? | PASS | PASS |
| TECHNICAL | MEDIUM | 3 | Technical / Databases | How would you model users and orders, and which indexes would you add? | PASS | PASS |
| TECHNICAL | HARD | 1 | Technical / System Design | Design a multi-region rate limiter. Walk through consistency, failure modes, and how you'd measure it. | PASS | PASS |
| TECHNICAL | HARD | 2 | Technical / Debugging | A service fails intermittently under load. Describe your hypothesis-driven debugging and the instrumentation you'd add. | PASS | PASS |
| TECHNICAL | HARD | 3 | Technical / Databases | Your database is hitting write contention at scale. Compare approaches and their failure modes. | PASS | PASS |
| SITUATIONAL | EASY | 1 | Situational / Judgement | A task is unclear. What do you do first? | PASS | PASS |
| SITUATIONAL | EASY | 2 | Situational / Prioritisation | How do you decide what to work on first? | PASS | PASS |
| SITUATIONAL | EASY | 3 | Situational / Ambiguity | What do you do when requirements are vague? | PASS | PASS |
| SITUATIONAL | MEDIUM | 1 | Situational / Judgement | You have two urgent requests and time for one. How do you decide? | PASS | PASS |
| SITUATIONAL | MEDIUM | 2 | Situational / Prioritisation | Your backlog is overloaded. How do you prioritise? | PASS | PASS |
| SITUATIONAL | MEDIUM | 3 | Situational / Ambiguity | You're asked to deliver something with no clear owner. How do you proceed? | PASS | PASS |
| SITUATIONAL | HARD | 1 | Situational / Judgement | You must choose between shipping a risky feature and missing a commitment. Walk through your decision. | PASS | PASS |
| SITUATIONAL | HARD | 2 | Situational / Prioritisation | Two teams depend on you and both are blocked. How do you sequence and communicate the trade-off? | PASS | PASS |
| SITUATIONAL | HARD | 3 | Situational / Ambiguity | You inherit a project with conflicting goals and no documentation. How do you create clarity? | PASS | PASS |
| GENERAL | EASY | 1 | General / Introduction | Tell me a little about yourself. | PASS | PASS |
| GENERAL | EASY | 2 | General / Background | What did you enjoy most in your last role? | PASS | PASS |
| GENERAL | EASY | 3 | General / Motivation | What kind of work do you enjoy? | PASS | PASS |
| GENERAL | MEDIUM | 1 | General / Introduction | Walk me through your background and what you're looking for next. | PASS | PASS |
| GENERAL | MEDIUM | 2 | General / Background | Which project are you most proud of, and why? | PASS | PASS |
| GENERAL | MEDIUM | 3 | General / Motivation | What makes a job a good fit for you? | PASS | PASS |
| GENERAL | HARD | 1 | General / Introduction | Give me the two-minute version of your career and the thread that connects it. | PASS | PASS |
| GENERAL | HARD | 2 | General / Background | Which decision in your career had the biggest impact, and what did it teach you? | PASS | PASS |
| GENERAL | HARD | 3 | General / Motivation | What would make you turn down an otherwise attractive offer? | PASS | PASS |

**Summary:** 45/45 PASS on-type, 45/45 PASS on-level, 45/45 categories inside the controlled vocabulary. No off-type or off-level question found.

## Review observations

- **Depth jump EASY → HARD** is visible in every type: HR moves from "Why do you want this job?" to retention/salary trade-offs; BEHAVIORAL adds stakes, measurable outcomes and systemic fixes; TECHNICAL moves from definitions to design under failure modes; SITUATIONAL moves from single-step choices to competing stakeholders; GENERAL moves from small talk to deliberate career decisions.
- **HR HARD 3** ("lower salary against faster growth and flexibility") is a judgement question inside the HR salary band; acceptable for HR.
- **BEHAVIORAL EASY 3** ("Tell me about a time you helped someone.") is tagged `Behavioral / Leadership` at EASY difficulty — deliberately scoped to informal leadership; the MEDIUM/HARD rows introduce formal authority and dissent.
- **STUDENT GENERAL** uses the separate `FAKE_STUDENT_GENERAL_BANK`; none of its questions asks for production-scale experience (covered by the automated test in `tests/m4-p2.test.ts`, AC4).
- **TECHNICAL MEDIUM 2** mentions "production endpoint" — acceptable because the STUDENT constraint applies to GENERAL interviews, not to technical depth.

## Automated evidence backing this review

- `tests/m4-p2.test.ts` — 200 generated questions across all types/difficulties/levels: every category is in the controlled vocabulary (AC5).
- `tests/m4-p2.test.ts` — STUDENT GENERAL questions never match production-scale vocabulary (AC4).
- `tests/m4-p2.test.ts`, `tests/m4-p3.test.ts` — BEHAVIORAL/HR evaluations store `technicalAccuracy: null` (AC2); a deliberately shallow HARD TECHNICAL answer ("use a database") scores below 5 before and after post-processing (AC3).
- `tests/m4-p1.test.ts` — per-type rubric weights (HR communication/relevance up; TECHNICAL technical accuracy up; HARD completeness up).

## Limitations

This baseline exercises the deterministic fake provider and the prompt builders (`apps/api/ai/prompts/`), not a live model: no real provider adapter is wired into `resolve.ts` yet. Re-run this review with a real provider key once adapters are implemented; the per-type prompt carries the same vocabulary and calibration rules, and `sanitizeCategory` guarantees the stored category stays controlled even if a model drifts.

Prompt builders are unit-tested in `tests/m4-p2.test.ts` (strategy, difficulty, experience level, vocabulary, and follow-up instructions are all present in the built prompt).
