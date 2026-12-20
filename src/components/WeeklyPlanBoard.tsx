"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Globe,
  MessageSquare,
  Play,
  X,
} from "lucide-react";
import { EvidenceEmailPanel } from "@/components/EvidenceEmailPanel";
import { DomainIcon } from "@/components/DomainIcon";
import { formatShortDate, followupDue, nextWeekday } from "@/lib/dates";
import { buildWeeklyMarkdown, triggerDownload } from "@/lib/export";
import { HonestyChecklist } from "@/components/HonestyChecklist";
import { ScoreBreakdownPanel } from "@/components/ScoreBreakdownPanel";
import type { AngleMemoryStore } from "@/lib/angle-memory";
import {
  assignWeeklySlots,
  buildOutboundCsv,
  triggerCsvDownload,
} from "@/lib/csv";
import { stripSignalMarkers } from "@/lib/evidence-markup";
import { appendComplianceFooter } from "@/lib/compliance";
import type { SavedWeeklyBatch } from "@/lib/workspace";
import type {
  BatchRowResult,
  FounderOutcomeStatus,
  RowVerdict,
  WeeklySlot,
} from "@/lib/types";

interface WeeklyPlanBoardProps {
  batch: SavedWeeklyBatch | null;
  memoryStore: AngleMemoryStore;
  onSetOutcome: (row: BatchRowResult, status: FounderOutcomeStatus) => void;
  onRunPreset: (presetId: string) => void;
  onUpdateRowDraft?: (
    rowId: string,
    patch: Partial<{
      emailSubject: string;
      emailBody: string;
      followupDay3: string;
      followupDay7: string;
      linkedinDm: string;
    }>,
  ) => void;
}

function VerdictTag({ verdict }: { verdict: RowVerdict }) {
  if (verdict === "contact") {
    return (
      <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-800">
        Contact
      </span>
    );
  }
  if (verdict === "consider") {
    return (
      <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-800">
        Consider
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-stone-700">
      Skip
    </span>
  );
}

function formatSavedLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function WeeklyPlanBoard({
  batch,
  memoryStore,
  onSetOutcome,
  onRunPreset,
  onUpdateRowDraft,
}: WeeklyPlanBoardProps) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const rows = batch?.rows ?? [];
  const slots = useMemo(() => assignWeeklySlots(rows), [rows]);

  const grouped = useMemo(() => {
    const today: BatchRowResult[] = [];
    const thursday: BatchRowResult[] = [];
    const skip: BatchRowResult[] = [];
    for (const row of rows) {
      const slot: WeeklySlot = slots[row.id] ?? "skip";
      if (slot === "today") today.push(row);
      else if (slot === "thursday") thursday.push(row);
      else skip.push(row);
    }
    today.sort((a, b) => b.icpScore - a.icpScore);
    thursday.sort((a, b) => b.icpScore - a.icpScore);
    return { today, thursday, skip };
  }, [rows, slots]);

  const selectedRow = useMemo(
    () => rows.find((r) => r.id === selectedRowId) ?? null,
    [rows, selectedRowId],
  );

  // Esc closes the Account Inspector drawer
  useEffect(() => {
    if (!selectedRowId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedRowId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedRowId]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard may be unavailable in some contexts; ignore cleanly
    }
  };

  const qualifiedRows = useMemo(
    () =>
      rows
        .filter((r) => r.status === "done" && r.verdict !== "skip")
        .sort((a, b) => b.icpScore - a.icpScore),
    [rows],
  );

  const markedContactedToday = grouped.today.filter((r) => {
    const status = memoryStore.outcomes[r.domain.toLowerCase()]?.status;
    return status === "contacted" || status === "replied";
  }).length;
  const tuesdayProgressPct =
    grouped.today.length > 0
      ? Math.round((markedContactedToday / grouped.today.length) * 100)
      : 0;

  const handleExportCsv = () => {
    if (qualifiedRows.length === 0) return;
    const compliantRows = qualifiedRows.map((r) => ({
      ...r,
      emailBody: r.emailBody ? appendComplianceFooter(r.emailBody) : r.emailBody,
      followupDay3: r.followupDay3 ? appendComplianceFooter(r.followupDay3) : r.followupDay3,
      followupDay7: r.followupDay7 ? appendComplianceFooter(r.followupDay7) : r.followupDay7,
    }));
    const csv = buildOutboundCsv(compliantRows, slots);
    triggerCsvDownload(
      csv,
      `salvo-weekly-plan-no-skips-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  const handleCopyQualified = () => {
    if (qualifiedRows.length === 0) return;
    const text = qualifiedRows
      .map((r) => {
        const slot = slots[r.id] === "today" ? "TODAY (TUE)" : "THURSDAY";
        return [
          `=== ${r.companyName} (${r.domain}) · ${r.icpScore}/100 · ${slot} ===`,
          `Subject: ${r.emailSubject}`,
          appendComplianceFooter(stripSignalMarkers(r.emailBody)),
          r.followupDay3
            ? `\n[Day 3 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay3))}`
            : "",
          r.followupDay7
            ? `\n[Day 7 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay7))}`
            : "",
          r.linkedinDm ? `\n[LinkedIn DM]\n${r.linkedinDm}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");
    void copyText("wk-copy-qualified", text);
  };

  if (!batch || rows.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 sm:px-6">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">Weekly Plan</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Your Tuesday wave, Thursday wave, and skips — laid out as a 3-column board.
          </p>
        </div>
        <div className="animate-scale-in flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted">
            <CalendarDays className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-base font-bold tracking-tight text-ink">
            No weekly batch loaded yet
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
            Fill the setup form with your offer and 10 domains, run the batch, and
            Salvo will organize those accounts into Today (Tuesday), Thursday Wave,
            and Skip Entirely — with no invented history.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onRunPreset("")}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
            >
              <Play className="h-3 w-3 fill-current" />
              Fill setup form (~5s)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderCard = (row: BatchRowResult) => {
    const outcomeEntry = memoryStore.outcomes[row.domain.toLowerCase()];
    const outcome: FounderOutcomeStatus = outcomeEntry ? outcomeEntry.status : "none";
    const topSignal = row.signals[0];
    return (
      <button
        key={row.id}
        type="button"
        onClick={() => setSelectedRowId(row.id)}
        className="flex w-full cursor-pointer flex-col rounded-lg border border-border bg-surface p-3 text-left transition hover:border-ink"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <DomainIcon domain={row.domain} size={24} className="mt-0.5" />
            <div className="min-w-0">
            <div className="truncate text-sm font-bold text-ink">
              {row.companyName}
            </div>
            <div className="truncate font-mono text-[11px] text-ink-subtle">
              {row.domain}
            </div>
            </div>
          </div>
          <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-ink">
            {row.status === "done" ? row.icpScore : "—"}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <VerdictTag verdict={row.verdict} />
          {outcome === "replied" && (
            <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
              Replied
            </span>
          )}
          {outcome === "contacted" && (
            <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[10px] font-medium text-canvas">
              Contacted
            </span>
          )}
          {(() => {
            if (outcome === "none") return null;
            const entry = memoryStore.outcomes[row.domain.toLowerCase()];
            const due = followupDue(entry?.updatedAt).label;
            if (!due) return null;
            return (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                {due}
              </span>
            );
          })()}
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-muted">
          {row.verdict === "skip" && row.disqualifyingSignal
            ? row.disqualifyingSignal
            : row.verdictReason || "No verdict reason available."}
        </p>

        {topSignal && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
              {topSignal.source}
            </span>
            <span className="truncate text-ink-muted">&ldquo;{topSignal.quote}&rdquo;</span>
          </div>
        )}
      </button>
    );
  };

  const tuesdayDate = nextWeekday(2);
  const thursdayDate = nextWeekday(4);

  const columns: Array<{
    key: WeeklySlot;
    title: string;
    helper: string;
    items: BatchRowResult[];
    icon: React.ReactNode;
    tone: string;
  }> = [
    {
      key: "today",
      title: `Today (Tuesday, ${formatShortDate(tuesdayDate)})`,
      helper: "Top 3 worth your first shot",
      items: grouped.today,
      icon: <CalendarDays className="h-3.5 w-3.5 text-accent" />,
      tone: "bg-surface",
    },
    {
      key: "thursday",
      title: `Thursday Wave (${formatShortDate(thursdayDate)})`,
      helper: "Qualified follow-on wave",
      items: grouped.thursday,
      icon: <Clock className="h-3.5 w-3.5 text-ink-muted" />,
      tone: "bg-surface",
    },
    {
      key: "skip",
      title: "Skip Entirely",
      helper: "Save your shot — no follow-ups drafted",
      items: grouped.skip,
      icon: <Ban className="h-3.5 w-3.5 text-stone-500" />,
      tone: "bg-surface-subtle",
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">Weekly Plan</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
            {batch.presetTag ?? "Custom batch"} · saved {formatSavedLabel(batch.savedAt)}{" "}
            · Your local workspace. Click any account to inspect the
            evidence, score equation, and follow-ups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-md border border-border bg-surface px-2 py-1 font-mono tabular-nums text-ink-muted">
            {grouped.today.length} Tue · {grouped.thursday.length} Thu ·{" "}
            {grouped.skip.length} skip
          </span>
          <button
            type="button"
            onClick={handleCopyQualified}
            disabled={qualifiedRows.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copiedKey === "wk-copy-qualified" ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                Copied {qualifiedRows.length} qualified
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy Qualified
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              batch &&
              triggerDownload(
                buildWeeklyMarkdown(batch),
                `salvo-weekly-plan-${batch.savedAt.slice(0, 10)}.md`,
                "text/markdown",
              )
            }
            disabled={qualifiedRows.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={qualifiedRows.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-ink px-2.5 py-1.5 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            Export CSV (No Skips)
          </button>
        </div>
      </div>

      {/* Tuesday execution progress — strictly from real local outcome marks */}
      <div className="rounded-xl border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
              Tuesday execution
            </span>
            <span className="font-mono text-xs tabular-nums text-ink">
              {markedContactedToday} of {grouped.today.length} Tuesday shots
              marked contacted
            </span>
          </div>
          <span className="font-mono text-[11px] font-medium tabular-nums text-ink-muted">
            {tuesdayProgressPct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Tuesday shots marked contacted"
          aria-valuemin={0}
          aria-valuemax={grouped.today.length}
          aria-valuenow={markedContactedToday}
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle"
        >
          <div
            className="bar-grow h-full rounded-full bg-accent transition-all duration-500"
            style={{ width: `${tuesdayProgressPct}%` }}
          />
        </div>
        <p className="mt-1.5 font-mono text-[10px] text-ink-subtle">
          Strictly from your local Contacted / Replied marks — nothing seeded.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {columns.map((col, colIdx) => (
          <section
            key={col.key}
            className={`animate-fade-up stagger-${colIdx + 1} flex min-w-0 flex-col gap-2.5 rounded-xl border border-border p-3.5 ${col.tone}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {col.icon}
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-ink">
                    {col.title}
                  </h2>
                  <p className="text-[11px] text-ink-subtle">{col.helper}</p>
                </div>
              </div>
              <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
                {col.items.length}
              </span>
            </div>
            {col.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border-strong px-3 py-6 text-center text-[11px] text-ink-subtle">
                No accounts in this lane for this batch.
              </div>
            ) : (
              <div className="flex flex-col gap-2">{col.items.map(renderCard)}</div>
            )}
          </section>
        ))}
      </div>

      {/* Right-side Account Inspector drawer */}
      {selectedRow && (
        <div
          className="animate-fade-in fixed inset-0 z-40 flex justify-end bg-ink/25"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedRowId(null);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Account inspector — ${selectedRow.companyName}`}
            className="animate-slide-in-right flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-[-8px_0_24px_rgba(17,17,16,0.10)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold text-ink">
                    {selectedRow.companyName}
                  </h2>
                  {selectedRow.status === "done" && (
                    <VerdictTag verdict={selectedRow.verdict} />
                  )}
                </div>
                <a
                  href={`https://${selectedRow.domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-xs text-ink-subtle hover:text-ink"
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span className="truncate">{selectedRow.domain}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {selectedRow.status === "done" && (
                  <span className="font-mono text-lg font-bold tabular-nums text-ink">
                    {selectedRow.icpScore}
                    <span className="text-[11px] font-normal text-ink-subtle">/100</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedRowId(null)}
                  aria-label="Close inspector"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-canvas text-ink-muted transition hover:border-ink hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-4">
                {selectedRow.status === "done" && selectedRow.verdictReason && (
                  <p className="rounded-md bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink-muted">
                    {selectedRow.verdict === "skip" && selectedRow.disqualifyingSignal
                      ? selectedRow.disqualifyingSignal
                      : selectedRow.verdictReason}
                  </p>
                )}

                {selectedRow.status === "done" && selectedRow.verdict !== "skip" && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Log outcome (local only)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(() => {
                        const current =
                          memoryStore.outcomes[selectedRow.domain.toLowerCase()]?.status ??
                          "none";
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onSetOutcome(
                                  selectedRow,
                                  current === "contacted" ? "none" : "contacted",
                                )
                              }
                              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
                                current === "contacted" || current === "replied"
                                  ? "border-ink bg-ink text-canvas"
                                  : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" />
                              Contacted
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSetOutcome(
                                  selectedRow,
                                  current === "replied" ? "contacted" : "replied",
                                )
                              }
                              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
                                current === "replied"
                                  ? "border-emerald-700 bg-emerald-700 text-white"
                                  : "border-border bg-canvas text-ink-muted hover:border-emerald-600 hover:text-emerald-800"
                              }`}
                            >
                              <MessageSquare className="h-2.5 w-2.5" />
                              Replied
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {selectedRow.scoreBreakdown && (
                  <ScoreBreakdownPanel
                    key={`wk-score-${selectedRow.id}`}
                    breakdown={selectedRow.scoreBreakdown}
                    defaultOpen={true}
                  />
                )}

                {selectedRow.status === "done" ? (
                  <>
                    <EvidenceEmailPanel
                      key={`wk-evidence-${selectedRow.id}`}
                      rowId={selectedRow.id}
                      status={selectedRow.status}
                      verdict={selectedRow.verdict}
                      emailSubject={selectedRow.emailSubject}
                      emailSubjectAlt={selectedRow.emailSubjectAlt}
                      emailBody={selectedRow.emailBody}
                      followupDay3={selectedRow.followupDay3}
                      followupDay7={selectedRow.followupDay7}
                      signals={selectedRow.signals}
                      crawledPages={selectedRow.crawledPages}
                      copiedKey={copiedKey}
                      onCopyText={(key, clean) => void copyText(key, clean)}
                      onUpdateDraft={(patch) => onUpdateRowDraft?.(selectedRow.id, patch)}
                    />
                    <HonestyChecklist
                      emailSubject={selectedRow.emailSubject}
                      emailBody={selectedRow.emailBody}
                      followupDay3={selectedRow.followupDay3}
                      followupDay7={selectedRow.followupDay7}
                      signals={selectedRow.signals}
                      verdict={selectedRow.verdict}
                      crawledContextText={selectedRow.crawledContextText}
                    />
                    <div className="rounded-lg border border-border bg-surface p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          <MessageSquare className="h-3.5 w-3.5" />
                          LinkedIn DM
                        </div>
                        {selectedRow.linkedinDm && (
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(`wk-dm-${selectedRow.id}`, selectedRow.linkedinDm)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                          >
                            {copiedKey === `wk-dm-${selectedRow.id}` ? (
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
                      <p className="text-[13px] leading-relaxed text-ink">
                        {selectedRow.linkedinDm || (
                          <span className="text-xs text-ink-subtle">
                            No DM drafted for this account.
                          </span>
                        )}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                    <div className="flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      This account did not finish in the saved batch
                    </div>
                    <p className="mt-1 text-amber-900">
                      {selectedRow.crawlErrorReason ||
                        selectedRow.errorMessage ||
                        "Open it in Sections → Results to retry live crawl or draft from a manual note."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
