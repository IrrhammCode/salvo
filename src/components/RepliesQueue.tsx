"use client";

import { ArrowDownLeft, MessageSquareReply } from "lucide-react";
import type { BatchRowResult } from "@/lib/types";
import type { ThreadMessage } from "@/lib/threads";
import type { ReplyClassification } from "@/lib/reply-triage";

export interface ReplyQueueItem {
  domain: string;
  companyName: string;
  message: ThreadMessage;
  row: BatchRowResult | null;
}

const BADGE_CLASS: Record<ReplyClassification, string> = {
  interested: "border-emerald-300 bg-emerald-50 text-emerald-900",
  not_now: "border-amber-300 bg-amber-50 text-amber-900",
  not_interested: "border-stone-300 bg-stone-100 text-stone-800",
  unsubscribe: "border-red-300 bg-red-50 text-red-800",
  out_of_office: "border-stone-300 bg-stone-100 text-stone-700",
  referral: "border-accent-border bg-accent-soft text-accent",
  unclear: "border-border bg-surface text-ink",
};

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const mins = Math.max(0, Math.round((Date.now() - t) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

interface RepliesQueueProps {
  items: ReplyQueueItem[];
  onOpen: (domain: string) => void;
}

/** Unibox-style queue: inbound replies whose latest message still awaits an answer. */
export function RepliesQueue({ items, onOpen }: RepliesQueueProps) {
  if (items.length === 0) return null;
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
      {items.map((item) => {
        const triage = item.message.triage;
        return (
          <div key={item.domain} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-accent">
                  <ArrowDownLeft className="h-2.5 w-2.5" />
                  Reply received
                </span>
                {triage && (
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${BADGE_CLASS[triage.classification]}`}
                  >
                    {triage.label}
                  </span>
                )}
                <span className="font-mono text-[10px] text-ink-subtle">{timeAgo(item.message.at)}</span>
              </div>
              <div className="mt-1.5 truncate text-sm font-bold text-ink">{item.companyName}</div>
              <div className="truncate font-mono text-[11px] text-ink-subtle">{item.domain}</div>
              <p className="mt-1.5 line-clamp-2 rounded-md bg-canvas px-2.5 py-1.5 text-xs leading-relaxed text-ink-muted">
                {triage?.summary || item.message.body}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:max-w-[220px] sm:justify-end">
              <button
                type="button"
                onClick={() => onOpen(item.domain)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
              >
                <MessageSquareReply className="h-3 w-3" />
                Open conversation
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
