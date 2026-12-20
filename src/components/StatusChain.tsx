"use client";

import { Check, Circle, MessageSquare } from "lucide-react";
import type { FounderOutcomeStatus } from "@/lib/types";

interface StatusChainProps {
  status: FounderOutcomeStatus;
  onChange: (next: FounderOutcomeStatus) => void;
  /** Short label for screen readers, e.g. the company name. */
  subject?: string;
  compact?: boolean;
  stopPropagation?: boolean;
}

/**
 * Three-step outreach status chain: Not contacted → Contacted → Replied.
 * Clicking a step sets that status (reversible; clicking the active
 * "Contacted" resets to "Not contacted", matching the existing outcome model).
 */
export function StatusChain({
  status,
  onChange,
  subject,
  compact = false,
  stopPropagation = false,
}: StatusChainProps) {
  const handle = (next: FounderOutcomeStatus) => (e: React.MouseEvent) => {
    if (stopPropagation) e.stopPropagation();
    onChange(next);
  };

  const label = subject ? ` ${subject}` : "";
  const size = compact ? "text-[10px] px-1.5 py-0.5 gap-1" : "text-[11px] px-2 py-1 gap-1.5";
  const iconSize = compact ? "h-2.5 w-2.5" : "h-3 w-3";

  const stepBase = `inline-flex cursor-pointer items-center rounded-md border font-mono font-bold transition-colors ${size}`;
  const idle = "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink";
  const done = "border-ink bg-ink text-canvas";
  const doneSoft = "border-border-strong bg-surface-subtle text-ink";
  const repliedActive = "border-emerald-700 bg-emerald-700 text-white";

  const contactedVisual =
    status === "contacted" ? done : status === "replied" ? doneSoft : idle;
  const repliedVisual = status === "replied" ? repliedActive : idle;
  const noneVisual =
    status === "none"
      ? "border-accent-border bg-accent-soft text-accent"
      : "border-border bg-canvas text-ink-subtle hover:border-ink hover:text-ink";

  return (
    <div
      role="group"
      aria-label={`Outreach status${subject ? ` for ${subject}` : ""}`}
      className="flex flex-wrap items-center gap-1"
    >
      <button
        type="button"
        aria-pressed={status === "none"}
        aria-label={`Mark${label} as not contacted`}
        onClick={handle("none")}
        className={`${stepBase} ${noneVisual}`}
      >
        <Circle className={`${iconSize} ${status === "none" ? "fill-current" : ""}`} />
        Not contacted
      </button>

      <span aria-hidden="true" className="text-ink-subtle">
        <svg width="12" height="8" viewBox="0 0 12 8" fill="none">
          <path
            d="M0 4h10M8 1.5 10.5 4 8 6.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <button
        type="button"
        aria-pressed={status === "contacted"}
        aria-label={`Mark${label} as contacted`}
        onClick={handle(status === "contacted" ? "none" : "contacted")}
        className={`${stepBase} ${contactedVisual}`}
      >
        <Check className={iconSize} />
        Contacted
      </button>

      <span aria-hidden="true" className="text-ink-subtle">
        <svg width="12" height="8" viewBox="0 0 12 8" fill="none">
          <path
            d="M0 4h10M8 1.5 10.5 4 8 6.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <button
        type="button"
        aria-pressed={status === "replied"}
        aria-label={`Mark${label} as replied`}
        onClick={handle(status === "replied" ? "contacted" : "replied")}
        className={`${stepBase} ${repliedVisual}`}
      >
        <MessageSquare className={iconSize} />
        Replied
      </button>
    </div>
  );
}
