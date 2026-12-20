"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Globe,
  Mail,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";

const CRAWL_DOMAINS = [
  "applewoodfixit.com",
  "bakerbrothersplumbing.com",
  "teamaustin.com",
  "abacusplumbing.net",
  "roto-rooter.com",
  "servpro.com",
];

const PHASES = [
  { id: "crawl", label: "Crawl", hint: "10 live sites in parallel" },
  { id: "judge", label: "Judge", hint: "Top 3 vs. Skip, with reasons" },
  { id: "draft", label: "Draft", hint: "3-touch emails, cited" },
] as const;

/**
 * Animated, static product preview for the landing hero.
 * Uses the same real preset domains and static anatomy numbers as the
 * Product Anatomy section — it never claims to be a live run.
 */
export function HeroFlowDemo() {
  const [phase, setPhase] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setPhase(2);
      return;
    }
    if (paused) return;
    const id = setInterval(() => {
      setPhase((prev) => (prev + 1) % PHASES.length);
    }, 2800);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <div
      role="group"
      aria-label="Static preview of how a Salvo batch runs: crawl, judge, draft"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="animate-fade-up stagger-3 overflow-hidden rounded-xl border border-ink/15 bg-surface shadow-[0_8px_24px_rgba(17,17,16,0.06)]"
    >
      {/* Masthead */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-ink px-3.5 py-2.5 text-canvas">
        <div className="flex items-center gap-2">
          <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
            How a batch runs
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-stone-400">
            static preview · ~5s
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play animation" : "Pause animation"}
            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-canvas/25 text-canvas/80 transition-colors hover:border-canvas hover:text-canvas"
          >
            {paused ? (
              <Play className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Pause className="h-2.5 w-2.5" />
            )}
          </button>
        </div>
      </div>

      {/* Phase tabs */}
      <div className="grid grid-cols-3 border-b border-border">
        {PHASES.map((p, idx) => {
          const active = idx === phase;
          const done = idx < phase;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPhase(idx)}
              aria-pressed={active}
              className={`relative cursor-pointer px-2.5 py-2 text-left transition-colors duration-300 ${
                active
                  ? "bg-surface"
                  : "bg-canvas text-ink-muted hover:bg-surface"
              } ${idx > 0 ? "border-l border-border" : ""}`}
            >
              <span className="flex items-center gap-1.5">
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded font-mono text-[9px] font-bold tabular-nums ${
                    active || done
                      ? "bg-ink text-canvas"
                      : "border border-border bg-surface text-ink-subtle"
                  }`}
                >
                  {done ? <Check className="h-2.5 w-2.5 text-accent" /> : idx + 1}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                    active ? "text-ink" : "text-ink-subtle"
                  }`}
                >
                  {p.label}
                </span>
              </span>
              <span className="mt-1 block truncate text-[10px] leading-snug text-ink-muted">
                {p.hint}
              </span>
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
              )}
            </button>
          );
        })}
      </div>

      {/* Phase body */}
      <div className="relative min-h-[216px] p-3.5">
        {phase === 0 && (
          <div key="crawl" className="animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                <Globe className="h-3.5 w-3.5 text-accent" />
                Crawling 10 live sites
              </span>
              <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
                3s cap per domain
              </span>
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                key={`bar-${phase}`}
                className="bar-grow h-full w-full rounded-full bg-accent"
                style={{ animationDuration: "2.4s" }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {CRAWL_DOMAINS.map((domain, idx) => (
                <span
                  key={domain}
                  className="animate-fade-up flex items-center gap-1.5 rounded-md border border-border bg-canvas px-2 py-1.5 font-mono text-[10px] text-ink-muted"
                  style={{ animationDelay: `${idx * 160}ms` }}
                >
                  <Check className="h-2.5 w-2.5 shrink-0 text-emerald-600" />
                  <span className="truncate">{domain}</span>
                </span>
              ))}
            </div>
            <p className="mt-2.5 font-mono text-[10px] text-ink-subtle">
              + 4 more from the preset · homepage + pricing / careers / services
            </p>
          </div>
        )}

        {phase === 1 && (
          <div key="judge" className="animate-fade-in">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Worth Your Tuesday — contact these 3 first
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { rank: 1, name: "Applewood Fix-It", score: 84 },
                { rank: 2, name: "Baker Brothers Plumbing", score: 79 },
              ].map((row, idx) => (
                <div
                  key={row.name}
                  className="animate-fade-up flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5"
                  style={{ animationDelay: `${idx * 120}ms` }}
                >
                  <span className="truncate text-xs font-bold text-ink">
                    #{row.rank} · {row.name}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-emerald-800">
                    {row.score}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-stone-600">
              <Ban className="h-3.5 w-3.5" />
              Skip — save your shot
            </div>
            <div
              className="animate-fade-up mt-1.5 rounded-md border border-border bg-surface-subtle px-2.5 py-1.5"
              style={{ animationDelay: "260ms" }}
            >
              <div className="text-xs font-bold text-ink">roto-rooter.com</div>
              <div className="mt-0.5 text-[10px] leading-snug text-ink-muted">
                National franchise chain — owner-operator offer doesn&apos;t fit.
                No follow-ups drafted.
              </div>
            </div>
            <p className="mt-2 font-mono text-[10px] text-ink-subtle">
              score = segment + budget + timing + access (summed in code)
            </p>
          </div>
        )}

        {phase === 2 && (
          <div key="draft" className="animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                <Mail className="h-3.5 w-3.5 text-accent" />
                Email 1 · grounded draft
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-accent">
                <Sparkles className="h-2.5 w-2.5" />
                click [1] to trace
              </span>
            </div>
            <p className="mt-2.5 rounded-md border border-border bg-canvas p-2.5 text-[13px] leading-relaxed text-ink">
              Saw your{" "}
              <span className="rounded border border-accent-border bg-accent-soft px-1 py-0.5 font-bold text-accent">
                online booking page
                <span className="ml-1 align-super font-mono text-[9px]">1</span>
              </span>{" "}
              — if a call rolls to voicemail during a July install rush, does
              the estimate follow-up go out automatically?
            </p>
            <div className="mt-2.5 flex items-center gap-1.5">
              {["Email 1", "Day 3", "Day 7"].map((touch, idx) => (
                <span
                  key={touch}
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    idx === 0
                      ? "border-ink bg-ink text-canvas"
                      : "border-border bg-surface text-ink-muted"
                  }`}
                >
                  {touch}
                </span>
              ))}
              <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-ink-subtle">
                ready to copy
                <ArrowRight className="h-3 w-3" />
              </span>
            </div>
            <p className="mt-2.5 font-mono text-[10px] text-ink-subtle">
              Skips get zero follow-ups · every claim cites a live page
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
