"use client";

import { useMemo } from "react";
import { Ban, Calendar, Check, CheckCircle2, Clock, MessageSquare } from "lucide-react";
import { assignWeeklySlots } from "@/lib/csv";
import type {
  AngleId,
  BatchRowResult,
  FounderOutcomeStatus,
  WeeklySlot,
} from "@/lib/types";

interface WeeklyRhythmPanelProps {
  rows: BatchRowResult[];
  selectedRowId: string | null;
  outcomes: Record<string, { status: Exclude<FounderOutcomeStatus, "none">; angle: AngleId }>;
  onSelectRow: (rowId: string) => void;
  onSetOutcome: (
    row: BatchRowResult,
    status: FounderOutcomeStatus,
  ) => void;
}

export function WeeklyRhythmPanel({
  rows,
  selectedRowId,
  outcomes,
  onSelectRow,
  onSetOutcome,
}: WeeklyRhythmPanelProps) {
  const slots = useMemo(() => assignWeeklySlots(rows), [rows]);

  const grouped = useMemo(() => {
    const today: BatchRowResult[] = [];
    const thursday: BatchRowResult[] = [];
    const skip: BatchRowResult[] = [];

    for (const row of rows) {
      const slot: WeeklySlot = slots[row.id] ?? "skip";
      if (slot === "today") today.push(row);
      else if (slot === "thursday") thursday.push(row);
      else skip.push(row);
    }

    today.sort((a, b) => b.icpScore - a.icpScore);
    thursday.sort((a, b) => b.icpScore - a.icpScore);

    return { today, thursday, skip };
  }, [rows, slots]);

  const renderOutcomeControls = (row: BatchRowResult) => {
    const current = outcomes[row.domain.toLowerCase()]?.status ?? "none";

    return (
      <div
        className="mt-2.5 flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() =>
            onSetOutcome(row, current === "contacted" ? "none" : "contacted")
          }
          className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
            current === "contacted" || current === "replied"
              ? "border-ink bg-ink text-canvas"
              : "border-border bg-surface text-ink-muted hover:border-ink hover:text-ink"
          }`}
        >
          <Check className="h-2.5 w-2.5" />
          Contacted
        </button>

        <button
          type="button"
          onClick={() =>
            onSetOutcome(row, current === "replied" ? "contacted" : "replied")
          }
          className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
            current === "replied"
              ? "border-emerald-700 bg-emerald-700 text-white"
              : "border-border bg-surface text-ink-muted hover:border-emerald-600 hover:text-emerald-800"
          }`}
        >
          <MessageSquare className="h-2.5 w-2.5" />
          Replied
        </button>
      </div>
    );
  };

  return (
    <div className="grid gap-3.5 md:grid-cols-3">
      {/* Column 1: Today / Tuesday */}
      <div className="flex flex-col rounded-xl border border-emerald-200 bg-surface">
        <div className="border-b border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              <span>Today (Tuesday)</span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-emerald-800">
              {grouped.today.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-900/80">
            Highest-conviction shots. Send Email 1 today; Day-3 Fri, Day-7 next Tue.
          </p>
        </div>

        <div className="flex-1 space-y-2 p-3">
          {grouped.today.length > 0 ? (
            grouped.today.map((row) => {
              const selected = selectedRowId === row.id;
              return (
                <div
                  key={row.id}
                  onClick={() => onSelectRow(row.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    selected
                      ? "border-accent bg-accent-soft/45"
                      : "border-border bg-canvas/60 hover:border-ink"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-ink">
                      {row.companyName}
                    </span>
                    <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                      {row.icpScore}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                    {row.domain}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                    {row.emailSubject || row.verdictReason}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
                    <span className="rounded bg-surface px-1.5 py-0.5 border border-border">
                      Tue: Email 1
                    </span>
                    {row.followupDay3 && (
                      <span className="rounded bg-surface px-1.5 py-0.5 border border-border">
                        Fri: Day 3
                      </span>
                    )}
                    {row.followupDay7 && (
                      <span className="rounded bg-surface px-1.5 py-0.5 border border-border">
                        Next Tue: Day 7
                      </span>
                    )}
                  </div>
                  {renderOutcomeControls(row)}
                </div>
              );
            })
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-xs text-ink-subtle">
              No account cleared the Tuesday priority bar.
            </div>
          )}
        </div>
      </div>

      {/* Column 2: Thursday Second Wave */}
      <div className="flex flex-col rounded-xl border border-border bg-surface">
        <div className="border-b border-border bg-canvas px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Calendar className="h-3.5 w-3.5 text-ink-muted" />
              <span>Thursday Wave</span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-ink-muted">
              {grouped.thursday.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Second wave once Tuesday&apos;s replies tell you which angle is landing.
          </p>
        </div>

        <div className="flex-1 space-y-2 p-3">
          {grouped.thursday.length > 0 ? (
            grouped.thursday.map((row) => {
              const selected = selectedRowId === row.id;
              return (
                <div
                  key={row.id}
                  onClick={() => onSelectRow(row.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    selected
                      ? "border-accent bg-accent-soft/45"
                      : "border-border bg-canvas/60 hover:border-ink"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-ink">
                      {row.companyName}
                    </span>
                    <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                      {row.icpScore}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                    {row.domain}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                    {row.verdictReason}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
                    <Clock className="h-3 w-3" />
                    <span>Thu Email 1 · Mon Day 3 · Next Thu Day 7</span>
                  </div>
                  {renderOutcomeControls(row)}
                </div>
              );
            })
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-xs text-ink-subtle">
              No second-wave accounts in this batch.
            </div>
          )}
        </div>
      </div>

      {/* Column 3: Skip Entirely */}
      <div className="flex flex-col rounded-xl border border-border bg-surface-subtle/40">
        <div className="border-b border-border bg-surface-subtle/80 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
              <Ban className="h-3.5 w-3.5 text-stone-600" />
              <span>Skip Entirely</span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-stone-600">
              {grouped.skip.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Save your shot. No follow-ups drafted; excluded from CSV by default.
          </p>
        </div>

        <div className="flex-1 space-y-2 p-3">
          {grouped.skip.length > 0 ? (
            grouped.skip.map((row) => {
              const selected = selectedRowId === row.id;
              return (
                <div
                  key={row.id}
                  onClick={() => onSelectRow(row.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    selected
                      ? "border-ink bg-surface"
                      : "border-border bg-surface/90 hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-ink">
                      {row.companyName}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-stone-500">
                      {row.status === "blocked" ? "Blocked" : `${row.icpScore}/100`}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                    {row.domain}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                    {row.disqualifyingSignal ||
                      row.crawlErrorReason ||
                      row.verdictReason ||
                      "Low fit against offer"}
                  </p>
                </div>
              );
            })
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-surface p-3 text-xs text-ink-subtle">
              Zero accounts disqualified in this batch.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
