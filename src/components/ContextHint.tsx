"use client";

import { useState } from "react";
import { Lightbulb, X } from "lucide-react";

const SEEN_KEY = "salvo_hints_seen_v1";

function loadSeen(): Record<string, boolean> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function resetOnboardingHints(): void {
  try {
    window.localStorage.removeItem(SEEN_KEY);
  } catch {
    // ignore
  }
}

export function countSeenHints(): number {
  if (typeof window === "undefined") return 0;
  return Object.values(loadSeen()).filter(Boolean).length;
}

interface ContextHintProps {
  id: string;
  children: React.ReactNode;
}

/**
 * Contextual, dismissible hint (pull revelation): shown at the moment it is
 * useful, remembered locally, and can be re-enabled from Settings → Help.
 */
export function ContextHint({ id, children }: ContextHintProps) {
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return false;
    return !loadSeen()[id];
  });

  if (!visible) return null;

  return (
    <div
      role="note"
      data-hint-id={id}
      className="animate-fade-up flex items-start justify-between gap-3 rounded-lg border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-ink"
    >
      <div className="flex items-start gap-2 text-[11px] leading-relaxed">
        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
        <span>{children}</span>
      </div>
      <button
        type="button"
        aria-label="Dismiss hint"
        onClick={() => {
          try {
            const seen = loadSeen();
            seen[id] = true;
            window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
          } catch {
            // ignore
          }
          setVisible(false);
        }}
        className="shrink-0 cursor-pointer rounded p-0.5 text-ink-muted transition hover:text-ink"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
