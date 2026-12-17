"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ExplainableScore, ScoreComponent } from "@/lib/types";

interface ScoreBreakdownPanelProps {
  breakdown: ExplainableScore;
  defaultOpen?: boolean;
}

interface RowSpec {
  label: string;
  helper: string;
  component: ScoreComponent;
}

export function ScoreBreakdownPanel({
  breakdown,
  defaultOpen = true,
}: ScoreBreakdownPanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  const items: RowSpec[] = [
    {
      label: "Segment Fit",
      helper: "Business model vs. offer",
      component: breakdown.segmentFit,
    },
    {
      label: "Budget Signal",
      helper: "Scale, pricing, or commercial footprint",
      component: breakdown.budgetSignal,
    },
    {
      label: "Timing Signal",
      helper: "Hiring, launch, or visible site gap",
      component: breakdown.timingSignal,
    },
    {
      label: "Contact Access",
      helper: "Public booking, team, or founder path on-site",
      component: breakdown.reachability,
    },
  ];

  const equation = `${breakdown.segmentFit.score} + ${breakdown.budgetSignal.score} + ${breakdown.timingSignal.score} + ${breakdown.reachability.score}`;

  return (
    <div className="rounded-lg border border-border bg-canvas">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Score Breakdown
          </span>
          <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink">
            {breakdown.total} = {equation}
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-ink-subtle" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-ink-subtle" />
        )}
      </button>

      {open && (
        <div className="divide-y divide-border border-t border-border">
          {items.map((item) => {
            const pct = Math.round((item.component.score / item.component.max) * 100);
            const barColor = !item.component.signalFound
              ? "bg-stone-300"
              : pct >= 70
                ? "bg-emerald-600"
                : pct >= 45
                  ? "bg-amber-500"
                  : "bg-stone-400";

            return (
              <div key={item.label} className="bg-surface/70 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {item.label}
                    </span>
                    {!item.component.signalFound && (
                      <span className="rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
                        No signal found
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                      {item.component.score}/{item.component.max}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  {item.component.reason}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
