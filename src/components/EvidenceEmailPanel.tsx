"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Link2, Loader2, Mail } from "lucide-react";
import {
  extractReferencedSignalIds,
  parseEmailEvidenceSegments,
  stripSignalMarkers,
} from "@/lib/evidence-markup";
import type { EvidenceSignal, RowRunStatus } from "@/lib/types";

interface EvidenceEmailPanelProps {
  rowId: string;
  status: RowRunStatus;
  emailSubject: string;
  emailBody: string;
  signals: EvidenceSignal[];
  copied: boolean;
  onCopyEmail: (cleanText: string) => void;
}

export function EvidenceEmailPanel({
  rowId,
  status,
  emailSubject,
  emailBody,
  signals,
  copied,
  onCopyEmail,
}: EvidenceEmailPanelProps) {
  const [hoveredSignalId, setHoveredSignalId] = useState<number | null>(null);
  const [pinnedSignalId, setPinnedSignalId] = useState<number | null>(null);

  const activeSignalId = hoveredSignalId ?? pinnedSignalId;

  const segments = useMemo(
    () => parseEmailEvidenceSegments(emailBody, signals),
    [emailBody, signals],
  );

  const referencedIds = useMemo(
    () => new Set(extractReferencedSignalIds(emailBody, signals)),
    [emailBody, signals],
  );

  const cleanEmailBody = useMemo(() => stripSignalMarkers(emailBody), [emailBody]);
  const hasInteractiveLink = segments.some((s) => s.type === "signal");

  const togglePin = (id: number) => {
    setPinnedSignalId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-4">
      {/* Cold Email with Interactive Signal Highlights */}
      <div className="rounded-lg border border-border bg-surface p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <Mail className="h-3.5 w-3.5" />
            <span>First Email</span>
            {hasInteractiveLink && (
              <span className="hidden items-center gap-1 rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium normal-case text-accent sm:inline-flex">
                <Link2 className="h-2.5 w-2.5" />
                Click highlight to trace source
              </span>
            )}
          </div>

          {cleanEmailBody && (
            <button
              type="button"
              onClick={() =>
                onCopyEmail(
                  emailSubject
                    ? `Subject: ${emailSubject}\n\n${cleanEmailBody}`
                    : cleanEmailBody,
                )
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
            >
              {copied ? (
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
          )}
        </div>

        {emailSubject || emailBody ? (
          <div className="space-y-2">
            {emailSubject && (
              <div className="border-b border-border pb-2 text-xs">
                <span className="font-mono text-ink-subtle">Subject: </span>
                <span className="font-semibold text-ink">{emailSubject}</span>
              </div>
            )}

            <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
              {segments.map((seg, i) => {
                if (seg.type === "text") {
                  return <span key={`${rowId}-t-${i}`}>{seg.text}</span>;
                }
                const isLit = activeSignalId === seg.signalId;
                return (
                  <button
                    key={`${rowId}-s-${i}`}
                    type="button"
                    onMouseEnter={() => setHoveredSignalId(seg.signalId)}
                    onMouseLeave={() => setHoveredSignalId(null)}
                    onClick={() => togglePin(seg.signalId)}
                    className={`inline cursor-pointer rounded px-1 py-0.5 text-left font-medium transition ${
                      isLit
                        ? "bg-accent text-white shadow-xs"
                        : "bg-accent-soft text-ink underline decoration-accent/70 decoration-2 underline-offset-2 hover:bg-accent/15"
                    }`}
                    title={`Grounded in Evidence Signal #${seg.signalId} — click to pin`}
                  >
                    {seg.text}
                    <sup
                      className={`ml-0.5 font-mono text-[9px] font-bold ${
                        isLit ? "text-white/90" : "text-accent"
                      }`}
                    >
                      [{seg.signalId}]
                    </sup>
                  </button>
                );
              })}
              {status === "streaming" && (
                <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-accent align-middle" />
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 py-4 text-xs text-ink-subtle">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Waiting for live crawl &amp; Fireworks stream…
          </div>
        )}
      </div>

      {/* Grounded Evidence Chain */}
      {signals.length > 0 && (
        <div className="rounded-lg border border-border bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Evidence Chain ({signals.length} pulled from live site)
            </span>
            {pinnedSignalId !== null && (
              <button
                type="button"
                onClick={() => setPinnedSignalId(null)}
                className="cursor-pointer font-mono text-[10px] text-ink-subtle underline hover:text-ink"
              >
                Clear highlight
              </button>
            )}
          </div>

          <div className="space-y-2">
            {signals.map((sig) => {
              const isHighlighted = activeSignalId === sig.id;
              const isReferenced = referencedIds.has(sig.id);

              return (
                <div
                  key={sig.id}
                  onMouseEnter={() => setHoveredSignalId(sig.id)}
                  onMouseLeave={() => setHoveredSignalId(null)}
                  onClick={() => togglePin(sig.id)}
                  className={`cursor-pointer rounded-md border p-2.5 text-xs transition ${
                    isHighlighted
                      ? "border-accent bg-accent-soft/75 ring-2 ring-accent/25"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono text-[10px] font-bold ${
                          isHighlighted
                            ? "bg-accent text-white"
                            : "bg-ink text-canvas"
                        }`}
                      >
                        {sig.id}
                      </span>
                      <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-ink-muted">
                        {sig.source}
                      </span>
                    </div>

                    {isReferenced && (
                      <span
                        className={`font-mono text-[10px] font-medium ${
                          isHighlighted ? "text-accent" : "text-emerald-700"
                        }`}
                      >
                        {isHighlighted ? "Active in email" : "Cited in email"}
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 font-medium leading-snug text-ink">
                    &ldquo;{sig.quote}&rdquo;
                  </p>
                  {sig.whyItMatters && (
                    <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                      {sig.whyItMatters}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
