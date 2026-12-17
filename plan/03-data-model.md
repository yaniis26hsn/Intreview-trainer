# 03 — Data Model

## 1. Entity relationship (target state, v1.0)

```text
User 1 ──< Interview 1 ──< Question 1 ──1 Answer 1 ──1 Evaluation
  │
  ├──< CvFile
  ├──< ProviderConfig        (BYOK — user-supplied AI keys, encrypted)
  └──< UsageEvent            (per-call token/cost accounting)
```

Deliberate simplifications vs README:

- **No `Progress` table.** Progress is a *view* over `Interview` rows (`D-05`). Denormalised progress requires backfills on every scoring change and drifts.
- **No `InterviewResult` table.** The summary lives on `Interview.summary` (JSONB) plus `Interview.overallScore`. A separate table would only make sense if we versioned reports, which we don't.
- **`Evaluation` stores explicit arrays and per-criterion scores**, not a prose `feedback` blob (`D-06`).
- **`Interview.userId` is nullable** while a guest owns it; `guestToken` identifies anonymous owners until M3 (`D-02`).
- **Provider secrets live in `ProviderConfig`, encrypted** (`D-15`). One interview pins one provider + model at creation, so all its scores are comparable.

## 2. Enums

```prisma
enum ExperienceLevel { STUDENT JUNIOR MID SENIOR LEAD }
enum InterviewType   { HR BEHAVIORAL TECHNICAL SITUATIONAL GENERAL }
enum Difficulty      { EASY MEDIUM HARD }
enum InterviewStatus { IN_PROGRESS COMPLETED ABANDONED }
enum CvStatus        { UPLOADED PARSED FAILED }
enum ProviderPreset   { OPENROUTER OPENAI ANTHROPIC GROQ GEMINI OLLAMA CUSTOM }
enum ProviderProtocol { OPENAI_COMPATIBLE ANTHROPIC }
```

Notes:
- `MIXED` interview type is *not* an enum value; mixing is expressed by `questionCount` + per-question `category` later (backlog). Keeps the enum honest.
- `ABANDONED` is set by a background sweep: `IN_PROGRESS` with `updatedAt < now() - 24h`. Needed so the dashboard doesn't show zombie interviews.

## 3. Prisma schema (draft, authoritative for M1)

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

model User {
  id           String   @id @default(uuid())
  email        String   @unique
  name         String
  passwordHash String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  interviews      Interview[]
  cvFiles         CvFile[]
  providerConfigs ProviderConfig[]
  usageEvents     UsageEvent[]
}

model Interview {
  id              String          @id @default(uuid())
  userId          String?
  guestToken      String?           // set for anonymous interviews (M1–M2)
  jobTitle        String
  experienceLevel ExperienceLevel   @default(MID)
  interviewType   InterviewType     @default(GENERAL)
  difficulty      Difficulty        @default(MEDIUM)
  questionCount   Int
  status          InterviewStatus   @default(IN_PROGRESS)
  overallScore    Float?
  summary         Json?             // InterviewSummary (see §5)
  providerConfigId String?          // pinned at creation; SetNull if the key is deleted
  providerLabel   String?           // snapshot: "OpenRouter", "Ollama"
  model           String?           // snapshot: model id used for this interview
  isDemo          Boolean           @default(false)  // ran on the capped demo key
  createdAt       DateTime          @default(now())
  updatedAt       DateTime
  completedAt     DateTime?

  user           User?           @relation(fields: [userId], references: [id], onDelete: Cascade)
  providerConfig ProviderConfig? @relation(fields: [providerConfigId], references: [id], onDelete: SetNull)
  questions      Question[]

  @@index([userId, createdAt(sort: Desc)])
  @@index([guestToken])
  @@index([status, updatedAt])
}

model Question {
  id          String     @id @default(uuid())
  interviewId String
  order       Int
  content     String
  category    String     // e.g. "Behavioral / Conflict", "Technical / Databases"
  difficulty  Difficulty
  isFollowUp  Boolean    @default(false)
  createdAt   DateTime   @default(now())

  interview Interview @relation(fields: [interviewId], references: [id], onDelete: Cascade)
  answer    Answer?

  @@unique([interviewId, order])
  @@index([interviewId])
}

model Answer {
  id         String   @id @default(uuid())
  questionId String   @unique
  content    String   @db.Text
  createdAt  DateTime @default(now())

  question   Question    @relation(fields: [questionId], references: [id], onDelete: Cascade)
  evaluation Evaluation?
}

model Evaluation {
  id                String   @id @default(uuid())
  answerId          String   @unique
  overallScore      Float    // 0..10
  relevance         Float
  clarity           Float
  completeness      Float
  structure         Float
  communication     Float
  technicalAccuracy Float?   // null for HR/behavioural
  strengths         String[]
  weaknesses        String[]
  suggestions       String[]
  improvedAnswer    String   @db.Text
  justifications    Json?    // M7 (E-24): per-criterion one-line "why this score" from evaluate@3
  signals           Json?    // M7 (E-24): derived { star: {s,t,a,r}, hasMeasurableResult, repetitionScore, fillerRatio, specificityScore }
  promptVersion     String   // e.g. "evaluate@3"
  model             String
  tokensIn          Int?
  tokensOut         Int?
  latencyMs         Int?
  createdAt         DateTime @default(now())

  answer Answer @relation(fields: [answerId], references: [id], onDelete: Cascade)
}

model CvFile {
  id        String   @id @default(uuid())
  userId    String
  fileName  String
  mimeType  String
  sizeBytes Int
  storageKey String            // s3/local key, never a public URL
  status    CvStatus @default(UPLOADED)
  extracted Json?              // CvProfile: education[], experience[], skills[], projects[]
  // M6: Interview also stores cvFileId (relation, onDelete SetNull) and a cvProfile Json snapshot
  createdAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt(sort: Desc)])
}

model ProviderConfig {
  id            String           @id @default(uuid())
  userId        String
  label         String           // "My OpenRouter"
  preset        ProviderPreset
  protocol      ProviderProtocol @default(OPENAI_COMPATIBLE)
  baseUrl       String?          // null = preset default; required for CUSTOM
  model         String           // free string, never an enum (models rot)
  keyCiphertext String           // AES-256-GCM
  keyIv         String
  keyTag        String
  keyLast4      String           // display only: "••••7f2a"
  isDefault     Boolean          @default(false)   // one per user, enforced in service
  lastTestedAt  DateTime?
  lastTestOk    Boolean?
  lastUsedAt    DateTime?
  createdAt     DateTime         @default(now())
  updatedAt     DateTime         @updatedAt

  user       User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  interviews Interview[]

  @@index([userId])
}

model UsageEvent {
  id            String   @id @default(uuid())
  userId        String?
  providerId    String?
  interviewId   String?
  task          String   // generateQuestion | evaluateAnswer | generateSummary | analyzeCv | ping
  model         String
  tokensIn      Int
  tokensOut     Int
  estimatedCostUsd Float?  // from our price map
  reportedCostUsd  Float?  // when the provider returns it (OpenRouter does)
  latencyMs     Int
  ok            Boolean  @default(true)
  errorCode     String?
  createdAt     DateTime @default(now())

  user User? @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@index([userId, createdAt(sort: Desc)])
  @@index([createdAt])
}
```

## 4. Design decisions

| Decision | Rationale | Alternative rejected |
|---|---|---|
| `Question.answer` is 1-to-1 | One question = one answer in this product. Re-answering is a *new interview* or a `retry` that replaces the answer (M7+). | 1-to-many answers per question (adds "which one counts?" ambiguity) |
| `order` + unique constraint | Guarantees the interview can't have two "question 3"s; makes resume idempotent | Rely on `createdAt` (ties are possible) |
| Scores are `Float`, not `Int` | Averages like 7.75 are meaningful; UI rounds for display only | Int (loses precision in aggregates) |
| `technicalAccuracy` nullable | HR/behavioural answers have no technical dimension; forcing a 0 would tank averages | Non-null with 0 default (silently corrupts stats) |
| Arrays (`String[]`) for strengths/weaknesses/suggestions | Postgres native, no join table, always read together with the evaluation | Join tables (11 tables for 3 lists of ≤5 strings) |
| `summary` is `Json` | Shape evolves fast (M5 adds recommendations, M9 adds training plan); a migration per tweak is waste. Validated by Zod on read. | Columns for each summary field |
| `model`, `promptVersion`, token counts stored | Lets us detect "scores changed because the model changed" and reproduce regressions | Not storing them (can't explain score drift) |
| `guestToken` column instead of a GuestSession table | One column, one index; upgrade path is a single `UPDATE` at registration | Separate anonymous-session entity |
| Provider key encrypted in the row (no KMS in v1) | AES-256-GCM with an env master key is the right level of ceremony for a two-person project; KMS adds a vendor dependency with no threat-model gain here | Plaintext (never), per-user vault service (overkill) |
| Interview snapshots `providerLabel` + `model` | Old interviews must stay explainable after the provider is deleted; a join would lose the label | FK-only reference |
| `UsageEvent` is append-only, not an aggregate | Per-call detail lets us debug cost spikes and model regressions; aggregates are a query away | Daily rollup table (needs a cron and drifts) |

## 5. JSON shapes (validated with Zod, defined in `packages/shared`)

```ts
// InterviewSummary — stored in Interview.summary at completion
interface InterviewSummary {
  overallScore: number            // 0..10, 1 decimal
  byCategory: Record<string, number>   // "Communication": 8.5, ...
  strongestAreas: string[]        // ≤ 3
  weakestAreas: string[]          // ≤ 3
  recommendations: string[]       // ≤ 5, imperative
  suggestedTopics: string[]       // ≤ 5
  closingMessage: string          // 2–4 sentences, addressed to the user
  promptVersion: string
}

// CvProfile — stored in CvFile.extracted
interface CvProfile {
  education: { institution: string; degree: string; years?: string }[]
  experience: { company: string; role: string; period?: string; highlights: string[] }[]
  projects:   { name: string; description: string; technologies: string[] }[]
  skills: string[]
  technologies: string[]
  summaryLine: string             // one-sentence professional summary
}
```

A Zod parse happens **on write** (before persisting AI output) and **on read** (defensive, in case an older row has an old shape). Rows failing parse are logged and treated as "summary missing" — the UI shows a regenerate button.

## 6. Indexes and query patterns

| Query | Index used |
|---|---|
| `GET /interviews` (user history, newest first) | `[userId, createdAt DESC]` |
| Resume in-progress interview | `[status, updatedAt]` + pk lookup |
| Guest interview lookup | `[guestToken]` |
| Questions of an interview | `[interviewId]` (implicit via unique `[interviewId, order]`) |
| Dashboard aggregates | `[userId, createdAt DESC]` + index-only scan on score |
| CV list | `[userId, createdAt DESC]` |

Aggregates for the dashboard are computed with a single `groupBy`/raw query per request (≤ a few hundred rows per user at our scale). If a user exceeds ~500 interviews we cache the stats in Redis or materialise later — **not before**.

## 7. Migration policy

- One migration per PR maximum, named by intent: `add_evaluation_criteria`, not `migration_3`.
- **Never edit an applied migration.** Fix forward.
- Destructive changes (drop column) are two-step: (1) stop writing + backfill, (2) drop in a later milestone.
- `prisma migrate dev` locally, `prisma migrate deploy` in CI/CD.
- Seed (`prisma/seed.ts`) is idempotent and gives: 1 demo user, 1 completed interview with 5 evaluated answers, 1 CV profile.

## 8. Data retention & deletion

- Deleting a user cascades to interviews, answers, evaluations, CV files (Prisma `onDelete: Cascade`), plus a storage-object delete job.
- Answers are user content; we never use them to train models. Stated in the product UI at M6.
- Guest interviews with no activity for 30 days are purged by the nightly sweep (M3).
- CVs: soft-retention 90 days, user can delete immediately; storage objects deleted with the row.
