# 11 — Backlog (post-v1.0 parking lot)

Nothing here gets built before M10 unless the chief explicitly re-prioritises it — and if they do, it gets a decision-log entry and a milestone slot.

## Product

| Item | Value | Effort | Notes |
|---|---|---|---|
| DOCX CV support | Removes an upload blocker | S | `mammoth` → text; same `CvProfile` pipeline |
| OCR for scanned CVs | Serves image-only CVs | M | Tesseract or a cloud OCR call |
| Job-description matching | "Interview me for *this* posting" | M | Paste JD → extract requirements → align questions; strong differentiator |
| Company-specific interviews | "Amazon-style" behavioural loop | M | Interview *profiles* with known rubrics (behavioural competencies) |
| Multiple interviewer personalities | "Tough", "Supportive", "Silent" | S | Prompt variant + tone; cheap to add, fun to demo |
| Adaptive difficulty mid-interview | Raise difficulty after strong answers | M | Needs a state-machine change; follow-ups already exist |
| Coding interview mode | Live coding with execution | XL | Security + infra; separate product surface |
| Live coding challenges (no execution) | Whiteboard-style code answers | L | Render code, evaluate, don't run it |
| Real-time speech analysis (pace, filler words) | Depth for voice users | L | Needs audio analysis; consider a specialist API |
| Multi-language interviews | Non-English markets | L | Prompt + rubric translation + UI i18n |
| Email reports (PDF) | Shareable output | M | Puppeteer or a PDF service |
| Calendar scheduling + reminders | Habit loop | M | Email/ICS; needs an email provider |
| Streaks & achievements | Retention | S | Cheap but gamification can cheapen the product; A/B it |
| Social share of a score card | Acquisition | S | OG image generation |
| Team/bootcamp accounts | Revenue | XL | Multi-tenant, roles, billing |
| Payments / subscriptions | Revenue | L | Stripe; only after retention is proven |

## Engineering

| Item | Why | When |
|---|---|---|
| Redis for rate limits + stats cache | Multi-instance correctness | When we run > 1 API instance |
| Job queue (BullMQ) for evaluations | Decouple slow AI from requests | If p95 eval > 12 s |
| Evaluation streaming everywhere | Perceived speed | Already planned as M7 stretch |
| E2E with a visual regression suite | UI drift | Once the UI stabilises (post-M5) |
| GraphQL | — | **No.** No consumer needs it |
| Monorepo → split | — | **No.** The monorepo is a feature |
| Feature flags service (Unleash) | Safer rollouts | When > 3 experiments run at once |
| i18n framework | Multi-language | With the multi-language feature |
| React Server Components | — | **No.** Wrong architecture for an app behind auth |

## Explicitly rejected

| Idea | Why rejected |
|---|---|
| Fine-tuning a model on evaluations | No labelled dataset; prompt + rubric + post-processing is enough until proven otherwise |
| Multi-agent debate between evaluators | 3× cost for marginal quality; revisit if golden-set MAE stays > 1.0 |
| Blockchain/credentials/verifiable certificates | No user problem it solves |
| Native mobile apps | Responsive web covers the use case |
| Building our own LLM | Absolutely not |
| Recruiter-side marketplace | Different product, different buyer; kills focus |

## Idea parking rules

1. Every idea gets a one-line description and a rough effort (S/M/L/XL).
2. If it doesn't fit a milestone, it goes here — not into the current PR.
3. Promotion requires: a user-visible problem, a milestone slot, and a decision-log entry.
