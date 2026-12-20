"use client";

import { useState } from "react";
import { Check, Clock, Copy, Mail, X } from "lucide-react";
import type { DueFollowup } from "@/lib/followups";

interface FollowUpQueueProps {
  items: DueFollowup[];
  onCopy: (item: DueFollowup) => void;
  onMarkSent: (item: DueFollowup) => void;
  onSnooze: (item: DueFollowup) => void;
  onNotInterested: (item: DueFollowup) => void;
}

export function FollowUpQueue({ items, onCopy, onMarkSent, onSnooze, onNotInterested }: FollowUpQueueProps) {
  const [copied, setCopied] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border-strong bg-surface px-5 py-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted">
          <Clock className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-bold text-ink">No follow-ups due right now</h3>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
          Accounts you mark <strong>Contacted</strong> appear here when their Day 3, Day 7, or break-up
          touch comes due — computed from your local outcome marks and cadence.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
      {items.map((item) => {
        const key = `${item.domain}-${item.step}`;
        return (
          <div key={key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
                    item.step === "breakup"
                      ? "border-stone-300 bg-stone-100 text-stone-700"
                      : "border-accent-border bg-accent-soft text-accent"
                  }`}
                >
                  {item.label} due
                </span>
                {item.overdueDays > 0 && (
                  <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                    {item.overdueDays}d overdue
                  </span>
                )}
                <span className="font-mono text-[10px] text-ink-subtle">
                  contacted {item.daysSince}d ago · batch {new Date(item.batchSavedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
              <div className="mt-1.5 truncate text-sm font-bold text-ink">{item.companyName}</div>
              <div className="truncate font-mono text-[11px] text-ink-subtle">{item.domain}</div>
              <p className="mt-1.5 line-clamp-2 rounded-md bg-canvas px-2.5 py-1.5 text-xs leading-relaxed text-ink-muted">
                {item.step === "breakup" ? item.body : item.body || "No follow-up draft saved for this touch."}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:max-w-[220px] sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  onCopy(item);
                  setCopied(key);
                  setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink transition hover:border-ink"
              >
                {copied === key ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onMarkSent(item)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
              >
                <Mail className="h-3 w-3" />
                Mark sent
              </button>
              <button
                type="button"
                onClick={() => onSnooze(item)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
              >
                <Clock className="h-3 w-3" />
                Snooze 2d
              </button>
              <button
                type="button"
                onClick={() => onNotInterested(item)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-red-300 hover:text-red-700"
              >
                <X className="h-3 w-3" />
                Not interested
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
