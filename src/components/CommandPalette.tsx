"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Building2, Search } from "lucide-react";
import type { SavedWeeklyBatch } from "@/lib/workspace";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  batches: SavedWeeklyBatch[];
  onOpenBatch: (batch: SavedWeeklyBatch) => void;
  onNavigate: (sectionId: string) => void;
}

const SECTIONS = [
  { id: "flow", label: "Flow — pipeline & workspace" },
  { id: "results", label: "Results — account nodes & verdict" },
  { id: "today", label: "Today — follow-ups due" },
  { id: "this-week", label: "This week — weekly plan" },
  { id: "batches", label: "Batches — saved history" },
  { id: "settings", label: "Settings — workspace, account, export" },
];

export function CommandPalette({ open, onClose, batches, onOpenBatch, onNavigate }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const sectionHits = useMemo(
    () => SECTIONS.filter((s) => !q || s.label.toLowerCase().includes(q) || s.id.includes(q)),
    [q],
  );
  const batchHits = useMemo(
    () =>
      batches
        .map((b) => ({
          batch: b,
          label: b.offer || "Untitled batch",
        }))
        .filter(({ batch, label }) =>
          !q ||
          label.toLowerCase().includes(q) ||
          new Date(batch.savedAt).toDateString().toLowerCase().includes(q) ||
          batch.rows.some((r) => r.domain.includes(q) || r.companyName.toLowerCase().includes(q)),
        )
        .slice(0, 5),
    [batches, q],
  );
  const accountHits = useMemo(() => {
    if (!q) return [];
    const out: Array<{ batch: SavedWeeklyBatch; company: string; domain: string; verdict: string }> = [];
    for (const batch of batches) {
      for (const r of batch.rows) {
        if (r.status !== "done") continue;
        if (r.domain.includes(q) || r.companyName.toLowerCase().includes(q)) {
          out.push({ batch, company: r.companyName, domain: r.domain, verdict: r.verdict });
        }
        if (out.length >= 6) break;
      }
      if (out.length >= 6) break;
    }
    return out;
  }, [batches, q]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-start justify-center bg-ink/30 p-4 pt-24"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="animate-scale-in w-full max-w-lg overflow-hidden rounded-xl border border-border bg-surface shadow-[0_12px_32px_rgba(17,17,16,0.16)]"
      >
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-subtle" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search accounts, batches, sections…"
            aria-label="Search accounts, batches, sections"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle"
          />
          <kbd className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {accountHits.length > 0 && (
            <div className="mb-2">
              <div className="px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Accounts</div>
              {accountHits.map((hit) => (
                <button
                  key={`${hit.batch.id}-${hit.domain}`}
                  type="button"
                  onClick={() => {
                    onOpenBatch(hit.batch);
                    onClose();
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-ink transition hover:bg-canvas"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    <span className="truncate font-bold">{hit.company}</span>
                    <span className="truncate font-mono text-[10px] text-ink-subtle">{hit.domain}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">{hit.verdict}</span>
                </button>
              ))}
            </div>
          )}
          {batchHits.length > 0 && (
            <div className="mb-2">
              <div className="px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Saved batches</div>
              {batchHits.map(({ batch }) => (
                <button
                  key={batch.id}
                  type="button"
                  onClick={() => {
                    onOpenBatch(batch);
                    onClose();
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-ink transition hover:bg-canvas"
                >
                  <span className="min-w-0 truncate">{batch.offer || "Untitled batch"}</span>
                  <span className="shrink-0 font-mono text-[10px] text-ink-subtle">
                    {new Date(batch.savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                </button>
              ))}
            </div>
          )}
          {sectionHits.length > 0 && (
            <div>
              <div className="px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Sections</div>
              {sectionHits.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onNavigate(s.id);
                    onClose();
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-ink transition hover:bg-canvas"
                >
                  <span className="truncate">{s.label}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-ink-subtle" />
                </button>
              ))}
            </div>
          )}
          {accountHits.length === 0 && batchHits.length === 0 && sectionHits.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-ink-subtle">No matches for &ldquo;{query}&rdquo;.</p>
          )}
        </div>
      </div>
    </div>
  );
}
