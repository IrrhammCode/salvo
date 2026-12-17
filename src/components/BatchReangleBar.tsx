"use client";

import { Check, Loader2, Sparkles, Zap } from "lucide-react";
import { ANGLE_OPTIONS, type AngleId, type AngleRunSnapshot } from "@/lib/types";

interface BatchReangleBarProps {
  activeAngle: AngleId;
  reangling: boolean;
  reangleElapsedMs: number;
  reangleTokens: number;
  reangleTargetAngle: AngleId | null;
  doneRowCount: number;
  snapshots: Partial<Record<AngleId, AngleRunSnapshot>>;
  onSelectAngle: (angle: AngleId) => void;
}

export function BatchReangleBar({
  activeAngle,
  reangling,
  reangleElapsedMs,
  reangleTokens,
  reangleTargetAngle,
  doneRowCount,
  snapshots,
  onSelectAngle,
}: BatchReangleBarProps) {
  if (doneRowCount === 0) return null;

  const testedAngles = ANGLE_OPTIONS.map((opt) => snapshots[opt.id]).filter(
    (s): s is AngleRunSnapshot => Boolean(s),
  );

  const winner =
    testedAngles.length >= 2
      ? [...testedAngles].sort((a, b) => {
          if (b.avgSpecificity !== a.avgSpecificity) {
            return b.avgSpecificity - a.avgSpecificity;
          }
          return b.groundedRowsCount - a.groundedRowsCount;
        })[0]
      : null;

  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(17,17,16,0.03)]">
      {/* Live Whole-Batch Re-Angle Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 fill-accent text-accent" />
          <div>
            <div className="text-xs font-semibold text-ink">
              Re-angle all {doneRowCount} accounts live (~2s, zero re-crawl)
            </div>
            <div className="text-[11px] text-ink-muted">
              Switch messaging strategy across the whole week&apos;s batch in parallel, then compare which angle earns stronger hooks.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ANGLE_OPTIONS.map((opt) => {
            const isCurrent = activeAngle === opt.id;
            const isCached = Boolean(snapshots[opt.id]);
            const isLoadingThis = reangling && reangleTargetAngle === opt.id;

            return (
              <button
                key={opt.id}
                type="button"
                disabled={reangling}
                onClick={() => onSelectAngle(opt.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  isCurrent
                    ? "border-ink bg-ink text-canvas"
                    : "border-border bg-canvas text-ink hover:border-ink"
                }`}
              >
                {isLoadingThis ? (
                  <Loader2 className="h-3 w-3 animate-spin text-accent" />
                ) : isCached ? (
                  <Check
                    className={`h-3 w-3 ${
                      isCurrent ? "text-emerald-400" : "text-emerald-600"
                    }`}
                  />
                ) : null}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Re-Angle Telemetry Ticker */}
      {reangling && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-border bg-accent-soft/60 px-3.5 py-2 font-mono text-xs">
          <span className="inline-flex items-center gap-2 font-medium text-accent">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Rewriting all {doneRowCount} accounts in parallel on Fireworks Ultra-fast…
          </span>
          <span className="tabular-nums text-ink">
            {(reangleElapsedMs / 1000).toFixed(2)}s · {reangleTokens.toLocaleString()} tok
            {reangleElapsedMs > 120 && reangleTokens > 0
              ? ` · ${Math.round(reangleTokens / (reangleElapsedMs / 1000))} tok/s`
              : ""}
          </span>
        </div>
      )}

      {/* Compare Angles Strip — appears once 2+ angles have been run on this batch */}
      {testedAngles.length >= 2 && (
        <div className="mt-4 border-t border-border pt-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Compare Angles ({testedAngles.length} tested on this batch)
            </div>
            {winner && (
              <span className="font-mono text-[11px] text-ink">
                Strongest fit:{" "}
                <strong className="text-accent">{winner.label}</strong> (
                {winner.groundedRowsCount}/{winner.totalRowsCount} signal-linked ·{" "}
                {winner.avgSpecificity}/100 craft)
              </span>
            )}
          </div>

          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {testedAngles.map((snap) => {
              const isWinner = winner?.angle === snap.angle;
              const isCurrent = activeAngle === snap.angle;
              return (
                <button
                  key={snap.angle}
                  type="button"
                  onClick={() => onSelectAngle(snap.angle)}
                  className={`flex cursor-pointer flex-col items-start rounded-lg border p-3 text-left transition ${
                    isCurrent
                      ? "border-ink bg-canvas"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-ink">
                        {snap.label}
                      </span>
                      {isWinner && (
                        <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                          Strongest
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                      {(snap.elapsedMs / 1000).toFixed(2)}s
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-ink-muted">
                    <span>
                      Grounded:{" "}
                      <strong className="text-ink">
                        {snap.groundedRowsCount}/{snap.totalRowsCount}
                      </strong>
                    </span>
                    <span>
                      Craft:{" "}
                      <strong className="text-ink">{snap.avgSpecificity}/100</strong>
                    </span>
                    {snap.tokensPerSec > 0 && (
                      <span>{Math.round(snap.tokensPerSec)} tok/s</span>
                    )}
                  </div>

                  {snap.strongestHook && (
                    <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                      <span className="font-semibold text-ink">
                        {snap.strongestCompany}:
                      </span>{" "}
                      {snap.strongestHook}
                    </p>
                  )}

                  <p className="mt-1.5 text-[11px] text-ink-subtle">
                    {snap.whyAngleWorks}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
