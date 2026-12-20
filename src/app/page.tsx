import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Gauge,
  Mail,
  Minus,
  MousePointerClick,
  Zap,
} from "lucide-react";
import { AnatomyStepper } from "@/components/AnatomyStepper";
import { DemoProfileLauncher } from "@/components/DemoProfileLauncher";
import { FaqAccordion } from "@/components/FaqAccordion";
import { HeroFlowDemo } from "@/components/HeroFlowDemo";
import { LandingNav, ScrollProgress } from "@/components/LandingNav";
import { Reveal } from "@/components/Reveal";
import { SalvoBrand } from "@/components/SalvoLogo";

const BEFORE_AFTER_ROWS = [
  {
    label: "Research",
    before: "15 tabs open. 2.5 hours of notes for 10 accounts.",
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
    before: "Rewrite all 10 emails by hand — 45 minutes.",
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
            <a href="#demo" className="transition-colors hover:text-ink">
              Demo accounts
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {/* Hero — above the fold on 1280×800 */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-[1180px] px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-center lg:gap-10">
            <div className="min-w-0">
            <p className="animate-fade-up flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
              <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
              Built for founder-led sales · Powered by Fireworks Nexus
            </p>
            <h1 className="animate-fade-up stagger-1 mt-5 max-w-[960px] font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink sm:text-[56px] lg:text-[62px]">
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
                Open Demo Workspace
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/app?preset=founder-services&autorun=1"
                className="group inline-flex items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-ink"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Run 10 Accounts Live (~5s)
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
            </div>
            <HeroFlowDemo />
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

        {/* Before vs After */}
        <section className="border-b border-border bg-canvas">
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
                      2.5 hrs · 15 tabs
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

        {/* Visual Product Anatomy */}
        <section id="how" className="scroll-mt-16 border-b border-border">
          <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
            <Reveal>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    Product anatomy · static preview
                  </p>
                  <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[42px]">
                    Judgment first. Evidence on click. A plan you can actually
                    send.
                  </h2>
                </div>
                <p className="max-w-xs text-xs leading-relaxed text-ink-muted">
                  Three screens from a real batch — laid out exactly as the
                  workspace renders them. Scores are summed in code, never
                  guessed by the model.
                </p>
              </div>
            </Reveal>

            <AnatomyStepper
              steps={[
                { label: "The Verdict", hint: "Who's worth Tuesday — and who to skip" },
                { label: "Click-to-Trace Evidence", hint: "Every claim traces to a live page" },
                { label: "Weekly Plan + Follow-Ups", hint: "Tuesday wave, Thursday wave, skips excluded" },
              ]}
              panels={[
              /* 1 · The Verdict */
              <article key="anatomy-1" className="card-lift flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    01 · The Verdict
                  </div>
                  <h3 className="mt-1.5 text-base font-bold tracking-tight text-ink">
                    Who&apos;s worth Tuesday — and who to skip
                  </h3>

                  <div className="mt-4 overflow-hidden rounded-lg border border-border">
                    <div className="flex items-center gap-2 bg-ink px-3 py-2 text-canvas">
                      <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
                        The Verdict · This Week&apos;s 10
                      </span>
                    </div>
                    <div className="p-3">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Worth Your Tuesday — contact these first
                      </div>
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-canvas px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-ink">
                              #1 · Applewood Fix-It
                            </div>
                            <div className="truncate font-mono text-[10px] text-ink-subtle">
                              applewoodfixit.com
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold tabular-nums text-ink">
                            84
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-canvas px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-ink">
                              #2 · Baker Brothers Plumbing
                            </div>
                            <div className="truncate font-mono text-[10px] text-ink-subtle">
                              bakerbrothersplumbing.com
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold tabular-nums text-ink">
                            79
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-600">
                        <Ban className="h-3 w-3" />
                        Skip — save your shot
                      </div>
                      <div className="mt-2 rounded-md border border-border bg-surface-subtle px-2.5 py-2">
                        <div className="text-xs font-bold text-ink">
                          roto-rooter.com
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                          National franchise chain — owner-operator offer
                          doesn&apos;t fit. No follow-ups drafted.
                        </div>
                      </div>
                    </div>
                  </div>
                </article>,

              /* 2 · Click-to-Trace Evidence */
              <article key="anatomy-2" className="card-lift flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    02 · Click-to-Trace Evidence
                  </div>
                  <h3 className="mt-1.5 text-base font-bold tracking-tight text-ink">
                    Every claim traces back to a live page
                  </h3>

                  <div className="mt-4 flex flex-1 flex-col rounded-lg border border-border bg-canvas p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Email 1 · draft
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-ink">
                      Saw your{" "}
                      <span className="rounded border border-accent-border bg-accent-soft px-1 py-0.5 font-medium text-accent">
                        online booking page
                        <span className="ml-1 align-super font-mono text-[9px]">1</span>
                      </span>{" "}
                      — if a call rolls to voicemail during a July install rush,
                      does the estimate follow-up go out automatically?
                    </p>

                    <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
                      <MousePointerClick className="h-3 w-3 text-accent" />
                      click [1] → lights up the source
                    </div>

                    <div className="mt-2 rounded-md border border-accent-border bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
                          Pricing
                        </span>
                        <span className="font-mono text-[10px] text-ink-subtle">
                          live crawl
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                        &ldquo;Book a technician online in under 60 seconds — 24/7
                        scheduling across the metro area.&rdquo;
                      </p>
                    </div>

                    <div className="mt-auto pt-3">
                      <div className="rounded-md border border-border bg-surface px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Score equation
                          </span>
                          <span className="font-mono text-[10px] text-ink-subtle">
                            summed in code
                          </span>
                        </div>
                        <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-ink">
                          84 = 26 + 22 + 20 + 16
                        </div>
                        <div className="mt-1.5 grid grid-cols-4 gap-1 font-mono text-[9px] uppercase tracking-wide text-ink-subtle">
                          <span>Segment /30</span>
                          <span>Budget /25</span>
                          <span>Timing /25</span>
                          <span>Access /20</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>,

              /* 3 · Weekly Plan + Follow-Ups */
              <article key="anatomy-3" className="card-lift flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                    03 · Weekly Plan + Follow-Ups
                  </div>
                  <h3 className="mt-1.5 text-base font-bold tracking-tight text-ink">
                    Tuesday wave, Thursday wave, skips excluded
                  </h3>

                  <div className="mt-4 space-y-2">
                    <div className="rounded-lg border border-border bg-canvas p-2.5">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        <CalendarDays className="h-3 w-3 text-accent" />
                        Today (Tuesday)
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800">
                          applewoodfixit.com
                        </span>
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800">
                          bakerbrothersplumbing.com
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-canvas p-2.5">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        Thursday Wave
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                          teamaustin.com
                        </span>
                        <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                          abacusplumbing.net
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface-subtle p-2.5">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-stone-600">
                        Skip Entirely
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-700">
                          roto-rooter.com
                        </span>
                        <span className="rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-700">
                          servpro.com
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-border bg-canvas p-2.5">
                    <div className="flex items-center gap-1.5">
                      <Mail className="h-3 w-3 text-ink-muted" />
                      <div className="inline-flex rounded-md border border-border bg-surface p-0.5 font-mono text-[10px]">
                        <span className="rounded px-1.5 py-0.5 text-ink-subtle">
                          Email 1
                        </span>
                        <span className="rounded bg-ink px-1.5 py-0.5 font-medium text-canvas">
                          Day 3
                        </span>
                        <span className="rounded px-1.5 py-0.5 text-ink-subtle">
                          Day 7
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                      &ldquo;One more detail I noticed on your careers page —
                      you&apos;re hiring two dispatchers. Text-back usually
                      removes the busiest callback window first. Worth a
                      look?&rdquo;
                    </p>
                    <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                      New signal on Day 3 · low-pressure close on Day 7 · Skip
                      rows get none
                    </p>
                  </div>
                </article>,
              ]}
            />

            <Reveal>
              <p className="mt-4 flex items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
                <Gauge className="h-3 w-3" />
                Static layout preview using real preset domains — run the
                workspace for live scores and drafts.
              </p>
            </Reveal>
          </div>
        </section>

        {/* Judge Demo Access */}
        <section id="demo" className="scroll-mt-16 border-b border-border bg-surface-subtle/60">
          <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6">
            <Reveal>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                    Judge demo access
                  </p>
                  <h2 className="mt-2 font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[42px]">
                    Enter as a demo founder — one click, zero signup.
                  </h2>
                </div>
                <p className="max-w-sm text-xs leading-relaxed text-ink-muted">
                  Each profile opens the dashboard with its own preset, default
                  offer, and local workspace. Everything stays in your browser.
                </p>
              </div>
            </Reveal>

            <Reveal delay={100}>
              <div className="mt-7">
                <DemoProfileLauncher variant="cards" />
              </div>
            </Reveal>

            <Reveal delay={160}>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  Demo sessions stay locally in your browser — no signup, no
                  database, instant reset anytime.
                </span>
                <Link
                  href="/login"
                  className="group inline-flex items-center gap-1 font-medium text-ink transition-colors hover:text-accent"
                >
                  Open full sign-in page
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
                Open the workspace as a demo founder, or run the Services preset
                live right now — no signup, no database, no sending.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
              <Link
                href="/app"
                className="group inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover"
              >
                Open Demo Workspace
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/app?preset=founder-services&autorun=1"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-canvas/30 px-5 py-3 text-sm font-bold text-canvas transition-colors hover:border-canvas"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Run 10 Accounts Live (~5s)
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
            <a href="#demo" className="transition-colors hover:text-ink">
              Demo accounts
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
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
