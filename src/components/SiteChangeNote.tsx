"use client";

import { RefreshCw } from "lucide-react";
import { getSiteChange } from "@/lib/site-changes";

interface SiteChangeNoteProps {
  domain: string;
}

/** Shows what changed on the site since the previous crawl (local snapshots). */
export function SiteChangeNote({ domain }: SiteChangeNoteProps) {
  const change = getSiteChange(domain);
  if (!change || !change.changed) return null;
  return (
    <div className="rounded-lg border border-accent-border bg-accent-soft/50 p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
        <RefreshCw className="h-3.5 w-3.5" />
        Site changed since last crawl
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-ink">
        {change.addedSources.length > 0 && `New pages: ${change.addedSources.join(", ")}. `}
        {change.removedSources.length > 0 && `Removed: ${change.removedSources.join(", ")}. `}
        Text similarity {Math.round(change.similarity * 100)}%.
      </p>
      {change.newLines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5">
          {change.newLines.map((line) => (
            <li key={line} className="truncate text-[11px] text-ink-muted">
              &ldquo;{line}&rdquo;
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
