"use client";

import { useEffect, useState } from "react";

export interface JumpItem {
  id: string;
  label: string;
  badge?: string;
}

interface SectionJumpBarProps {
  items: JumpItem[];
  /** Render without the sticky bar chrome (used inside the view toggle row). */
  inline?: boolean;
}

/**
 * Slim sticky in-page navigation for the single-page workspace.
 * Highlights the section currently in view; opaque, minimal motion.
 */
export function SectionJumpBar({ items, inline = false }: SectionJumpBarProps) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    for (const item of items) {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [items]);

  const navClass = inline
    ? "min-w-0 flex-1"
    : "sticky top-14 z-20 border-b border-border bg-canvas";
  const innerClass = inline
    ? "flex h-10 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    : "flex h-10 items-center gap-1 overflow-x-auto px-4 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

  return (
    <nav aria-label="Workspace sections" className={navClass}>
      <div className={innerClass}>
        {!inline && (
          <span className="mr-2 hidden shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle md:inline">
            Jump to
          </span>
        )}
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={() => setActive(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-ink text-canvas"
                  : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              {item.label}
              {item.badge && (
                <span
                  className={`hidden rounded px-1 py-0.5 font-mono text-[9px] font-bold tabular-nums sm:inline ${
                    isActive
                      ? "bg-canvas/20 text-canvas"
                      : "border border-accent-border bg-accent-soft text-accent"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
