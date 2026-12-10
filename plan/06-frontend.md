# 06 — Frontend

## 1. Stack (decided in `02-architecture.md`)

Vite · React 19 · TypeScript · Tailwind 4 · React Router 7 · TanStack Query 5 · react-hook-form + Zod · shadcn/ui (Radix) · Recharts · lucide-react.

## 2. Routes

| Path | Screen | Auth | Milestone |
|---|---|---|---|
| `/` | Landing: value prop, "Start practising" CTA, sample feedback | public | M0 (shell) / M1 |
| `/interview/new` | Setup wizard: job, level, type, difficulty, count | public (guest) | M1 / full options M4 |
| `/interview/:id` | Live interview: question, answer box, inline evaluation | owner (user or guest) | M1 / eval M2 |
| `/interview/:id/report` | End-of-interview report | owner | M2 |
| `/history` | Past interviews list, filter by type/status | user | M3 |
| `/dashboard` | Progress: totals, radar by category, line chart, weaknesses | user | M5 |
| `/cv` | Upload + parsed profile preview | user | M6 |
| `/train` | Personalised training plan | user | M9 |
| `/auth/login`, `/auth/register` | Auth forms | public | M3 |
| `/settings` | Profile, delete account/CV, voice preferences | user | M3 / M8 |
| `/providers` | Connected AI providers, default badge, test, delete | user | M3 |
| `/providers/new` | Preset picker → key → model → **Test** → save | user | M3 |
| `*` | 404 with "start a new interview" | public | M0 |

Route guards: `RequireUser` (redirects to `/auth/login?next=`), `RequireInterviewOwner` (fetches the interview; 404 page if not owner — not "forbidden", to avoid leaking existence).

## 3. State strategy

| State | Mechanism | Rationale |
|---|---|---|
| Server data (interviews, evaluations, stats, CVs) | TanStack Query | Caching, retry, background refetch, optimistic updates |
| Auth session | `/auth/me` query + context | Single source of truth; cookies are httpOnly so JS can't read them |
| Interview draft answer | `localStorage` keyed by `interviewId:questionId` | Survives refresh/crash mid-answer |
| Transient UI (modals, wizard step) | `useState` / `useReducer` | Local by nature |
| Voice recording state | `useReducer` inside `voice/` feature | Complex but isolated; lazy-loaded |
| Global app prefs (theme, voice on/off) | tiny `zustand` store persisted to `localStorage` | Avoid prop-drilling for 3 values |

Rules:
- **No Redux.** No global store for server data.
- Mutations use `useMutation` with explicit `onSuccess` cache writes; never manual `refetch()` after a mutation if we know the new data.
- Interview answers are **optimistic**: the question/answer appear immediately; the evaluation shows a skeleton for its slot. On failure, the answer stays and an inline "retry evaluation" appears.

## 4. Feature-folder layout

```
apps/web/src/
├── app/
│   ├── router.tsx
│   ├── providers.tsx        # QueryClient, ThemeProvider, Toaster
│   └── layout/ (AppShell, Header, Footer, ErrorBoundary)
├── pages/
│   ├── LandingPage.tsx
│   ├── interview/ (NewInterviewPage, InterviewPage, ReportPage)
│   ├── history/HistoryPage.tsx
│   ├── dashboard/DashboardPage.tsx
│   ├── cv/CvPage.tsx
│   ├── auth/ (LoginPage, RegisterPage)
│   └── settings/SettingsPage.tsx
├── features/
│   ├── interview/
│   │   ├── api.ts            # query/mutation hooks
│   │   ├── components/ (QuestionCard, AnswerEditor, InterviewProgress, ...)
│   │   └── hooks/ (useInterview, useSubmitAnswer, useDraftAnswer)
│   ├── evaluation/
│   │   ├── api.ts
│   │   └── components/ (ScoreRing, CriteriaBars, StrengthsWeaknesses, ImprovedAnswer, EvaluationSkeleton)
│   ├── stats/ (charts, KpiCards, WeaknessList)
│   ├── cv/
│   └── voice/                # lazy-loaded from M8
├── components/ui/            # shadcn-generated primitives (owned, editable)
├── lib/ (apiClient.ts, queryClient.ts, format.ts, storage.ts)
└── styles/globals.css
```

## 5. Component inventory (build order follows milestones)

**Shell (M0):** AppShell, Header with auth state, PageContainer, ErrorBoundary, Toast.
**Interview (M1):** SetupWizard (3 steps), QuestionCard (order/total, category chip, difficulty chip), AnswerEditor (textarea + char count + autosave + ⌘/Ctrl+Enter submit), InterviewProgress (dots/bar), TypingIndicator.
**Evaluation (M2):** ScoreRing (0–10, color band), CriteriaBars (6 rows), StrengthsList, WeaknessesList, SuggestionsList, ImprovedAnswer (collapsible, copy button), EvaluationSkeleton.
**Report (M2):** OverallScoreHero, PerQuestionTable, CategoryRadar, RecommendationsList, CTA "practise weakest area".
**Auth (M3):** LoginForm, RegisterForm, RequireUser, GuestBanner ("create an account to keep this interview").
**Providers / BYOK (M3):** PresetPicker (7 cards with logo + one-line "what it costs"), KeyField (password-type with reveal, paste-friendly, never echoed back), ModelField (dropdown from `/providers/:id/models`, free text fallback), TestConnectionButton (idle → testing → ✓ 412 ms / ✗ specific reason), CostHint ("a 10-question interview ≈ $0.03 on this model"), ProviderCard, DefaultBadge, DeleteProviderDialog ("interviews using it stay readable").
**Demo gate (M3):** `DemoGate` — shown after the 3rd demo question, and inline at `POST /interviews` when `PROVIDER_REQUIRED`. Contains: what they just got, what full interviews unlock, the 4 preset buttons, the Ollama "free & private" card, and the signup form in the same view (no separate page navigation — every navigation is a drop-off).
**History (M3):** InterviewListItem, StatusBadge, ScorePill, EmptyState, CursorPagination.
**Dashboard (M5):** KpiCards, ScoreProgressionChart (line), CategoryRadar, WeaknessList, RangePicker.
**CV (M6):** Dropzone (drag/drop + keyboard), UploadProgress, CvProfilePreview (editable chips), DeleteConfirm.
**Voice (M8):** MicButton, RecordingWaveform, TranscriptEditor, TtsControls.

## 6. Design system

- **Tokens** (Tailwind theme): neutral greys for surfaces, one accent (indigo), semantic `success/warning/danger` used *only* for scores and status.
- **Score colours** must be colour-blind safe and paired with a number: 0–4 danger, 5–6 warning, 7–8 accent, 9–10 success.
- **Typography:** system UI stack for the app; 1.125 rem line-height 1.6 for reading answers; monospace only for code in improved answers.
- **Spacing:** 4 px scale; max content width 72 ch for prose surfaces (questions, evaluations).
- **Dark mode:** supported from M0 via `class` strategy; not an afterthought because the interview screen is used at night.
- **Motion:** 150 ms ease-out for reveals; evaluation sections stagger 40 ms. No confetti, no bouncing.

## 7. UX rules that are not negotiable

1. **One question on screen.** Scrolling to a new question is acceptable; showing two at once is not.
2. **Answer autosaves every 800 ms** (debounced) and is restored on reload with a subtle "draft restored" note.
3. **Submit is explicit.** `Ctrl/⌘+Enter`. No auto-submit on blur — answers are user property.
4. **Evaluation is skippable.** A "skip evaluation, next question" appears only after 8 s of waiting.
5. **Never block the next question on a failed evaluation.** Answer saved → next question generated → evaluation retried in background.
6. **Empty states teach.** History empty → "Your first interview takes 4 minutes. Start one." Not "No data".
7. **Error copy is actionable.** "We couldn't score that answer. Your text is safe. Retry." with a Retry button.
8. **Mobile-first.** The interview screen is a phone use case (commuting practice). Answer editor is `100dvh`-aware.
9. **Accessibility:** keyboard-only path through the whole interview; `aria-live="polite"` on evaluation arrival; focus moves to the question heading on next question; AA contrast on all score colours.
10. **No layout shift when evaluation loads** — reserve space with skeletons of the final height.
11. **Provider errors name the cause.** "Your provider rejected this key" ≠ "Couldn't reach api.openai.com" ≠ "That model isn't available". A user must be able to fix it without reading docs.
12. **Never ask for an API key twice.** If a key is stored, the field shows `sk-or-••••7f2a` and a "Replace" action — never an empty input that looks like it was lost.
13. **The demo gate is product, not an error.** It appears once, at the natural end of the demo, with the value they just received restated in one line.

## 8. API client

```ts
// lib/apiClient.ts
const BASE = import.meta.env.VITE_API_URL ?? '/api/v1'

export class ApiError extends Error {
  constructor(public code: string, message: string, public details?: unknown, public status?: number) { super(message) }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',           // cookies, always
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!res.ok) throw toApiError(await res.json().catch(() => null), res.status)
  return res.status === 204 ? (undefined as T) : res.json()
}
```

- Response types come from `packages/shared` (`z.infer` of the same schemas the server uses).
- No token handling in JS at all — cookies are httpOnly.
- 401 handling in the QueryClient's global `onError`: clear the session query and redirect to login **once** (guard against loops).

## 9. Bundle & performance

- Route-level `React.lazy` for every page except landing and interview.
- `voice/`, CV parser preview, and Recharts are separate chunks.
- TanStack Query `staleTime`: 30 s for interview detail, 5 min for stats, `Infinity` for `/meta/config`.
- Images: none required; use SVG/CSS. No icon font.
- Target: LCP < 2 s on 4G, initial JS < 250 kB gzip.

## 10. Forms

Every form uses one Zod schema that is also the API contract:

```ts
export const createInterviewSchema = z.object({
  jobTitle: z.string().trim().min(2).max(120),
  experienceLevel: z.enum(['STUDENT','JUNIOR','MID','SENIOR','LEAD']),
  interviewType: z.enum(['HR','BEHAVIORAL','TECHNICAL','SITUATIONAL','GENERAL']),
  difficulty: z.enum(['EASY','MEDIUM','HARD']),
  questionCount: z.coerce.number().int().min(1).max(20),
})
```

The wizard validates each step against a slice of this schema, so the client can never send something the server rejects (except for genuinely stale clients).

## 11. Frontend testing

- **Unit:** pure formatting (score colour band, weakness normalisation), `useDraftAnswer` persistence.
- **Component:** AnswerEditor (autosave, submit shortcut, restore), CriteriaBars (renders 6/5 rows depending on `technicalAccuracy`), SetupWizard validation.
- **Integration (MSW):** full interview flow happy path + AI failure path (answer preserved, retry works).
- **E2E (Playwright):** guest interview → 3 answers → report; register → history shows the claimed interview; login → dashboard renders charts.
