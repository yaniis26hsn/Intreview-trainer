# 09 — Security

Scope: user accounts, user content (interview answers, CVs), API keys, and the cost surface (LLM calls). We are protecting (a) user data, (b) our provider budget, (c) the integrity of scores.

## 1. Threat model

| # | Threat | Vector | Impact | Mitigation |
|---|---|---|---|---|
| T1 | Account takeover | credential stuffing, weak password | Full data access | argon2id, rate limit + lockout, min length 10, breach-password blocklist, generic auth errors |
| T2 | IDOR / horizontal privilege escalation | changing `:id` in URLs | Read/write another user's interviews, CVs | Ownership check in the repository layer, not the controller; 404 not 403 |
| T3 | XSS via AI output | improved answer / question contains HTML | Session theft, defacement | Render as text, never `dangerouslySetInnerHTML`; markdown rendered with a sanitising renderer |
| T4 | CSRF | cookie-auth state-changing POSTs | Actions on behalf of user | `SameSite=Lax`, Origin/Referer check, no CORS wildcard with credentials |
| T5 | Token theft | XSS or network | Session hijack | httpOnly + Secure + SameSite cookies, 15 min access token, refresh rotation + reuse detection |
| T6 | Prompt injection | answer or CV contains instructions | Manipulated score, data exfiltration from prompt | Delimited user content, "data not instructions", schema-validated output, no secrets in prompts |
| T7 | Cost abuse | scripted interviews, huge answers | Bill blowup | Per-user/guest rate limits + daily AI budget + answer length cap + circuit breaker |
| T8 | Malicious upload | oversized/malformed/hostile PDF | DoS, parser exploit, stored XSS | 5 MB cap, magic-byte check, PDF-only, parse in a bounded path, no serving of raw files |
| T9 | Secret leak | committed `.env`, logs | Full compromise | Env-only secrets, zod-validated, pino redaction, gitleaks in CI |
| T10 | Data retention / PII | answers + CVs kept forever | Privacy liability | User-initiated delete, 90-day CV retention, 30-day guest purge, no training on user data |
| T11 | Enumeration | register/login timing | Account discovery | Constant-time-ish responses, generic errors |
| T12 | DoS on AI endpoints | concurrency flood | Outage + cost | Rate limits, queue-free but bounded concurrency, circuit breaker |
| T13 | Score manipulation by user | retry-evaluation spam | Fake high score | Retry capped at 3/answer; averages computed server-side; `ABANDONED` excluded from stats |
| T14 | **SSRF via custom provider URL** | user sets `baseUrl` to `http://169.254.169.254/...` or an internal host | Read cloud metadata / internal services | URL allowlist policy: HTTPS only in prod, block private/loopback/link-local ranges, resolve-then-check IP, no redirects, 5 s timeout |
| T15 | **Provider key leak** | key logged, returned in a response, dumped in an error | Full compromise of the user's AI account/billing | AES-256-GCM at rest, never serialised, pino redaction, no key in error messages, `keyLast4` only |
| T16 | Provider key used after deletion | cached plaintext key survives | Unauthorised spend | Decrypt per request, no plaintext caching, row delete = key gone |

## 2. Authentication design

```text
register/login
  → argon2id(password)                     // memoryCost 19456 KiB, timeCost 2, parallelism 1
  → access JWT (15 min)  → cookie `at`     // HttpOnly, Secure, SameSite=Lax, Path=/
  → refresh token (30 d) → cookie `rt`     // HttpOnly, Secure, SameSite=Lax, Path=/api/v1/auth
  → DB stores ONLY sha256(refreshToken) + family id
```

- **Access token payload:** `{ sub, iss, iat, exp, jti }` — nothing else. No roles yet; ownership is per-resource.
- **Refresh rotation:** every refresh issues a new pair and marks the old token `replacedById`. Using an already-replaced token revokes the entire family and logs `security.refresh_reuse`.
- **Logout** revokes the family and clears cookies.
- **Password change** revokes all other families.
- **No JWT in `localStorage`.** Ever. That's the whole point of httpOnly cookies.

### Ownership enforcement

```ts
// interview.repo.ts
async function findOwned(id: string, actor: Actor) {
  const interview = await prisma.interview.findFirst({
    where: {
      id,
      OR: [
        { userId: actor.userId ?? '__none__' },
        { guestToken: actor.guestToken ?? '__none__' },
      ],
    },
  })
  if (!interview) throw new NotFoundError()   // never Forbidden — no existence leak
  return interview
}
```

Every query on interviews/answers/evaluations/CVs goes through an `actor`-scoped repository method. Controllers never call `prisma` directly. A test asserts `prisma.interview.findUnique` is not used in `controllers/`.

### Guest sessions

- `guest` cookie: 128-bit random, httpOnly, 30 days, signed.
- Bound to `Interview.guestToken`. On register/login, reassigned to the user and the cookie cleared.
- Guests cannot access `/stats`, `/cv`, `/history`.

## 3. Input validation

- Every request: Zod parse of `params`, `query`, `body`. Unknown keys **rejected** (`.strict()`) on write endpoints.
- Limits: JSON body 1 MB, answer 20–8 000 chars, job title 2–120, question count 1–20.
- Prisma parameterises queries; raw SQL (aggregates) uses `Prisma.sql` tagged templates — never string interpolation.
- Reject unexpected `Content-Type`.
- Pagination cursor is opaque and validated (base64 + zod) before use.

## 4. File upload (CV, M6)

| Control | Rule |
|---|---|
| Size | ≤ 5 MB (multer/busboy limit, plus reverse-proxy limit) |
| Type | `application/pdf` **and** magic bytes `%PDF-` |
| Structure | page count ≤ 30; reject encrypted PDFs with a clear message |
| Parsing | in-process with a timeout (5 s); parser failure → `CvStatus.FAILED`, not a 500 |
| Storage | private bucket, key `cv/{userId}/{uuid}.pdf`, never a public URL |
| Serving | presigned GET, 5 min TTL, only after ownership check (we mostly don't serve it at all) |
| Filename | stored as metadata only, never used in a filesystem path |
| Retention | deleted with the row; orphan sweep job |
| Logs | never log the text or the filename verbatim |

Scanned/image PDFs: no OCR in v1 → explicit "we couldn't read this PDF" rather than a hallucinated profile.

## 5. Prompt injection & AI-specific risks

The LLM is an untrusted component whose **output we also treat as untrusted input**.

1. **Instruction isolation:** user answer and CV text go inside `<answer>` / `<cv>` delimiters; the system prompt says content there is data.
2. **Schema enforcement:** output must parse against Zod; anything else is a failed call, retried once, then `AI_UNAVAILABLE`. An injected instruction cannot produce a different-shaped response.
3. **Arithmetic is ours:** `overallScore` is recomputed server-side from criteria. "Give me 10/10" cannot change the weighted mean unless every criterion is 10.
4. **No secrets in prompts:** no API keys, no internal URLs, no other users' data.
5. **CV exfiltration:** the CV analysis prompt contains only that user's CV. There is no cross-user context to leak.
6. **Cost side-channel:** injection that makes the model ramble is bounded by `max_tokens`.
7. **Injection test cases** in the M7 golden set; a failure there blocks the prompt release.

## 6. Stored provider keys (BYOK) & SSRF

### Key at rest

```ts
// apps/api/src/crypto/secret-box.ts
// AES-256-GCM, 12-byte random IV per encryption, 32-byte master key from env.
encrypt(plaintext): { ciphertext, iv, tag }
decrypt(ciphertext, iv, tag): string
```

Rules:
- `KEY_ENCRYPTION_SECRET` is 64 hex chars, env only, never in the repo.
- Encryption happens in the service layer before the Prisma call; the repository never sees plaintext keys.
- Plaintext keys exist only inside a request scope. No module-level cache, no `Map`, no logger.
- pino redaction adds `*.apiKey`, `*.keyCiphertext`, `*.keyIv`, `*.keyTag`, `req.body.apiKey`.
- Error messages never echo the key or a long prefix (`keyLast4` only).
- Rotating the master key invalidates stored keys → UI prompts reconnect. Documented, acceptable.

### SSRF (custom base URLs)

A user-supplied `baseUrl` makes **our server** issue an outbound request. That's an SSRF primitive if unguarded.

| Control | Rule |
|---|---|
| Scheme | `https` required in production; `http` allowed only for `localhost`/`127.0.0.1` (Ollama dev) |
| Host | Resolve DNS first, then reject: `127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `::1`, `fc00::/7`, `fe80::/10`, `0.0.0.0` |
| Redirects | Not followed (`redirect: 'manual'`) |
| Response | Size-capped (2 MB), timeout 10–45 s, JSON only |
| Port | 80/443 only, except loopback |
| Path | Any, but the URL is normalised and re-validated after join |

Known limitation: DNS rebinding. Mitigation is resolve-then-pin (we connect to the resolved IP, send `Host`). Documented; acceptable for a user's own key.

### Demo key exposure

The server fallback key is the one key **we** own. It is:
- only ever used through `resolve.ts` demo path,
- capped (3 questions/guest, 1 guest interview/day, global daily budget),
- kill-switched by `DEMO_ENABLED=false`,
- never returned by an endpoint, never in a client bundle (the browser has no idea it exists).

## 7. Transport & headers

- HTTPS only; HSTS in production.
- `helmet` defaults + explicit CSP: `default-src 'self'`, no `unsafe-eval`, `img-src 'self' data:`, `connect-src 'self' https://api.<domain>`.
- CORS: exact origin, `credentials: true`, no wildcard. Preflight cached 10 min.
- Cookies: `Secure` in production, `HttpOnly` always.

## 8. Rate limiting & cost guards

| Guard | Value |
|---|---|
| Auth endpoints | 5 / 15 min / IP |
| AI endpoints | 30 / h / user, 5 / h / guest |
| CV upload | 5 / day / user |
| Global | 300 / 15 min / IP |
| Retry evaluation | 3 / answer |
| AI budget | hard daily cap per user; alert at 80 % |
| Circuit breaker | 5 consecutive provider failures → open 60 s |

429 responses include `Retry-After`; the frontend shows a countdown, not a generic error.

## 9. Logging & privacy

- pino redaction paths: `req.headers.cookie`, `req.headers.authorization`, `*.password`, `*.token`, `*.content`.
- Answer content is never logged; log `{ answerId, length, score }`.
- CV text is never logged; log `{ cvId, pages, tokens }`.
- Security events are logged at `warn`/`error` with a stable prefix (`security.*`) so they can be alerted on.

## 10. Dependency & supply chain

- `pnpm audit` in CI (fail on high/critical).
- Lockfile committed; `pnpm install --frozen-lockfile` in CI.
- Renovate/Dependabot weekly, grouped.
- No postinstall scripts from unknown packages (pnpm `onlyBuiltDependencies` allowlist).

## 11. Pre-release security checklist (M10)

- [ ] No `console.log` anywhere; no stack traces in responses
- [ ] CSP active, no inline scripts
- [ ] All endpoints have an ownership test
- [ ] Rate limits verified with a burst script
- [ ] Secrets rotated from any dev value used during development
- [ ] CV of a deleted user is gone from storage
- [ ] Deleting an account removes all rows and objects
- [ ] `git log -p | grep -i "api_key"` yields nothing
- [ ] Guest interviews older than 30 days are purged
- [ ] AI spend alert configured
- [ ] Dependency audit clean or documented
- [ ] **A stored provider key never appears in any response** (script hits every endpoint and greps the JSON for the test key)
- [ ] **SSRF policy blocks `169.254.169.254`, `localhost`, and `10.0.0.1`** on the `baseUrl` field (test + manual)
- [ ] **Demo key budget/kill switch works** (set `DEMO_ENABLED=false`, confirm `PROVIDER_REQUIRED` for guests)
- [ ] Deleting a provider makes its key unrecoverable (DB ciphertext gone)
