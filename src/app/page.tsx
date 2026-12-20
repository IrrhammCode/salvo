import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Minus, Zap } from "lucide-react";
import { FaqAccordion } from "@/components/FaqAccordion";
import { LandingNav, ScrollProgress } from "@/components/LandingNav";
import { Reveal } from "@/components/Reveal";
import { SalvoBrand } from "@/components/SalvoLogo";

const BEFORE_AFTER_ROWS = [
  {
    label: "Research",
    before: "15 tabs open. Notes scattered across spreadsheets.",
    after: "~5s live crawl of 10 sites — parallel, 3s cap per domain.",
  },
  {
    label: "Judgment",
    before: "Everything looks like a lead. No clear first call.",
    after: "Top 3 Worth Your Tuesday. The rest Skip — with the reason.",
  },
  {
    label: "Proof",
    before: "Generic hooks you hope will land.",
    after: "Click any claim to trace it to the live page.",
  },
  {
    label: "Follow-ups",
    before: "Day 3 and Day 7 slip past a busy week.",
    after: "3-touch sequence drafted upfront. Skips get none.",
  },
  {
    label: "New angle",
    before: "Rewrite all 10 emails by hand.",
    after: "~2s whole-batch re-angle. Zero re-crawl.",
  },
];

const PROOF_POINTS = [
  {
    value: "10 live sites",
    label: "crawled in parallel (3s cap per domain)",
  },
  {
    value: "~5s full batch",
    label: "streamed on Fireworks Nexus Ultra-fast SSE",
  },
  {
    value: "~2s re-angle",
    label: "whole-batch rewrite with zero re-crawl",
  },
  {
    value: "4-part score",
    label: "summed in code: 30 + 25 + 25 + 20",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Slim Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas">
        <div className="relative mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
          <SalvoBrand href="/" size="md" />
          <ScrollProgress />
          <LandingNav />
        </div>
        {/* Mobile secondary nav — keeps section links reachable at 375px */}
        <div className="border-t border-border bg-surface md:hidden">
          <div className="mx-auto flex max-w-[1180px] items-center justify-center gap-6 px-4 py-2 text-[11px] font-semibold text-ink-muted sm:px-6">
            <a href="#how" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
            <Link href="/app" className="transition-colors hover:text-ink">
              Workspace
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {/* Hero — above the fold on 1280×800 */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-[1180px] px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14">
            <p className="animate-fade-up flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
              <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
              Built for founder-led sales · Powered by Fireworks Nexus
            </p>
            <h1 className="animate-fade-up stagger-1 mt-5 max-w-[960px] font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink sm:text-[62px] lg:text-[76px]">
              You don&apos;t need 500 leads. You need the{" "}
              <span className="text-accent">right 10</span> this week.
            </h1>
            <p className="animate-fade-up stagger-2 mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-muted sm:text-[17px]">
              Salvo is the outbound researcher for founders who sell it themselves —
              judged, grounded in live site evidence, and drafted with Day-3/Day-7
              follow-ups in ~5 seconds. No Clay budget, no SDR.
            </p>

            <div className="animate-fade-up stagger-3 mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Link
                href="/app"
                className="group inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/app?setup=1"
                className="group inline-flex items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-ink"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Fill Setup Form (~5s)
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          {/* Honest Proof Strip — real architecture facts only */}
          <div className="border-t border-border bg-surface">
            <div className="mx-auto grid max-w-[1180px] grid-cols-2 divide-border px-4 sm:px-6 lg:grid-cols-4 lg:divide-x">
              {PROOF_POINTS.map((point, idx) => (
                <div
                  key={point.value}
                  className={`animate-fade-up stagger-${idx + 2} border-border py-4 pr-4 odd:border-r odd:pr-4 lg:border-r-0 lg:border-l-0 lg:px-5 lg:first:pl-0 lg:last:pr-0 [&:nth-child(-n+2)]:border-b lg:[&:nth-child(-n+2)]:border-b-0`}
                >
                  <div className="font-mono text-[13px] font-bold tabular-nums text-ink">
                    {point.value}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                    {point.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Before vs After (also the "How it works" anchor) */}
        <section id="how" className="scroll-mt-16 border-b border-border bg-canvas">
          <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
            <Reveal>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    Before / After
                  </p>
                  <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[42px]">
                    Tuesday morning, before and after Salvo.
                  </h2>
                </div>
                <p className="max-w-xs text-xs leading-relaxed text-ink-muted sm:text-right">
                  Same 10 accounts. The difference is judgment and the time it
                  costs you to get it.
                </p>
              </div>
            </Reveal>

            <div className="mt-8 grid gap-3 lg:grid-cols-2 lg:gap-4">
              {/* Before */}
              <Reveal delay={80}>
                <article className="card-lift h-full rounded-xl border border-border bg-surface-subtle/60 p-5">
                  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                        The old way
                      </div>
                      <h3 className="mt-1 text-base font-bold tracking-tight text-ink-muted">
                        Fifteen tabs, no clear first call.
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-subtle">
                      Manual research
                    </span>
                  </div>
                  <ul className="mt-1 divide-y divide-border">
                    {BEFORE_AFTER_ROWS.map((row) => (
                      <li key={row.label} className="flex items-start gap-3 py-3">
                        <Minus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            {row.label}
                          </div>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">
                            {row.before}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>

              {/* After */}
              <Reveal delay={160}>
                <article className="card-lift h-full rounded-xl border border-border-strong bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
                  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                        With Salvo
                      </div>
                      <h3 className="mt-1 text-base font-bold tracking-tight text-ink">
                        Ten accounts, ranked and drafted.
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-ink">
                      ~5s · 10 judged
                    </span>
                  </div>
                  <ul className="mt-1 divide-y divide-border">
                    {BEFORE_AFTER_ROWS.map((row) => (
                      <li key={row.label} className="flex items-start gap-3 py-3">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-accent-soft">
                          <Check className="h-3 w-3 text-accent" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            {row.label}
                          </div>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-ink">
                            {row.after}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            </div>
          </div>
        </section>


        {/* Who it's for — honest scope, no hype */}
        <section className="border-b border-border bg-canvas">
          <div className="mx-auto max-w-[1180px] px-4 py-14 sm:px-6">
            <Reveal>
              <div className="grid gap-3 md:grid-cols-3">
                <article className="card-lift rounded-xl border border-ink bg-ink p-5 text-canvas">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                    Built for
                  </p>
                  <h3 className="mt-2 text-lg font-bold tracking-tight text-canvas">
                    Solo founders &amp; 2–3 person teams doing founder-led sales
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-canvas/70">
                    You sell it yourself, your week fits about 10 real
                    conversations, and you&apos;d rather send three sharp emails
                    than blast a list.
                  </p>
                </article>
                <article className="card-lift rounded-xl border border-border bg-surface p-5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    Not built for
                  </p>
                  <h3 className="mt-2 text-lg font-bold tracking-tight text-ink">
                    Spam blasts, invented metrics, or auto-sending
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    Salvo never invents metrics, never sends email, and never
                    syncs a CRM. Skips get zero follow-ups on purpose.
                  </p>
                </article>
                <article className="card-lift rounded-xl border border-border bg-surface p-5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                    Every line is checkable
                  </p>
                  <h3 className="mt-2 text-lg font-bold tracking-tight text-ink">
                    Evidence on click, score summed in code
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    Each claim links to the crawled page it came from, and the
                    4-part score is arithmetic you can audit — not a model
                    guess.
                  </p>
                </article>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Open workspace */}
        <section id="demo" className="scroll-mt-16 border-b border-border bg-surface-subtle/60">
          <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
            <Reveal>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                    Your workspace
                  </p>
                  <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[42px]">
                    Open your workspace — no login, no sample data.
                  </h2>
                </div>
                <p className="max-w-sm text-xs text-xs leading-relaxed text-ink-muted">
                  Fill four fields (offer, buyer, 10 domains, angle) and run them
                  live. Everything you save stays in your browser.
                </p>
              </div>
            </Reveal>

            <Reveal delay={100}>
              <div className="mt-7 rounded-xl border border-ink bg-ink p-5 text-canvas sm:p-6">
                <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                      Local workspace · zero setup
                    </div>
                    <h3 className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] text-canvas">
                      Bring your own 10 accounts.
                    </h3>
                    <p className="mt-2 max-w-xl text-xs leading-relaxed text-canvas/70">
                      Salvo starts empty: you enter what you sell, who you sell to,
                      and the 10 domains you want researched. Drafts, weekly plan,
                      and Contacted / Replied marks stay in this browser only.
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
                    <Link
                      href="/app?setup=1"
                      className="group inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover"
                    >
                      Fill setup form
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Link>
                    <Link
                      href="/app"
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-canvas/30 px-5 py-3 text-sm font-bold text-canvas transition-colors hover:border-canvas"
                    >
                      Open workspace
                    </Link>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal delay={140}>
              <figure className="mt-4 overflow-hidden rounded-xl border border-border bg-surface shadow-[0_8px_24px_rgba(17,17,16,0.06)]">
                <img
                  src="/workspace-setup.png"
                  alt="Salvo workspace: the full node canvas with the empty batch setup form open"
                  width={1280}
                  height={800}
                  loading="lazy"
                  className="h-auto w-full"
                />
                <figcaption className="border-t border-border px-4 py-2 font-mono text-[10px] text-ink-subtle">
                  Real screenshot of the workspace — clean canvas, setup form open, no sample data.
                </figcaption>
              </figure>
            </Reveal>

            <Reveal delay={160}>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  Everything stays locally in your browser — no signup, no database,
                  reset anytime from the canvas toolbar.
                </span>
                <Link
                  href="/login"
                  className="group inline-flex items-center gap-1 font-medium text-ink transition-colors hover:text-accent"
                >
                  Open sign-in page
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </Reveal>
          </div>
        </section>

        {/* FAQ — honest answers, no hype */}
        <section id="faq" className="scroll-mt-16 border-b border-border bg-canvas">
          <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
            <Reveal>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    Straight answers
                  </p>
                  <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[42px]">
                    What Salvo does — and what it deliberately doesn&apos;t.
                  </h2>
                </div>
                <p className="max-w-xs text-xs leading-relaxed text-ink-muted sm:text-right">
                  No pricing tiers, no fine print. Four questions founders ask
                  before their first batch.
                </p>
              </div>
            </Reveal>
            <Reveal delay={80}>
              <FaqAccordion />
            </Reveal>
          </div>
        </section>

        {/* Closing CTA band */}
        <section className="border-b border-border bg-ink text-canvas">
          <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                Your Tuesday starts here
              </p>
              <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.0] tracking-[-0.03em] text-canvas sm:text-[42px]">
                Ten accounts. One verdict. About five seconds.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-canvas/70">
                Open your workspace, fill the setup form with your own offer and 10
                domains, and run them live — no signup, no database, no sending.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
              <Link
                href="/app"
                className="group inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/app?setup=1"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-canvas/30 px-5 py-3 text-sm font-bold text-canvas transition-colors hover:border-canvas"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Fill Setup Form (~5s)
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-canvas py-6">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <SalvoBrand size="sm" />
            <span className="hidden text-xs text-ink-subtle sm:inline">
              — the outbound researcher for founders who sell it themselves.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-subtle">
            <a href="#how" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
            <Link href="/app" className="transition-colors hover:text-ink">
              Workspace
            </Link>
            <Link href="/login" className="transition-colors hover:text-ink">
              Sign in
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-bold text-ink-muted">
              <Zap className="h-3 w-3 fill-accent text-accent" />
              Built with Nexus / Fireworks Ultra-fast
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
