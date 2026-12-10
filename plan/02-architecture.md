# 02 — Architecture

## 1. Shape of the system

```text
┌──────────────────────────────┐
│  Browser (React SPA)         │
│  Vite · TS · Tailwind        │
│  TanStack Query · Router     │
└───────────────┬──────────────┘
                │ HTTPS · JSON · SSE
┌───────────────▼──────────────────────────────────────┐
│  API (Express 5 · TypeScript)                        │
│  routes → controllers → services → repositories      │
│  [auth] [rate-limit] [validation] [error] [logging]  │
└───┬───────────────┬───────────────────┬──────────────┘
    │               │                   │
┌───▼────┐   ┌──────▼──────────┐   ┌────▼──────────────┐
│ Prisma │   │  AI Service     │   │ File storage      │
│  ORM   │   │  (adapter)      │   │ (S3-compatible)   │
└───┬────┘   └──────┬──────────┘   └───────────────────┘
    │               │
┌───▼────┐   ┌──────▼──────────┐
│Postgres│   │ LLM provider(s) │
└────────┘   └─────────────────┘
```

**Hard rules**

- The browser never talks to the LLM. API keys live only on the server.
- The browser never talks to Postgres. No DB credentials in the client bundle.
- Every AI call goes through `apps/api/src/ai` — no HTTP call to an LLM anywhere else.
- User provider keys are decrypted **only** in `ai/resolve.ts`, in memory, for one request.
- Every request payload is validated by a Zod schema from `packages/shared` before it reaches a service.

## 2. Why a monorepo

The single biggest source of bugs in a split frontend/backend project is **contract drift**: the client sends `difficulty: "hard"` and the server expects `Hard`. Sharing Zod schemas removes that entire class of bug and gives us inferred TS types on both sides for free.

```
interview-trainer/
├── apps/
│   ├── api/            # Express + Prisma + AI
│   └── web/            # React SPA
├── packages/
│   ├── shared/         # zod contracts, enums, constants, pure utils
│   └── config/         # eslint, tsconfig, tailwind preset
├── docker-compose.yml  # postgres for local dev
├── pnpm-workspace.yaml
└── package.json        # root scripts: dev, build, test, lint, typecheck
```

Trade-off accepted: slightly slower CI than two repos, in exchange for atomic cross-cutting changes (one PR can change a contract and both sides at once).

## 3. Stack decisions

| Layer | Choice | Version | Why | Rejected alternative |
|---|---|---|---|---|
| Package manager | pnpm workspaces | 9.x | Fast, strict, workspace-native | npm workspaces (slower, looser hoisting) |
| API framework | Express | 5.x | README choice; v5 handles async errors natively | Fastify (good, but README says Express) |
| API language | TypeScript | 5.6+ | Non-negotiable for this codebase size | — |
| ORM | Prisma | 6.x | README choice; great DX, typed client, migrations | Drizzle (also good; Prisma wins on migrations UX) |
| DB | PostgreSQL | 16 | README choice; arrays + JSONB are used heavily | SQLite (fine for M1 but arrays/JSON support is weaker) |
| Validation | Zod | 3.x | Shared contracts client+server; README choice | Valibot (lighter, less ecosystem) |
| Auth | `jose` (JWT) + `argon2` | latest | Edge-safe JWT signing; argon2id hashing | bcrypt (weaker default), `jsonwebtoken` (CJS-ish) |
| Secret storage | `node:crypto` AES-256-GCM | built-in | User AI keys at rest; no vendor KMS needed at this scale | KMS/vault (extra dependency, no threat-model gain here) |
| LLM transport | `fetch` to the provider's HTTP API | built-in | One code path for ~300 OpenRouter models; no per-vendor SDK | Vendor SDKs (divergent behaviour, extra deps) |
| Logging | pino + pino-http | 9.x | Structured JSON logs, fast, redaction built in | winston (heavier) |
| Frontend build | Vite | 6.x | Fast, simple; no SSR requirement | Next.js (SSR not needed, adds server surface) |
| UI framework | React | 19.x | README choice | — |
| Styling | Tailwind | 4.x | README choice | — |
| Components | shadcn/ui + Radix | latest | Accessible primitives we own the code for | MUI (harder to restyle) |
| Routing | React Router | 7.x (data router) | README choice | TanStack Router (good, less familiar) |
| Server state | TanStack Query | 5.x | Caching, retries, optimistic updates — does 90% of our state work | Redux (overkill) |
| Forms | react-hook-form + `@hookform/resolvers/zod` | latest | Shared Zod schemas drive the form | Formik (slower, less typed) |
| Charts | Recharts | 2.x | Score progression, category radar | Chart.js |
| Testing | Vitest + Supertest + Testing Library + Playwright + MSW | latest | One runner for unit/integration, Playwright for E2E | Jest (slower, ESM pain) |
| CI | GitHub Actions | — | Free for public repos | — |

## 4. Backend layering

```text
route           →  declares path + middleware chain + Zod schema
controller      →  HTTP-in / HTTP-out only. No business logic. No Prisma.
service         →  business rules + orchestration (interview state machine, scoring, ownership)
repository      →  Prisma access, isolated per aggregate (interview.repo.ts, user.repo.ts)
ai/             →  prompt building, provider call, schema validation, retries
```

**Rules**

- Controllers may not import `@prisma/client` directly.
- Services may not import `express` types except for a typed `RequestContext` (userId, guestId, requestId).
- A service returns domain objects or throws a typed `AppError`; it never sets HTTP status.
- The AI layer never touches the DB. It takes a plain input object and returns a plain output object that the service persists.

**Why:** it lets us unit-test the interview state machine and the scoring with zero I/O, and swap AI providers by implementing one interface.

## 5. Request lifecycle

```text
request
  → requestId middleware (uuid, attached to logs)
  → helmet / cors
  → body parser (limit 1 MB json)
  → pino-http
  → rate limit (by ip for auth, by userId elsewhere)
  → auth middleware (optional for guest routes, required for /me, /stats, /cv)
  → zod validation (params, query, body)
  → controller
      → service
          → repository / ai
  → response
  → error middleware (typed AppError → JSON envelope; unknown → 500 + logged stack)
```

## 6. Error contract

Single envelope for everything (`04-api-spec.md` has the full list):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "details": [{ "path": "questionCount", "message": "Must be between 1 and 20" }],
    "requestId": "01J8Z..."
  }
}
```

- `AppError` subclasses: `ValidationError`, `AuthError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `AiUnavailableError`.
- Unknown errors are always `INTERNAL` with a generic message; the stack goes to logs only.
- `requestId` is echoed so a user can report "this failed" with a traceable id.

## 7. Configuration

- `apps/api/src/config/env.ts` parses `process.env` with a Zod schema at boot. **Missing/invalid var = process exits with a readable message.** No `process.env.X!` anywhere else.
- `apps/web` uses `import.meta.env` with a companion Zod schema. Only `VITE_*` vars; nothing secret.
- `.env.example` is the canonical list and is kept in sync with the schema (a test asserts the two match).

```ts
// apps/api/src/config/env.ts
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  COOKIE_DOMAIN: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().default(30_000),
  AI_MAX_RETRIES: z.coerce.number().default(2),

  // Server-owned key: guest demo mode (M3+) and local development (M1-M2).
  FALLBACK_AI_BASE_URL: z.string().url().optional(),
  FALLBACK_AI_API_KEY: z.string().optional(),
  FALLBACK_AI_MODEL: z.string().default('gpt-4.1-mini'),
  DEMO_ENABLED: z.coerce.boolean().default(false),
  DEMO_DAILY_BUDGET_USD: z.coerce.number().default(2),

  // AES-256-GCM master key for encrypting user-supplied provider keys (D-15).
  KEY_ENCRYPTION_SECRET: z.string().regex(/^[0-9a-f]{64}$/),
  CORS_ORIGIN: z.string().url(),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  ...S3_ENV,
})
```

`FALLBACK_AI_API_KEY` is optional so that `protocols/fake.ts` works in tests/CI with no key. `KEY_ENCRYPTION_SECRET` is required from M3 onward; generate with `openssl rand -hex 32`.

## 8. Local development

```bash
pnpm i
docker compose up -d          # postgres 16 on :5432
cp .env.example .env          # fill AI key
pnpm db:migrate
pnpm db:seed                  # demo user + one finished interview
pnpm dev                      # api :4000, web :5173 (proxy /api → :4000)
```

Vite proxies `/api` to the API so there is no CORS in development and cookies work on a single origin.

## 9. Deployment topology (M10, but decided now)

| Component | Target | Notes |
|---|---|---|
| Web | Vercel | Static build, `VITE_API_URL` per env |
| API | Railway or Fly.io | Docker image, 1 instance, healthcheck `/api/v1/health` |
| DB | Neon or Supabase Postgres | Connection pooling URL for serverless-ish hosts |
| Files (CVs) | Cloudflare R2 (S3 API) | Private bucket, presigned GET, 7-day retention for orphans |
| Secrets | Host env vars | Never in repo; rotate `JWT_SECRET` invalidates sessions (acceptable) |
| Logs | Host log drain | pino JSON; no PII |

Cross-site cookies in production: API and web on different domains means `SameSite=None; Secure` + explicit `CORS_ORIGIN`. Alternative that avoids the pain: serve the SPA and API from the same domain (reverse proxy on Fly). **Decision deferred to M10 (Q-04).**

## 10. Non-functional targets

- Cold API start < 3 s; warm p95 non-AI < 300 ms.
- DB queries on `Interview` list paginated with a cursor, never `OFFSET` on large sets.
- No unbounded queries: every list endpoint has a hard `take` cap.
- AI calls have a hard timeout and a retry budget; a stuck provider must never hang a request longer than `AI_TIMEOUT_MS * (retries+1)`.
- Bundle budget: web initial JS < 250 kB gzip. Voice/recording code is lazy-loaded.

## 11. What we deliberately don't build

- No SSR / no Next.js: the product is a logged-in app, not an SEO surface (except the landing page, which we render statically).
- No GraphQL: one client, one team, REST is simpler to reason about and easier to cache.
- No microservices: one API process. The AI layer is a module, not a service, until there's an actual reason.
- No message queue in v1. Evaluation is synchronous-with-streaming. If p95 AI latency becomes a UX problem, we add a job queue *then*.
