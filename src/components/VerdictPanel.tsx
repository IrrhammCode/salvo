"use client";

import { ArrowUpRight, Ban, CheckCircle2, History, Loader2, Trash2 } from "lucide-react";
import type { AngleMemorySummary } from "@/lib/angle-memory";
import { getAngleOption } from "@/lib/prompts";
import type { BatchVerdict } from "@/lib/types";

interface VerdictPanelProps {
  verdict: BatchVerdict | null;
  loading: boolean;
  totalRows: number;
  selectedDomain?: string;
  memorySummary: AngleMemorySummary;
  onSelectDomain: (domain: string) => void;
  onClearMemory: () => void;
}

export function VerdictPanel({
  verdict,
  loading,
  totalRows,
  selectedDomain,
  memorySummary,
  onSelectDomain,
  onClearMemory,
}: VerdictPanelProps) {
  if (!verdict && !loading) return null;

  const angleLabel = verdict ? getAngleOption(verdict.angle).label : "";

  return (
    <section id="verdict" className="animate-fade-up scroll-mt-28 overflow-hidden rounded-xl border border-ink/20 bg-surface shadow-[0_1px_3px_rgba(17,17,16,0.06)]">
      {/* Top Editorial Masthead */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-ink px-5 py-3 text-canvas">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-accent" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em]">
            The Verdict · This Week&apos;s {totalRows}
          </span>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[11px] text-stone-300">
          {loading ? (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Synthesizing batch verdict…
            </span>
          ) : verdict ? (
            <>
              <span>Angle: {angleLabel}</span>
              {verdict.elapsedMs > 0 && (
                <span className="tabular-nums text-stone-400">
                  · {(verdict.elapsedMs / 1000).toFixed(2)}s
                </span>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Honest Local Angle Memory Strip (only shown when real local marks exist) */}
      {memorySummary.hasData && memorySummary.bannerText && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-accent-soft/55 px-5 py-2 text-xs text-ink">
          <div className="flex items-center gap-2">
            <History className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{memorySummary.bannerText}</span>
          </div>
          <button
            type="button"
            onClick={onClearMemory}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted hover:border-ink hover:text-ink"
          >
            <Trash2 className="h-2.5 w-2.5" />
            Clear local memory
          </button>
        </div>
      )}

      {verdict ? (
        <div className="divide-y divide-border">
          {/* Pattern Across Batch — Editorial Lead */}
          <div className="bg-canvas/60 px-5 py-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Pattern Across This Batch
            </div>
            <p className="mt-1.5 max-w-4xl text-[15px] font-medium leading-relaxed text-ink">
              {verdict.patternAcrossBatch}
            </p>
            {verdict.recommendedAngleNote && (
              <p className="mt-1 text-xs text-ink-muted">
                {verdict.recommendedAngleNote}
              </p>
            )}
          </div>

          {/* Two Columns: Worth Your Tuesday vs Skip — Save Your Shot */}
          <div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left: Contact First (Top 3) */}
            <div className="p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                    Worth Your Tuesday — Contact These {verdict.contactFirst.length} First
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-ink-subtle">
                  Ranked by live fit
                </span>
              </div>

              {verdict.contactFirst.length > 0 ? (
                <div className="space-y-2.5">
                  {verdict.contactFirst.map((pick, idx) => {
                    const isSelected =
                      selectedDomain?.toLowerCase() === pick.domain.toLowerCase();
                    return (
                      <button
                        key={pick.domain}
                        type="button"
                        onClick={() => onSelectDomain(pick.domain)}
                        className={`group flex w-full cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition ${
                          isSelected
                            ? "border-accent bg-accent-soft/50"
                            : "border-border bg-canvas/50 hover:border-ink"
                        }`}
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink font-mono text-[11px] font-bold text-canvas">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-ink">
                              {pick.companyName}
                            </span>
                            <span className="font-mono text-[11px] text-ink-subtle">
                              {pick.domain}
                            </span>
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-800">
                              {pick.icpScore}/100
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                            {pick.reason}
                          </p>
                        </div>
                        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle transition group-hover:text-ink" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-lg border border-border bg-canvas p-3 text-xs text-ink-muted">
                  No account cleared the high-conviction contact bar in this batch. Review the skips and refine your list.
                </p>
              )}
            </div>

            {/* Right: Skip — Save Your Shot */}
            <div className="bg-surface-subtle/35 p-5 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ban className="h-4 w-4 text-stone-600" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                    Skip — Save Your Shot ({verdict.skipList.length})
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-ink-subtle">
                  Anti-spam filter
                </span>
              </div>

              {verdict.skipList.length > 0 ? (
                <div className="space-y-2">
                  {verdict.skipList.map((skip) => {
                    const isSelected =
                      selectedDomain?.toLowerCase() === skip.domain.toLowerCase();
                    return (
                      <button
                        key={skip.domain}
                        type="button"
                        onClick={() => onSelectDomain(skip.domain)}
                        className={`flex w-full cursor-pointer flex-col items-start rounded-lg border px-3 py-2.5 text-left transition ${
                          isSelected
                            ? "border-ink bg-surface"
                            : "border-border bg-surface hover:border-border-strong"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ink">
                            {skip.companyName}
                          </span>
                          <span className="font-mono text-[10px] text-ink-subtle">
                            {skip.domain}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-snug text-ink-muted">
                          <span className="font-mono text-[10px] font-bold uppercase text-stone-500">
                            Disqualifier:{" "}
                          </span>
                          {skip.disqualifyingSignal}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-surface p-3 text-xs text-ink-muted">
                  No hard disqualifiers flagged in this set — check each account&apos;s score breakdown before sending.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 px-5 py-6 text-xs text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          Ranking your top 3 accounts, naming skips, and distilling the batch pattern…
        </div>
      )}
    </section>
  );
}
