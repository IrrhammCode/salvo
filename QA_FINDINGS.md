# QA_FINDINGS.md — Salvo Adversarial Red-Team Log

Screens reviewed (real headless Chromium captures in `.qa-screenshots/t10-*` at `1280×800` and `375×812`):
`/`, `/login`, `/app` Dashboard (empty + populated), Researcher (cold + results), Weekly Plan (board + inspector drawer open), Demo Profile.

Review lenses: (a) tired Startup Track judge, (b) non-technical solo founder, (c) Linear/Stripe design director.

Re-verified after fixes: fresh `.qa-screenshots/t10-*` captures at 1280×800 and 375×812 (0 overflow, 0 console errors), `pnpm typecheck && pnpm build && pnpm test` (11/11) and `pnpm test:e2e` (11/11) all pass.

---

## Pass #1 — Design Director + Solo Founder Critique (T10)

### High

- **H1 — Telemetry HUD loses scannability at the "aha" moment (Researcher results, 1280 + 375).**
  - `Research Compression` broke mid-equation (`2.5 hrs →` on line 1, `4.8s` on line 2) at 1280, and `This Week's Cut` stacked `3 / worth / Tuesday` across three lines at 375 because the flex row was squeezed in a 2-column grid.
  - **Resolution (fixed):** Compression readout now uses a responsive `text-lg sm:text-xl` with `sm:whitespace-nowrap`; Cut card uses compact non-breaking stat pairs (`3 worth Tue · 5 skip · 2 consider`), adds the previously missing `consider` count, and wraps cleanly as pairs on mobile.

- **H2 — "This Week's Cut" counts did not add up to 10 (Researcher results).**
  - Showed `3 worth Tuesday · 5 skip` on a 10-account batch while silently omitting 2 `consider` accounts, which reads like a counting bug to a founder.
  - **Resolution (fixed):** Added a `consider` stat (amber) whenever `considerCount > 0`, and the helper line now reads *"Judgment over volume — contact first, consider later, skip the rest."*

### Medium

- **M1 — Cold Researcher offer textarea clipped the pre-filled preset offer mid-line (1280).**
  - `rows={2}` cut the preset offer after *"…so owner-"* at the bottom edge, making the pre-filled copy look broken on first impression. Label also promised "1–2 lines" while presets are longer.
  - **Resolution (fixed):** Textarea now `rows={3}` and the label reads `What You Sell` — the full preset offer is visible without scrolling.

- **M2 — Sidebar active-profile role truncated to "Solo Services Found…" (all `/app` tabs, desktop).**
  - The role line clipped under the chevron on the 236px sidebar.
  - **Resolution (fixed):** Sidebar pill now shows the short role (`Services Founder` / `SaaS Founder`) with the full role preserved in the `title` tooltip; no ellipsis clipping.

- **M3 — Cold Researcher preset cards wrapped "Run 10 live" into two lines on 375px.**
  - Preset tag and the run affordance both wrapped unpredictably in the narrow card header.
  - **Resolution (fixed):** Run affordance is `shrink-0 whitespace-nowrap`; the preset tag wraps cleanly on its own with `leading-snug`.

- **M4 — Landing proof strip used jargon ("SSRF-guarded") for a non-technical solo founder.**
  - Real architecture proof is good, but "SSRF-guarded" is developer-speak on the first screen; it belongs in the workspace/docs, not the founder-facing proof cell.
  - **Resolution (fixed):** Proof cell now reads *"crawled in parallel (3s cap per domain)"*; the SSRF guard remains documented in `docs/architecture.md` and enforced in `src/lib/domains.ts`.

### Low (noted, accepted as-is)

- **L1 — Mobile landing header hides `How it works` / `Demo accounts` links** (only `Sign in` + vermilion `Open Demo App →` remain). Acceptable progressive disclosure at 375px; both sections remain reachable by scrolling.
- **L2 — Weekly Plan header actions wrap to two rows at 375px** (`Copy Qualified` + summary pill on line 1, `Export CSV (No Skips)` on line 2). Still fully readable, thumb-sized, zero overflow.
- **L3 — Demo Profile "Fireworks Nexus status & speed test" sits below the fold at 1280×800.** Intentional order (profile switch → defaults → diagnostics); reachable with one scroll.
- **L4 — Login profile card's `Active now` badge wraps below the name on 375px.** Clean two-line rhythm, no clipping.
- **L5 — Sidebar "Recent batches" shows identical `Services · HVAC` labels when two batches share a preset.** Dates disambiguate; full offer is in the hover `title` and on the Dashboard table.

---

## Pass #2 — Edge Cases & State Resilience (T11)

_Pending._
