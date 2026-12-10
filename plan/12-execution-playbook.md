# 12 — Execution Playbook (agent-driven)

**Reality of this project:** the chief decides and reviews, a coding agent writes most of the code, the senior (me) sets architecture and reviews. This document exists so that an agent with *no memory of this conversation* can pick up a unit of work and finish it correctly.

That changes what a good plan looks like: estimates matter less than **unambiguous, self-contained work packets** and **machine-checkable done-ness**.

---

## 1. Roles

| Role | Does | Does not |
|---|---|---|
| **Chief** | priorities, sign-off on `10-decisions-and-risks.md`, UX review, manual QA, merge approval | write implementation code |
| **Senior (this plan)** | architecture, contracts, packet authoring, PR review, prompt/rubric quality | grind boilerplate |
| **Coding agent** | implementation, tests, migrations, docs, running verification | change scope, change contracts, add dependencies unasked |

---

## 2. The work packet

One packet = one PR = one branch = ≤ 400 changed lines. A milestone is a list of packets.

```md
### Packet M3-P4 — Provider config CRUD (no UI)

Goal: expose /providers endpoints with encrypted key storage.

Files to create:
- apps/api/src/controllers/provider.controller.ts
- apps/api/src/services/provider.service.ts
- apps/api/src/repositories/provider.repo.ts
- apps/api/src/crypto/secret-box.ts        (AES-256-GCM encrypt/decrypt)
- apps/api/tests/provider.spec.ts

Files to modify:
- apps/api/src/routes/provider.routes.ts
- apps/api/src/app.ts                     (mount route)
- packages/shared/src/schemas/provider.ts (add createProviderSchema)
- prisma/schema.prisma                    (ProviderConfig model — already specified in 03)

Contract (authoritative — do not improvise):
  POST /providers  body: { preset, label, apiKey, model, baseUrl?, makeDefault? }
  → 201 { provider: { id, preset, label, model, keyLast4, isDefault, lastTestOk: null } }
  Errors: VALIDATION_ERROR 400, PROVIDER_KEY_INVALID 400 (upstream 401),
          PROVIDER_UNREACHABLE 502, UNAUTHORIZED 401

Rules:
- Never return apiKey/keyCiphertext in any response. Ever.
- keyLast4 only.
- One default per user (unenforce default on write).

Verify:
  pnpm typecheck && pnpm lint && pnpm test -- provider
  pnpm test -- provider.spec.ts   (must include: create, list masks key, delete, invalid key)

Out of scope:
- UI (that's M3-P5)
- the /test endpoint (M3-P6)
- rate limiting (M3-P7)

Acceptance (from 07-milestones §M3):
  - create → DB row has ciphertext != plaintext, no plaintext anywhere in logs
  - list returns keyLast4 = last 4 chars only
  - deleting removes the row
```

**Packet rules**
1. Every packet names exact file paths. An agent should never have to guess where code goes.
2. Every packet restates the contract inline, even if it's also in `04-api-spec.md`. Duplication here is intentional: the agent may be given only the packet.
3. Every packet has a `Verify` block with runnable commands.
4. Every packet has an `Out of scope` block. Most agent mistakes are scope creep.
5. If a packet needs a decision not already in the plan, **it stops and asks the chief** — it does not invent one.

---

## 3. The loop

```text
chief: "do M3-P4"
  │
  ▼
agent: read packet → read the 2 linked plan sections → implement
  │
  ├─ run `pnpm verify`
  ├─ run packet-specific tests
  ├─ self-review against 08 §6 (DoD)
  │
  ▼
agent: opens PR "feat(api): provider config CRUD [M3-P4]"
  │      description: what/why/how-to-test + screenshot if UI
  │
  ▼
senior: review (08 §12 checklist)
  │
  ├─ changes requested → agent fixes
  ▼
chief: UX check (if UI) → merge
  │
  ▼
agent: update 00-README status board if the milestone is now complete
```

### `pnpm verify` (one command, defined at M0)

```json
"scripts": {
  "verify": "pnpm typecheck && pnpm lint && pnpm test && pnpm build",
  "typecheck": "pnpm -r typecheck",
  "lint": "eslint . --max-warnings 0",
  "test": "vitest run"
}
```

Agents must not report "done" without a green `pnpm verify` and the packet's own tests.

---

## 4. Context budget for the agent

Give the agent **the packet plus at most three files**:
1. `07-milestones.md` (the milestone section only)
2. the one contract doc it needs (`03`, `04`, `05`, `06`, or `09`)
3. `08-engineering-standards.md`

Do **not** paste the whole plan. The plan is the reference library; the packet is the instruction.

---

## 5. Guardrails (things that must never happen)

| Never | Why |
|---|---|
| Change a shared Zod contract without updating both consumers | The whole point of `packages/shared` |
| Add a dependency without saying so in the PR | Supply-chain and bundle control |
| Edit an applied migration | Breaks every existing database |
| Return/log/commit a user API key | Security incident |
| Silently change a score formula | Undermines every historical comparison |
| Implement two milestones in one PR | Unreviewable, unrevertable |
| Skip the `Verify` block | "It compiles" is not done |
| Invent a product decision | It must be in `10-decisions-and-risks.md` |

---

## 6. Milestone kickoff prompt (template)

Use this when starting a milestone with a fresh agent session:

```text
You are implementing milestone M3 of the Interview Trainer project.

Read, in this order:
1. plan/07-milestones.md — section "M3 — V0.3 Accounts & Persistence"
2. plan/03-data-model.md — §3 Prisma schema, §5 JSON shapes
3. plan/04-api-spec.md — §2 Auth, §3 Interviews
4. plan/09-security.md — §2 Authentication design, §6 Stored provider keys
5. plan/08-engineering-standards.md — §4 testing, §6 DoD

Constraints:
- TypeScript strict; no any; no new dependencies without flagging them.
- Every endpoint needs a success test + an ownership/validation failure test.
- Do not implement anything from M4+.
- Do not modify the plan files; report contradictions instead.

Deliverable: the packet list below, one PR per packet, in order.

Packets:
  M3-P1  RefreshToken model + argon2 helpers
  M3-P2  /auth/register|login|logout|refresh|me
  M3-P3  guest claim on register/login
  M3-P4  provider config CRUD (encrypted keys)
  M3-P5  provider settings UI
  M3-P6  provider test-connection endpoint + UI
  M3-P7  rate limiting middleware
  M3-P8  history page + pagination
  M3-P9  account settings (name, password, delete)
  M3-P10 nightly sweep (abandoned interviews, expired guests)

Start with M3-P1. Run `pnpm verify` before reporting back.
```

---

## 7. Review gates the agent cannot self-approve

- **UX copy** on the provider-setup and demo-gate screens (chief, because it's product surface).
- **Prompt/rubric changes** (senior, because it's the product's core value).
- **Schema/migration** (senior, because it's the hardest to undo).
- **Security-sensitive code** (senior, by definition).

---

## 8. When the agent gets stuck

Three allowed moves, in order:
1. Re-read the packet's `Contract` block — the answer is usually there.
2. Re-read the linked plan section.
3. Stop and ask the chief, with: what was attempted, the exact error, and the two options considered.

**Not allowed:** "I'll make a reasonable assumption and continue" on an architectural question. That's how plans rot.
