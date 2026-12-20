"use client";

import { BellRing, Check, Clock, MessageSquareReply } from "lucide-react";
import type { Reminder } from "@/lib/reminders";

interface RemindersPanelProps {
  items: Reminder[];
  onOpen: (domain: string) => void;
  onSnooze: (reminder: Reminder) => void;
  onDismiss: (domain: string) => void;
}

function dueLabel(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const days = Math.floor((Date.now() - t) / 86_400_000);
  if (days <= 0) return "due today";
  return `${days}d overdue`;
}

/** Reconnect reminders due today — created from "not now" replies in triage. */
export function RemindersPanel({ items, onOpen, onSnooze, onDismiss }: RemindersPanelProps) {
  if (items.length === 0) return null;
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
      {items.map((r) => (
        <div key={r.domain} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-900">
                <BellRing className="h-2.5 w-2.5" />
                Reconnect · {dueLabel(r.dueAt)}
              </span>
              <span className="font-mono text-[10px] text-ink-subtle">
                set {new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </div>
            <div className="mt-1.5 truncate text-sm font-bold text-ink">{r.companyName}</div>
            <div className="truncate font-mono text-[11px] text-ink-subtle">{r.domain}</div>
            {r.note && (
              <p className="mt-1.5 line-clamp-2 rounded-md bg-canvas px-2.5 py-1.5 text-xs leading-relaxed text-ink-muted">
                {r.note}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:max-w-[240px] sm:justify-end">
            <button
              type="button"
              onClick={() => onOpen(r.domain)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
            >
              <MessageSquareReply className="h-3 w-3" />
              Open conversation
            </button>
            <button
              type="button"
              onClick={() => onSnooze(r)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Clock className="h-3 w-3" />
              Snooze 7d
            </button>
            <button
              type="button"
              onClick={() => onDismiss(r.domain)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Check className="h-3 w-3" />
              Done
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
