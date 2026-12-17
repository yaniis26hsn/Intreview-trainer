# M5 Dashboard — Accessibility & Colour-Blind Review

**Date:** 2026-12-17
**Scope:** `/dashboard` (KPI cards, score progression chart, category radar, weakness list, recent interviews).

## Checklist

| Requirement | Implementation | Result |
|---|---|---|
| No colour-only score encoding | Every KPI score shows a text band (`Needs work` / `Developing` / `Strong`) and a distinct symbol (`▼` / `●` / `▲`) alongside colour | Pass |
| Charts have accessible names | Progression SVG `role="img"` + `aria-label="Score progression over completed interviews"`, radar SVG `aria-label="Average score by category"`, each point has an `aria-label` with job title, score, date | Pass |
| Table view toggle for charts | "Show table view" button with `aria-expanded` on both charts; tables carry `<caption>`-equivalent `aria-label` and column headers | Pass |
| Category values readable without colour | Radar has a text list of category averages; table view repeats values in text | Pass |
| Range picker state | Buttons use `aria-pressed` and visible active styling; range reflected in URL (`?range=30d|90d|all`) | Pass |
| Links distinguishable | All inline links are underlined (`underline underline-offset-4`) and use descriptive text ("View report", "Practise this weakness") | Pass |
| Empty / single-interview states | 0 interviews: teaching empty state (no KPI zeros); 1 interview: charts explain they need ≥2 interviews | Pass |
| Colour contrast | Score bands use existing semantic tokens (`text-success`, `text-warning`, `text-destructive`) on white cards; body text `slate-900`/`slate-600` | Pass |

## Grayscale manual review

Method: rendered the dashboard with fixture data (12 interviews, 10 completed, category scores
5.2–7.5) and inspected a desaturated (grayscale) view of the page.

- Score bands remain distinguishable in grayscale because each carries a **symbol and label**
  (`▼ Needs work`, `● Developing`, `▲ Strong`) in addition to its colour.
- Progression line, radar polygon and category bars use stroke/fill plus explicit labels; no
  series relies on hue alone. The radar is supplemented by a text list and a table toggle.
- Weakness counts use text `(N×)` rather than colour-coded severity.
- Status differences in recent interviews are conveyed by text links ("View report" vs
  "Continue"), not colour alone.

No colour-only meaning depends on hue, so the dashboard passes the AC7 colour-blind check via
documented manual review (the automated alternative — a screenshot test — is not configured in
this repository; Playwright visual snapshots would need a baseline pipeline).

## Automated coverage

- `apps/web/src/lib/dashboard.test.ts` — score bands always carry label + symbol, weakest
  category → wizard type mapping, practice link generation.
- `apps/web/src/pages/DashboardPage.test.tsx` — empty states, single-interview explanation,
  tooltip + report link, range URL sync, table view toggles, 401/error handling.
