# 04 — API Specification

Base URL: `/api/v1` (`D-11`). All requests/responses `application/json` except the CV upload (`multipart/form-data`) and the streaming answer endpoint (`text/event-stream`).

Auth: `Authorization` is **not** used. Access token lives in an httpOnly cookie `at` (15 min) plus refresh cookie `rt` (30 days). Guests get `guest` (httpOnly, 30 days) — see `09-security.md`.

## 1. Conventions

### Error envelope (all endpoints)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable, safe to show",
    "details": [{ "path": "questionCount", "message": "Must be between 1 and 20" }],
    "requestId": "01J8Z4M2Q7"
  }
}
```

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod rejected params/query/body |
| `UNAUTHORIZED` | 401 | Missing/expired auth |
| `FORBIDDEN` | 403 | Authenticated but not owner |
| `NOT_FOUND` | 404 | Resource missing **or** not owned (never leak existence) |
| `CONFLICT` | 409 | Illegal state transition (e.g. answer already submitted) |
| `RATE_LIMITED` | 429 | Includes `Retry-After` header |
| `PAYLOAD_TOO_LARGE` | 413 | Body/upload over limit |
| `AI_UNAVAILABLE` | 503 | Provider failed after retries; body includes `retryable: true` |
| `INTERNAL` | 500 | Unexpected; message is always generic |

### Pagination

Cursor-based, shared by every list endpoint:

```json
{
  "items": [],
  "nextCursor": "eyJpZCI6Ii4uLiJ9",
  "hasMore": true
}
```

`?limit=` (default 20, max 100), `?cursor=`. Cursor is opaque base64 of `{ createdAt, id }`.

### Idempotency

`POST /interviews/:id/answers` accepts an optional `Idempotency-Key` header. Same key within 24h returns the original response instead of double-charging the LLM. The key is persisted on the answer row as `idempotencyKey`.

### Rate limits

| Scope | Limit |
|---|---|
| `POST /auth/login`, `/register` | 5 / 15 min / IP |
| AI-backed endpoints (global) | 30 / hour / user, 5 / hour / guest |
| `POST /providers/:id/test` | 10 / hour / user |
| Everything else | 300 / 15 min / IP |
| CV upload | 5 / day / user |

## 2. Auth

### `POST /auth/register`

```json
{ "name": "Ada", "email": "ada@example.com", "password": "min 10 chars" }
```

`201` → sets `at` + `rt` cookies, body:

```json
{ "user": { "id": "uuid", "name": "Ada", "email": "ada@example.com", "createdAt": "2026-01-01T00:00:00Z" } }
```

Errors: `409 CONFLICT` if email taken. Password: ≥10 chars, max 128, not in a small common-password blocklist.

**Guest claim (side effect):** if a valid `guest` cookie is present, all interviews with that `guestToken` are reassigned to the new user and `guestToken` is nulled. This is why M1 already needs the DB (`D-02`).

### `POST /auth/login`

```json
{ "email": "ada@example.com", "password": "..." }
```

`200` → same body as register. Generic `401 UNAUTHORIZED` for wrong email *or* wrong password (no user enumeration). Timing-safe: always run one argon2 verify.

### `POST /auth/refresh`
Reads `rt`, rotates it, sets a new `at`. `401` if rotated/revoked → client clears state and routes to login.

### `POST /auth/logout`
Clears cookies, revokes refresh token. `204`.

### `GET /auth/me`
`200` → `{ user }` · `401` if not logged in (guests get 401, they use `/interviews`).

### Refresh-token storage
`RefreshToken { id, userId, tokenHash, expiresAt, revokedAt, replacedById, userAgent, ip }`. Rotation on every refresh; reuse of a revoked token revokes the whole family and logs a security event.

## 3. Interviews

### `POST /interviews`

```json
{
  "jobTitle": "Backend Engineer",
  "experienceLevel": "MID",
  "interviewType": "TECHNICAL",
  "difficulty": "HARD",
  "questionCount": 5
}
```

`201` → the interview **plus its first question** (one round trip, so the UI can render immediately):

```json
{
  "interview": {
    "id": "uuid",
    "jobTitle": "Backend Engineer",
    "experienceLevel": "MID",
    "interviewType": "TECHNICAL",
    "difficulty": "HARD",
    "questionCount": 5,
    "status": "IN_PROGRESS",
    "createdAt": "..."
  },
  "question": {
    "id": "uuid",
    "order": 1,
    "content": "Walk me through how you would design a rate limiter for a public API.",
    "category": "Technical / System Design",
    "difficulty": "HARD",
    "isFollowUp": false
  }
}
```

Guests allowed (`guest` cookie is set if absent). AI failure → `503 AI_UNAVAILABLE` with nothing persisted (transaction).

### `GET /interviews?limit=&cursor=&status=`

`200` → `{ items: InterviewListItem[], nextCursor, hasMore }`

```ts
interface InterviewListItem {
  id: string
  jobTitle: string
  interviewType: InterviewType
  difficulty: Difficulty
  status: InterviewStatus
  overallScore: number | null
  questionCount: number
  answeredCount: number
  createdAt: string
  completedAt: string | null
}
```

Ownership: `userId = me` **or** (`guestToken` matches the `guest` cookie). Never both.

### `GET /interviews/:id`

Full state for resume/report:

```json
{
  "interview": { /* as created, + overallScore, summary, completedAt */ },
  "questions": [
    {
      "id": "...", "order": 1, "content": "...", "category": "...",
      "difficulty": "HARD", "isFollowUp": false,
      "answer": {
        "id": "...", "content": "...", "createdAt": "...",
        "evaluation": { /* full Evaluation minus promptVersion/tokens */ }
      }
    }
  ]
}
```

### `POST /interviews/:id/answers` ← the core endpoint

```json
{ "questionId": "uuid", "content": "..." }
```

`201` →

```json
{
  "answer": { "id": "...", "questionId": "...", "content": "...", "createdAt": "..." },
  "evaluation": {
    "overallScore": 7.5,
    "relevance": 8, "clarity": 7.5, "completeness": 7,
    "structure": 8, "communication": 8, "technicalAccuracy": 7,
    "strengths": ["Clear trade-off discussion", "Named a concrete tool"],
    "weaknesses": ["No failure mode analysis"],
    "suggestions": ["Mention what happens when the Redis node dies"],
    "improvedAnswer": "...",
    "justifications": {
      "relevance": "Directly addresses the question.",
      "clarity": "Clear and easy to follow.",
      "completeness": "Covers the full answer with a result.",
      "structure": "Clear situation, task, action and result.",
      "communication": "Professional and concise.",
      "technicalAccuracy": "Accurate and quantified."
    }
  },
  "nextQuestion": { "id": "...", "order": 2, "content": "...", "category": "...", "difficulty": "HARD", "isFollowUp": false },
  "interviewStatus": "IN_PROGRESS",
  "progress": { "answered": 1, "total": 5 }
}
```

`nextQuestion` is `null` when `answered === total`. `interviewStatus` flips to `COMPLETED` on the last answer, and `evaluation` is still returned for that last answer (report is fetched separately).

**Design note (`D-04`):** evaluation + next question are returned together. This is atomic, saves a round trip, and removes the "answer saved but evaluation missing" state the README's split endpoints would create.

Validation:
- `content`: 20 … 8 000 chars (below 20 is almost certainly an accidental click; above 8k is a paste of an essay).
- `questionId` must belong to `:id` and must be the **current** question (order = answered + 1). Otherwise `409 CONFLICT` with `code: "QUESTION_OUT_OF_ORDER"`.
- Max 1 answer per question (unique constraint enforces it).

**Streaming variant:** `POST /interviews/:id/answers?stream=1` with `Accept: text/event-stream` emits:

```
event: ack        data: {"answer":{"id":"...","questionId":"...","content":"...","createdAt":"..."},"progress":{"answered":1,"total":5}}
event: evaluation data: {"evaluation":{...full evaluation object (incl. justifications)...}}
event: next       data: {"nextQuestion":{...}|null,"interviewStatus":"IN_PROGRESS","progress":{"answered":1,"total":5}}
event: done       data: {"answer":{...},"evaluation":{...},"nextQuestion":{...}|null,"interviewStatus":"IN_PROGRESS","progress":{...}}
event: error      data: {"code":"EVALUATION_FAILED","message":"...","retryable":true,"answerId":"..."}
```

The answer row is persisted *before* streaming starts and the `ack` event is emitted immediately, so a dropped connection never loses the answer and the client gets a first event right away. The provider interface returns the full evaluation object (no token-level provider streaming), so M7 ships event-level updates (`ack` → `evaluation` → `next` → `done`) rather than partial `token` events (`E-28`). While streaming, the evaluation row is persisted before the `evaluation` event; on `EVALUATION_FAILED` the answer stays saved and the client retries via `POST /interviews/:id/answers/:answerId/retry-evaluation`. If the server answers with plain JSON (streaming unsupported) or the streaming request fails, the client applies the JSON payload or falls back to the non-streaming endpoint. (M2 shipped the non-streaming version; streaming landed in M7.)

### `POST /interviews/:id/complete`
Requires every question answered. Generates the summary. `200` → `{ interview: {...with summary} }`. Idempotent: calling twice returns the stored summary.

### `POST /interviews/:id/abandon`
`204`. Any status → `ABANDONED`. Used by the "end interview" button.

### `POST /interviews/:id/answers/:answerId/retry-evaluation`
Re-runs evaluation for one answer (used when the first call failed or scored absurdly). `200` → `{ evaluation }`. Rate-limited to 3 per answer. Does **not** change question order.

## 4. Reports & stats

### `GET /interviews/:id/report`
`200` →

```json
{
  "interview": { "id": "...", "jobTitle": "...", "interviewType": "TECHNICAL", "difficulty": "HARD", "questionCount": 5, "overallScore": 7.6, "completedAt": "..." },
  "summary": {
    "overallScore": 7.6,
    "byCategory": { "Communication": 8.5, "Technical Knowledge": 7.2, "Problem Solving": 7.8, "Answer Structure": 7.6 },
    "strongestAreas": ["Communication"],
    "weakestAreas": ["Answer Structure"],
    "recommendations": ["..."],
    "suggestedTopics": ["..."],
    "closingMessage": "..."
  },
  "questions": [ { "order": 1, "content": "...", "category": "...", "score": 8, "improvedAnswer": "..." } ]
}
```

`409 CONFLICT` if the interview isn't completed. Each question's `evaluation` also includes `justifications` (`E-24`) for the "Why this score?" explainer.

### `GET /stats` (`D-09`)

Query: `?range=30d|90d|all` (default `all`; invalid value → `400 VALIDATION_ERROR`). Requires an account (`401` for guests); only the caller's non-abandoned interviews are included.

```json
{
  "totals": { "interviews": 12, "completed": 10, "averageScore": 7.1, "bestScore": 8.4 },
  "byCategory": { "Communication": 7.9, "Technical Knowledge": 6.8, "Problem Solving": 7.2, "Answer Structure": 6.5 },
  "progression": [{ "date": "2026-01-03", "score": 6.2, "interviewId": "...", "jobTitle": "Backend Engineer", "interviewType": "TECHNICAL" }],
  "commonWeaknesses": [{ "label": "No measurable results", "count": 6 }],
  "recentInterviews": [{ "id": "...", "jobTitle": "...", "interviewType": "TECHNICAL", "difficulty": "HARD", "status": "COMPLETED", "overallScore": 7.4, "createdAt": "...", "completedAt": "..." }],
  "range": "all | 30d | 90d"
}
```

All blocks are computed on demand from `Interview` + `Evaluation` rows, scoped to the caller and the selected range. `commonWeaknesses` is computed by normalising the `weaknesses[]` arrays (lowercase, trim, collapse whitespace, strip trailing punctuation) and, since M7, greedily clustering **near-duplicates** with a deterministic local similarity score (token Jaccard/containment after stopword removal + light stemming, or compact Levenshtein ratio; threshold 0.6), cached in memory in the API process (`E-25`). The first-seen label is the cluster representative; top 5 with counts. Documented expected output on the seed dataset: `apps/api/evals/weakness-clustering.md`. See `E-17` (category mapping, recent interviews, progression fields).

## 5. CV

### `POST /cv` — `multipart/form-data`, field `file`
Accept `application/pdf` only for v1 (DOCX in backlog). Max 5 MB. Magic-byte check, not just MIME header. `201` → `{ cv: { id, fileName, status } }`, parsing is synchronous for ≤5 MB (target < 4 s).

### `GET /cv` → list · `DELETE /cv/:id` → `204` (deletes storage object + row).

Implemented M6 details:
- Auth-only (`401` for guests); all queries scoped to `userId`; another user's CV → `404`.
- `POST /cv`: `413 FILE_TOO_LARGE` >5 MB, `400 INVALID_FILE_TYPE` for non-PDF/missing `%PDF-` magic bytes, `429 RATE_LIMITED` after 5 uploads/user/day. Response `201 { cv: { id, fileName, sizeBytes, status, extracted, error?, createdAt } }`. Unreadable/encrypted/image-only PDFs still create a row with `status: "FAILED"`, `extracted: null`, `error` containing "We couldn't read this PDF".
- `GET /cv`: `200 { items: [cv...] }` newest first. `GET /cv/:id`: `200 { cv }`.
- `PATCH /cv/:id`: `{ profile: CvProfile }` → `200 { cv }` (validates with shared Zod schema; invalid → `400`, non-owner → `404`). Used by the CV page chip editor.
- `POST /interviews` accepts optional `cvId` (owned PARSED CV only; `404` if not owned, `400 CV_NOT_READY` if FAILED, `401` for guests). The profile is snapshotted onto the interview and passed to question generation/evaluation; Q1 references a CV item.

## 6. AI providers (BYOK) — ships in M3

A user can register multiple provider configs and mark one default. The key itself is **never** in any response — only `keyLast4`.

### `GET /providers`
`200` →

```json
{
  "items": [
    {
      "id": "uuid", "preset": "OPENROUTER", "protocol": "OPENAI_COMPATIBLE",
      "label": "My OpenRouter", "baseUrl": null, "model": "openai/gpt-4.1-mini",
      "keyLast4": "7f2a", "isDefault": true,
      "lastTestOk": true, "lastTestedAt": "...", "lastUsedAt": "..."
    }
  ]
}
```

### `POST /providers`

```json
{
  "preset": "OPENROUTER",
  "label": "My OpenRouter",
  "apiKey": "sk-or-v1-...",
  "model": "openai/gpt-4.1-mini",
  "baseUrl": null,
  "makeDefault": true
}
```

`201` → `{ provider }` with `keyLast4` only. The key is encrypted before insert; the plaintext exists only in request memory.

| Error | When |
|---|---|
| `400 VALIDATION_ERROR` | missing/short key, unknown preset |
| `400 PROVIDER_KEY_INVALID` | we test the key on create and the provider returns 401/403 (fail fast — a saved key that doesn't work is worse than a rejected one) |
| `400 PROVIDER_MODEL_INVALID` | provider returns 404 for the model |
| `502 PROVIDER_UNREACHABLE` | DNS/connect/timeout on create-test |
| `409 CONFLICT` | `preset: CUSTOM` without `baseUrl`; base URL blocked by SSRF policy |

### `PATCH /providers/:id`
`{ label?, model?, baseUrl?, apiKey?, isDefault? }` → `200 { provider }`. Changing `apiKey` re-tests it. `isDefault: true` unsets the previous default (transaction).

### `DELETE /providers/:id`
`204`. Interviews pinned to it keep `providerLabel`/`model`; `providerConfigId` becomes `null` (`onDelete: SetNull`).

### `POST /providers/:id/test`
Performs a `ping()` (1-token completion). `200` →

```json
{ "ok": true, "latencyMs": 412, "modelEcho": "openai/gpt-4.1-mini" }
```

`400 PROVIDER_KEY_INVALID` / `400 PROVIDER_MODEL_INVALID` / `502 PROVIDER_UNREACHABLE` otherwise. Rate limit: 10/hour/user.

### `GET /providers/:id/models`
Best-effort `GET {baseUrl}/models`, cached 10 min. `200` → `{ items: [{ id, label? }] }`. Providers that don't support it → `501 NOT_SUPPORTED`; the UI falls back to a free-text model field.

### Provider requirement on `POST /interviews`
Resolution ladder (`05-ai-service.md` §3). If no usable provider:

```json
{
  "error": {
    "code": "PROVIDER_REQUIRED",
    "message": "Connect an AI provider to run a full interview.",
    "details": { "demoAvailable": false, "suggestedPresets": ["OPENROUTER", "OPENAI", "OLLAMA"] },
    "requestId": "..."
  }
}
```

`400`. When demo mode is available for a guest, the interview is created anyway with `isDemo: true` and `questionCount` capped (3).

### `GET /demo/status`
`200` → `{ enabled: true, remainingQuestions: 3, remainingInterviews: 1 }`. Lets the landing page say "3 free questions, no account" truthfully.

---

## 7. Health & meta

- `GET /health` → `{ status: "ok", db: "ok", version: "0.1.0", uptime: 123 }`. No auth. Used by the host healthcheck.
- `GET /meta/config` → `{ questionCountRange: [1,20], interviewTypes: [...], difficulties: [...], experienceLevels: [...], followUp: { enabled, types, difficulty, maxPerInterview } }`. Each interview type carries `value`, `label`, `description`, `exampleQuestion`, `categories`; each difficulty carries `value`, `label`, `description`; each experience level carries `value`, `label`. Lets the frontend render options and microcopy from the server without duplicating constants. Cached 1h (delivered in M4).

## 8. Versioning policy

- Additive fields: no version bump (clients ignore unknown fields).
- Breaking changes: `/api/v2`, old endpoint kept for one milestone.
- Every response includes `X-Request-Id`.

## 9. Endpoint → milestone map

| Endpoint | Ships in |
|---|---|
| `/health`, `/meta/config` | M0 |
| `POST /interviews`, `GET /interviews/:id`, `POST .../answers` (no evaluation) — uses the server `FALLBACK_AI_*` key | M1 |
| evaluation fields in `.../answers`, `/complete`, `/report` | M2 |
| `/auth/*`, guest claim, `GET /interviews` | M3 |
| `/providers/*` (BYOK: CRUD, test, models), `/demo/status`, `PROVIDER_REQUIRED` gate | M3 |
| full `interviewType`/`difficulty` validation + calibrated prompts + config-driven `/meta/config` (labels, descriptions, example questions, categories) | M4 |
| `/stats` | M5 |
| `/cv` | M6 |
| retry-evaluation, `?stream=1` | M7 |
| `/abandon`, sweep job | M3 |

> **Why providers ship in M3, not M1:** a stored per-user secret requires an identity to own it. M1–M2 run on a single server key; M3 introduces the vault and the demo gate.
