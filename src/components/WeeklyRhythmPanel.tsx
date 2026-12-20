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
    <div className="space-y-4">
      {/* Wave 1: Today / Tuesday */}
      <div className="animate-fade-up overflow-hidden rounded-xl border border-emerald-200 bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <span className="text-xs font-bold text-emerald-950">
              Today (Tuesday) — Priority Wave ({grouped.today.length})
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-900/80">
            Tue Email 1 · Fri Day 3 · Next Tue Day 7
          </span>
        </div>

        <div className="p-3.5">
          {grouped.today.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {grouped.today.map((row, idx) => {
                const selected = selectedRowId === row.id;
                return (
                  <div
                    key={row.id}
                    onClick={() => onSelectRow(row.id)}
                    className={`cursor-pointer rounded-lg border p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(17,17,16,0.06)] ${
                      selected
                        ? "border-accent bg-accent-soft/45"
                        : "border-border bg-canvas/60 hover:border-ink"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-ink font-mono text-[10px] font-bold text-canvas">
                          {idx + 1}
                        </span>
                        <span className="truncate text-xs font-bold text-ink">
                          {row.companyName}
                        </span>
                      </div>
                      <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-800">
                        {row.icpScore}/100
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                      {row.domain}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                      {row.emailSubject ? `Subject: ${row.emailSubject}` : row.verdictReason}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1 font-mono text-[10px] text-ink-subtle">
                      <span className="rounded border border-border bg-surface px-1.5 py-0.5">
                        Email 1
                      </span>
                      {row.followupDay3 && (
                        <span className="rounded border border-border bg-surface px-1.5 py-0.5">
                          Day 3
                        </span>
                      )}
                      {row.followupDay7 && (
                        <span className="rounded border border-border bg-surface px-1.5 py-0.5">
                          Day 7
                        </span>
                      )}
                    </div>
                    {renderOutcomeControls(row)}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-xs text-ink-subtle">
              No account cleared the Tuesday priority bar.
            </div>
          )}
        </div>
      </div>

      {/* Wave 2: Thursday */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-ink-muted" />
            <span className="text-xs font-bold text-ink">
              Thursday Wave — Second Pass ({grouped.thursday.length})
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-subtle">
            <Clock className="h-3 w-3" />
            Thu Email 1 · Mon Day 3 · Next Thu Day 7
          </span>
        </div>

        <div className="p-3.5">
          {grouped.thursday.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {grouped.thursday.map((row) => {
                const selected = selectedRowId === row.id;
                return (
                  <div
                    key={row.id}
                    onClick={() => onSelectRow(row.id)}
                    className={`cursor-pointer rounded-lg border p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(17,17,16,0.06)] ${
                      selected
                        ? "border-accent bg-accent-soft/45"
                        : "border-border bg-canvas/60 hover:border-ink"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-ink">
                        {row.companyName}
                      </span>
                      <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                        {row.icpScore}/100
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                      {row.domain}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                      {row.verdictReason}
                    </p>
                    {renderOutcomeControls(row)}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-xs text-ink-subtle">
              No second-wave accounts in this batch.
            </div>
          )}
        </div>
      </div>

      {/* Wave 3: Skip Entirely */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface-subtle/40">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/80 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-stone-600" />
            <span className="text-xs font-bold text-stone-800">
              Skip Entirely — Save Your Shot ({grouped.skip.length})
            </span>
          </div>
          <span className="font-mono text-[11px] text-ink-subtle">
            Excluded from CSV by default
          </span>
        </div>

        <div className="p-3.5">
          {grouped.skip.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {grouped.skip.map((row) => {
                const selected = selectedRowId === row.id;
                return (
                  <div
                    key={row.id}
                    onClick={() => onSelectRow(row.id)}
                    className={`cursor-pointer rounded-lg border p-2.5 transition ${
                      selected
                        ? "border-ink bg-surface"
                        : "border-border bg-surface/90 hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-ink">
                        {row.companyName}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-stone-500">
                        {row.status === "blocked" ? "Blocked" : `${row.icpScore}/100`}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                      {row.domain}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                      {row.disqualifyingSignal ||
                        row.crawlErrorReason ||
                        row.verdictReason ||
                        "Low fit against offer"}
                    </p>
                  </div>
                );
              })}
            </div>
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
