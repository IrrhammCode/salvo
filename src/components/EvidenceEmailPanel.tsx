"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Link2, Loader2, Mail, Pencil, X } from "lucide-react";
import {
  extractReferencedSignalIds,
  parseEmailEvidenceSegments,
  stripSignalMarkers,
} from "@/lib/evidence-markup";
import { appendComplianceFooter } from "@/lib/compliance";
import { lintSubjectLine } from "@/lib/subject-lint";
import type { CrawledPage, EvidenceSignal, RowRunStatus, RowVerdict } from "@/lib/types";

type TouchTab = "day0" | "day3" | "day7";

interface EvidenceEmailPanelProps {
  rowId: string;
  status: RowRunStatus;
  verdict: RowVerdict;
  emailSubject: string;
  emailSubjectAlt?: string;
  emailBody: string;
  followupDay3: string;
  followupDay7: string;
  signals: EvidenceSignal[];
  crawledPages?: CrawledPage[];
  copiedKey: string | null;
  onCopyText: (key: string, cleanText: string) => void;
  onUpdateDraft?: (patch: {
    emailSubject?: string;
    emailBody?: string;
    followupDay3?: string;
    followupDay7?: string;
  }) => void;
}

export function EvidenceEmailPanel({
  rowId,
  status,
  verdict,
  emailSubject,
  emailSubjectAlt,
  emailBody,
  followupDay3,
  followupDay7,
  signals,
  crawledPages = [],
  copiedKey,
  onCopyText,
  onUpdateDraft,
}: EvidenceEmailPanelProps) {
  const [activeTab, setActiveTab] = useState<TouchTab>("day0");
  const [hoveredSignalId, setHoveredSignalId] = useState<number | null>(null);
  const [pinnedSignalId, setPinnedSignalId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const activeSignalId = hoveredSignalId ?? pinnedSignalId;

  const effectiveTab: TouchTab = verdict === "skip" ? "day0" : activeTab;

  const activeRawText =
    effectiveTab === "day0"
      ? emailBody
      : effectiveTab === "day3"
        ? followupDay3
        : followupDay7;

  const segments = useMemo(
    () => parseEmailEvidenceSegments(activeRawText, signals),
    [activeRawText, signals],
  );

  const referencedIds = useMemo(() => {
    const all = [
      ...extractReferencedSignalIds(emailBody, signals),
      ...extractReferencedSignalIds(followupDay3, signals),
      ...extractReferencedSignalIds(followupDay7, signals),
    ];
    return new Set(all);
  }, [emailBody, followupDay3, followupDay7, signals]);

  const cleanEmailBody = useMemo(() => stripSignalMarkers(emailBody), [emailBody]);
  const cleanDay3 = useMemo(() => stripSignalMarkers(followupDay3), [followupDay3]);
  const cleanDay7 = useMemo(() => stripSignalMarkers(followupDay7), [followupDay7]);
  const hasInteractiveLink = segments.some((s) => s.type === "signal");
  const hasFollowups = verdict !== "skip" && (cleanDay3.length > 0 || cleanDay7.length > 0);

  const activeCleanText =
    effectiveTab === "day0" ? cleanEmailBody : effectiveTab === "day3" ? cleanDay3 : cleanDay7;

  useEffect(() => {
    setEditing(false);
  }, [rowId, effectiveTab]);

  const startEdit = () => {
    setDraftSubject(emailSubject);
    setDraftBody(activeCleanText);
    setEditing(true);
  };

  const saveEdit = () => {
    if (!onUpdateDraft) return;
    if (effectiveTab === "day0") {
      const patch: { emailSubject?: string; emailBody?: string } = {};
      if (draftSubject !== emailSubject) patch.emailSubject = draftSubject;
      if (draftBody !== cleanEmailBody) patch.emailBody = draftBody;
      if (Object.keys(patch).length > 0) onUpdateDraft(patch);
    } else if (effectiveTab === "day3" && draftBody !== cleanDay3) {
      onUpdateDraft({ followupDay3: draftBody });
    } else if (effectiveTab === "day7" && draftBody !== cleanDay7) {
      onUpdateDraft({ followupDay7: draftBody });
    }
    setEditing(false);
  };

  const togglePin = (id: number) => {
    const next = pinnedSignalId === id ? null : id;
    setPinnedSignalId(next);
    if (next !== null) {
      // Bring the matching Evidence Card into view on smaller screens / long pages
      requestAnimationFrame(() => {
        cardRefs.current[next]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  };

  const handleCopyActive = () => {
    if (effectiveTab === "day0") {
      const body = appendComplianceFooter(cleanEmailBody);
      onCopyText(
        `email-${rowId}-day0`,
        emailSubject ? `Subject: ${emailSubject}\n\n${body}` : body,
      );
    } else if (effectiveTab === "day3") {
      onCopyText(`email-${rowId}-day3`, appendComplianceFooter(cleanDay3));
    } else {
      onCopyText(`email-${rowId}-day7`, appendComplianceFooter(cleanDay7));
    }
  };

  const handleCopyFullSequence = () => {
    const parts = [
      `--- EMAIL 1 (TODAY) ---\nSubject: ${emailSubject}\n\n${appendComplianceFooter(cleanEmailBody)}`,
    ];
    if (cleanDay3) {
      parts.push(`--- DAY 3 FOLLOW-UP ---\n${appendComplianceFooter(cleanDay3)}`);
    }
    if (cleanDay7) {
      parts.push(`--- DAY 7 FOLLOW-UP ---\n${appendComplianceFooter(cleanDay7)}`);
    }
    onCopyText(`seq-${rowId}`, parts.join("\n\n"));
  };

  const activeCopyKey = `email-${rowId}-${effectiveTab}`;
  const pageUrlBySource: Record<string, string> = {};
  for (const page of crawledPages) {
    if (page.url && !pageUrlBySource[page.source]) {
      pageUrlBySource[page.source] = page.url;
    }
  }

  return (
    <div className="space-y-4">
      {/* 3-Touch Email Card with Interactive Signal Highlights */}
      <div className="rounded-lg border border-border bg-surface p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-accent" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink">
              3-Touch Outreach
            </span>
            <div className="inline-flex rounded-md border border-border bg-canvas p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveTab("day0")}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                  effectiveTab === "day0"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-subtle hover:text-ink"
                }`}
              >
                Email 1
              </button>
              <button
                type="button"
                disabled={verdict === "skip"}
                onClick={() => setActiveTab("day3")}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  effectiveTab === "day3"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-subtle hover:text-ink"
                }`}
              >
                Day 3
              </button>
              <button
                type="button"
                disabled={verdict === "skip"}
                onClick={() => setActiveTab("day7")}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  effectiveTab === "day7"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-subtle hover:text-ink"
                }`}
              >
                Day 7
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {hasFollowups && (
              <button
                type="button"
                onClick={handleCopyFullSequence}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
              >
                {copiedKey === `seq-${rowId}` ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied 3-Touch
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy 3-Touch
                  </>
                )}
              </button>
            )}

            {stripSignalMarkers(activeRawText) && (
              <button
                type="button"
                onClick={handleCopyActive}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
              >
                {copiedKey === activeCopyKey ? (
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
            {onUpdateDraft && verdict !== "skip" && status === "done" && (
              editing ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-save-draft="true"
                    onClick={saveEdit}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-ink bg-ink px-2 py-0.5 text-[11px] font-bold text-canvas"
                  >
                    <Check className="h-3 w-3" />
                    Save draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    aria-label="Cancel edit"
                    className="inline-flex cursor-pointer items-center rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-edit-draft="true"
                  onClick={startEdit}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:border-ink hover:text-ink"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
              )
            )}
          </div>
        </div>

        {hasInteractiveLink && (
          <div className="mb-2 inline-flex items-center gap-1 rounded bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-medium text-accent">
            <Link2 className="h-2.5 w-2.5" />
            Hover or click highlighted phrase to trace its live website source
          </div>
        )}

        {effectiveTab === "day0" && editing ? (
          <div className="mb-2 border-b border-border pb-2">
            <label htmlFor={`subject-${rowId}`} className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              Subject
            </label>
            <input
              id={`subject-${rowId}`}
              type="text"
              value={draftSubject}
              onChange={(e) => setDraftSubject(e.target.value)}
              className="mt-1 w-full rounded-md border border-border bg-canvas px-2 py-1 text-xs font-bold text-ink outline-none focus:border-ink"
            />
            <SubjectLintHint subject={draftSubject} />
          </div>
        ) : effectiveTab === "day0" && emailSubject ? (
          <div className="mb-2 border-b border-border pb-2 text-xs">
            <div>
              <span className="font-mono text-ink-subtle">Subject: </span>
              <span className="font-bold text-ink">{emailSubject}</span>
            </div>
            <SubjectLintHint subject={emailSubject} />
            {emailSubjectAlt && emailSubjectAlt !== emailSubject && (
              <div className="mt-1.5 rounded-md border border-border bg-canvas px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                    Alt subject
                  </span>
                  <span className="text-[11px] font-medium text-ink">{emailSubjectAlt}</span>
                  {onUpdateDraft && (
                    <button
                      type="button"
                      onClick={() => onUpdateDraft({ emailSubject: emailSubjectAlt })}
                      className="ml-auto cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                    >
                      Use as subject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCopyText(`alt-subject-${rowId}`, emailSubjectAlt)}
                    className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                  >
                    {copiedKey === `alt-subject-${rowId}` ? "Copied" : "Copy"}
                  </button>
                </div>
                <SubjectLintHint subject={emailSubjectAlt} />
              </div>
            )}
          </div>
        ) : null}

        {effectiveTab !== "day0" && (
          <div className="mb-2 border-b border-border pb-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
            {effectiveTab === "day3"
              ? "Day 3 follow-up · Fresh grounded angle (never 'just bumping')"
              : "Day 7 follow-up · Low-friction close"}
          </div>
        )}

        {editing ? (
          <textarea
            aria-label="Edit draft text"
            rows={7}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            className="w-full resize-y rounded-md border border-border bg-canvas px-2.5 py-2 text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
          />
        ) : activeRawText ? (
          <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
            {segments.map((seg, i) => {
              if (seg.type === "text") {
                return <span key={`${rowId}-${activeTab}-t-${i}`}>{seg.text}</span>;
              }
              const isLit = activeSignalId === seg.signalId;
              return (
                <button
                  key={`${rowId}-${activeTab}-s-${i}`}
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
                    className={`ml-0.5 font-mono text-[9px] font-bold tabular-nums ${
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
        ) : (
          <div className="flex items-center gap-2 py-4 text-xs text-ink-subtle">
            {status === "streaming" || status === "crawling" || status === "queued" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Waiting for live crawl &amp; Fireworks stream…
              </>
            ) : verdict === "skip" && activeTab !== "day0" ? (
              <span>Follow-ups skipped — account disqualified to protect your week.</span>
            ) : (
              <span>No draft generated for this touch.</span>
            )}
          </div>
        )}

        {verdict === "skip" && status === "done" && (
          <div className="mt-2.5 rounded border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-mono text-[10px] text-stone-600">
            Day-3 and Day-7 follow-ups intentionally omitted because this account is marked Skip.
          </div>
        )}
      </div>

      {/* Grounded Evidence Chain */}
      {signals.length > 0 && (
        <div className="rounded-lg border border-border bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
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
                  ref={(el) => {
                    cardRefs.current[sig.id] = el;
                  }}
                  onMouseEnter={() => setHoveredSignalId(sig.id)}
                  onMouseLeave={() => setHoveredSignalId(null)}
                  onClick={() => togglePin(sig.id)}
                  className={`cursor-pointer rounded-md border p-2.5 text-xs transition ${
                    isHighlighted
                      ? "border-accent bg-accent-soft ring-2 ring-accent/40 shadow-[0_1px_3px_rgba(229,77,31,0.18)]"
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
                      <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-muted">
                        {sig.source}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {pageUrlBySource[sig.source] && (
                        <a
                          href={pageUrlBySource[sig.source]}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[9px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                        >
                          Open live page
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                      {isReferenced && (
                        <span
                          className={`font-mono text-[10px] font-medium ${
                            isHighlighted ? "text-accent" : "text-emerald-700"
                          }`}
                        >
                          {isHighlighted ? "Active in draft" : "Cited in sequence"}
                        </span>
                      )}
                    </div>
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

/**
 * Live subject-line lint shown right under the subject field: character/word
 * count against the 36–50 char mobile window plus any spam/cliché warnings.
 */
function SubjectLintHint({ subject }: { subject: string }) {
  const lint = useMemo(() => lintSubjectLine(subject), [subject]);
  if (!subject.trim()) return null;
  const warns = lint.issues.filter((i) => i.severity === "warn");
  if (warns.length === 0) {
    return (
      <div className="mt-1 font-mono text-[10px] text-emerald-700">
        {lint.charCount} chars · {lint.wordCount} words — fits mobile, no spam triggers
      </div>
    );
  }
  return (
    <div className="mt-1 flex items-start gap-1 font-mono text-[10px] leading-relaxed text-amber-800">
      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
      <span>
        {lint.charCount} chars · {lint.wordCount} words — {warns[0].detail}
        {warns.length > 1 ? ` (+${warns.length - 1} more)` : ""}
      </span>
    </div>
  );
}
