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
 * Three-node outreach track: Not contacted → Contacted → Replied.
 * Each step is a circular node joined by a hairline; the active node is
 * filled and pulses gently. Clicking a step sets that status (reversible).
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
  const orb = compact ? "h-5 w-5" : "h-6 w-6";
  const iconSize = compact ? "h-2.5 w-2.5" : "h-3 w-3";
  const textSize = compact ? "text-[9px]" : "text-[10px]";

  const reached = status === "replied" || status === "meeting" || status === "won";
  const steps = [
    {
      id: "none" as const,
      label: "Not contacted",
      aria: `Mark${label} as not contacted`,
      icon: Circle,
      active: status === "none",
      next: "none" as FounderOutcomeStatus,
      orbClass: "border-accent bg-accent-soft text-accent",
    },
    {
      id: "contacted" as const,
      label: "Contacted",
      aria: `Mark${label} as contacted`,
      icon: Check,
      active: status === "contacted",
      next: (status === "contacted" ? "none" : "contacted") as FounderOutcomeStatus,
      orbClass:
        status === "contacted"
          ? "border-ink bg-ink text-canvas"
          : reached || status === "lost"
            ? "border-border-strong bg-surface-subtle text-ink"
            : "border-border-strong bg-surface text-ink-subtle",
    },
    {
      id: "replied" as const,
      label: "Replied",
      aria: `Mark${label} as replied`,
      icon: MessageSquare,
      active: reached,
      next: (reached ? "contacted" : "replied") as FounderOutcomeStatus,
      orbClass:
        reached
          ? "border-emerald-700 bg-emerald-700 text-white"
          : "border-border-strong bg-surface text-ink-subtle",
    },
  ];

  return (
    <div
      role="group"
      aria-label={`Outreach status${subject ? ` for ${subject}` : ""}`}
      className="flex flex-wrap items-start gap-0"
    >
      {steps.map((step, idx) => {
        const Icon = step.icon;
        const isLast = idx === steps.length - 1;
        return (
          <div key={step.id} className="flex items-start">
            <button
              type="button"
              aria-pressed={step.active}
              aria-label={step.aria}
              onClick={handle(step.next)}
              className="group flex cursor-pointer flex-col items-center gap-1 rounded-md px-1 py-0.5 focus-visible:outline-offset-1"
            >
              <span className="relative flex items-center justify-center">
                {step.active && (
                  <span
                    aria-hidden="true"
                    className={`status-ping absolute inline-flex rounded-full ${
                      step.id === "replied" ? "bg-emerald-600" : "bg-accent"
                    } ${orb}`}
                  />
                )}
                <span
                  className={`relative z-10 flex items-center justify-center rounded-full border-2 transition-all duration-200 group-hover:scale-110 ${orb} ${
                    step.active
                      ? step.orbClass
                      : step.id === "contacted" && (reached || status === "lost")
                        ? "border-border-strong bg-surface-subtle text-ink"
                        : "border-border-strong bg-surface text-ink-subtle group-hover:border-ink group-hover:text-ink"
                  }`}
                >
                  <Icon className={iconSize} />
                </span>
              </span>
              <span
                className={`whitespace-nowrap font-mono font-bold uppercase tracking-wider ${textSize} ${
                  step.active
                    ? step.id === "replied"
                      ? "text-emerald-700"
                      : "text-ink"
                    : "text-ink-subtle"
                }`}
              >
                {step.label}
              </span>
            </button>
            {!isLast && (
              <span
                aria-hidden="true"
                className={`mt-[9px] h-0.5 w-4 shrink-0 rounded-full sm:w-6 ${
                  step.id === "none"
                    ? status === "none"
                      ? "bg-border-strong"
                      : "bg-ink/40"
                    : status === "replied"
                      ? "bg-ink/40"
                      : "bg-border-strong"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
