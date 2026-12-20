"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";

interface AnatomyStep {
  label: string;
  hint: string;
}

interface AnatomyStepperProps {
  steps: AnatomyStep[];
  panels: ReactNode[];
}

/**
 * Auto-advancing step switcher for the landing Product Anatomy cards.
 * Clicking or hovering a step (or its card) moves the highlight; motion
 * stops for users who prefer reduced motion.
 */
export function AnatomyStepper({ steps, panels }: AnatomyStepperProps) {
  const [active, setActive] = useState(0);
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    if (interacted) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % steps.length);
    }, 4200);
    return () => clearInterval(id);
  }, [interacted, steps.length]);

  const choose = (idx: number) => {
    setActive(idx);
    setInteracted(true);
  };

  return (
    <div>
      {/* Step switcher */}
      <div className="mt-8 grid gap-2 sm:grid-cols-3">
        {steps.map((step, idx) => {
          const isActive = idx === active;
          return (
            <button
              key={step.label}
              type="button"
              onClick={() => choose(idx)}
              aria-pressed={isActive}
              className={`group relative flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-all duration-300 ${
                isActive
                  ? "border-ink bg-ink text-canvas shadow-[0_4px_12px_rgba(17,17,16,0.12)]"
                  : "border-border bg-surface text-ink hover:border-ink"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold tabular-nums ${
                  isActive ? "bg-accent text-white" : "bg-surface-subtle text-ink-muted"
                }`}
              >
                {idx + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold">{step.label}</span>
                <span
                  className={`block truncate text-[11px] ${
                    isActive ? "text-canvas/70" : "text-ink-muted"
                  }`}
                >
                  {step.hint}
                </span>
              </span>
              <ArrowRight
                className={`ml-auto h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                  isActive
                    ? "text-accent"
                    : "text-ink-subtle group-hover:translate-x-0.5 group-hover:text-ink"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Cards — active card is crisp, others recede but stay readable */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {panels.map((panel, idx) => {
          const isActive = idx === active;
          return (
            <div
              key={idx}
              onMouseEnter={() => choose(idx)}
              onClick={() => choose(idx)}
              className={`transition-all duration-500 ${
                isActive
                  ? "opacity-100"
                  : "opacity-60 hover:opacity-100 lg:translate-y-1"
              }`}
            >
              {panel}
            </div>
          );
        })}
      </div>
    </div>
  );
}
