"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { EvidenceEmailPanel } from "@/components/EvidenceEmailPanel";
import { HonestyChecklist } from "@/components/HonestyChecklist";
import { ScoreBreakdownPanel } from "@/components/ScoreBreakdownPanel";
import { ScoreRing } from "@/components/ScoreRing";
import { DomainIcon } from "@/components/DomainIcon";
import { extractContactHints, extractPhoneHints, extractSocialLinks } from "@/lib/contact-extract";
import { getContactPerson } from "@/lib/contacts";
import { CrmPushButton } from "@/components/CrmPushButton";
import { rankContactHints } from "@/lib/contact-quality";
import { ReplyTriagePanel } from "@/components/ReplyTriagePanel";
import { AccountNotesPanel } from "@/components/AccountNotesPanel";
import { SiteChangeNote } from "@/components/SiteChangeNote";
import { ContactPersonCard } from "@/components/ContactPersonCard";
import { StatusChain } from "@/components/StatusChain";
import { logOutboundEmail } from "@/lib/threads";
import { logActivity } from "@/lib/activity";
import { ANGLE_OPTIONS, type AngleId, type BatchRowResult, type FounderOutcomeStatus } from "@/lib/types";

interface AccountNodeDrawerProps {
  row: BatchRowResult | null;
  outcome: FounderOutcomeStatus;
  onSetOutcome: (row: BatchRowResult, status: FounderOutcomeStatus) => void;
  suppressed?: boolean;
  onToggleSuppressed?: (domain: string, on: boolean, label?: string) => void;
  onUpdateDraft?: (
    rowId: string,
    patch: Partial<{
      emailSubject: string;
      emailBody: string;
      followupDay3: string;
      followupDay7: string;
      linkedinDm: string;
    }>,
  ) => void;
  onRunSingleRow?: (
    row: BatchRowResult,
    opts?: { angle?: AngleId; manualNote?: string; forceRecrawl?: boolean },
  ) => void;
  onClose: () => void;
}

/**
 * Slide-over inspector for a node on the canvas. Reuses the existing
 * ScoreBreakdown, EvidenceEmail, HonestyChecklist panels and the shared
 * StatusChain so behavior stays identical to the sections view.
 */
export function AccountNodeDrawer({
  row,
  outcome,
  onSetOutcome,
  suppressed = false,
  onToggleSuppressed,
  onUpdateDraft,
  onRunSingleRow,
  onClose,
}: AccountNodeDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualNote, setManualNote] = useState("");
  const [editingDm, setEditingDm] = useState(false);
  const [dmDraft, setDmDraft] = useState("");

  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [row, onClose]);

  useEffect(() => {
    setCopiedKey(null);
    setManualNote("");
    setEditingDm(false);
  }, [row?.id]);

  if (!row) return null;

  const copy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard may be unavailable in headless/embedded contexts.
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-40 flex justify-end bg-ink/25"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Account inspector — ${row.companyName}`}
        className="animate-slide-in-right flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-[-8px_0_24px_rgba(17,17,16,0.10)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <DomainIcon domain={row.domain} size={26} />
              <h2 className="truncate text-base font-bold text-ink">
                {row.companyName}
              </h2>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
                  row.verdict === "contact"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : row.verdict === "consider"
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-stone-300 bg-stone-100 text-stone-700"
                }`}
              >
                {row.verdict}
              </span>
            </div>
            <a
              href={`https://${row.domain}`}
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-xs text-ink-subtle hover:text-ink"
            >
              <Globe className="h-3 w-3 shrink-0" />
              <span className="truncate">{row.domain}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
          <div className="flex shrink-0 items-start gap-3">
            <div className="text-right">
              <ScoreRing score={row.icpScore} verdict={row.verdict} size={52} />
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-subtle">
                {(row.inferenceMs / 1000).toFixed(2)}s
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-canvas text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          {row.status === "done" && row.verdictReason && (
            <p className="rounded-md bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink-muted">
              {row.verdict === "skip" && row.disqualifyingSignal
                ? `Skip — ${row.disqualifyingSignal}`
                : row.verdictReason}
            </p>
          )}

          {(row.status === "blocked" || row.status === "error") && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <div className="font-bold">
                {row.status === "blocked"
                  ? "Automated crawl blocked on this domain"
                  : "Row generation failed"}
              </div>
              <p className="mt-1 text-amber-900">
                {row.crawlErrorReason || row.errorMessage}
              </p>
              <label
                htmlFor="canvas-manual-note"
                className="mt-3 block text-[10px] font-bold uppercase tracking-wider text-amber-900"
              >
                Manual fallback note (1–2 sentences)
              </label>
              <textarea
                id="canvas-manual-note"
                rows={3}
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder={`Paste what ${row.domain} does or a detail you noticed so Salvo can judge & draft without crawling.`}
                className="mt-1 w-full resize-none rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-xs leading-relaxed text-ink outline-none focus:border-ink"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={manualNote.trim().length < 10}
                  onClick={() => onRunSingleRow?.(row, { manualNote })}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  Judge &amp; Draft From Note
                </button>
                <button
                  type="button"
                  onClick={() => onRunSingleRow?.(row, { forceRecrawl: true })}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-[11px] font-bold text-ink transition hover:border-ink"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry Live Crawl
                </button>
              </div>
            </div>
          )}

          {row.status === "done" && (
            <div>
              <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                Re-angle just this account (~1s)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ANGLE_OPTIONS.map((opt) => {
                  const active = row.angle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onRunSingleRow?.(row, { angle: opt.id })}
                      className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-bold transition ${
                        active
                          ? "border-ink bg-ink text-canvas"
                          : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {row.status === "done" &&
            (() => {
              const hints = rankContactHints(extractContactHints(row));
              if (hints.length === 0) return null;
              return (
                <div className="rounded-lg border border-border bg-canvas p-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                    Contact hints found on crawled pages · not verified
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {hints.map((h) => (
                      <span
                        key={h.email}
                        title={h.detail}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          h.severity === "warn"
                            ? "border-amber-300 bg-amber-50 text-amber-900"
                            : h.severity === "ok"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-border bg-surface text-ink"
                        }`}
                      >
                        {h.email}
                        <span className="ml-1 text-[9px] uppercase opacity-70">{h.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

          {row.status === "done" && row.verdict !== "skip" && (
            <div className="rounded-lg border border-border bg-canvas p-3">
              <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                Log outcome (local only)
              </div>
              <StatusChain
                subject={row.companyName}
                status={outcome}
                onChange={(next) => onSetOutcome(row, next)}
              />
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "meeting", label: "Meeting booked" },
                    { id: "won", label: "Won" },
                    { id: "lost", label: "Lost" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={outcome === st.id}
                    onClick={() => {
                      onSetOutcome(row, st.id);
                      if (st.id === "lost") onToggleSuppressed?.(row.domain, true, row.companyName);
                    }}
                    className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                      outcome === st.id
                        ? st.id === "lost"
                          ? "border-red-700 bg-red-700 text-white"
                          : "border-emerald-700 bg-emerald-700 text-white"
                        : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onSetOutcome(row, "lost");
                    onToggleSuppressed?.(row.domain, true, row.companyName);
                    logActivity(row.domain, "suppress", "Email bounced — marked Lost + suppressed");
                  }}
                  className="cursor-pointer rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] font-bold text-ink-muted transition hover:border-red-400 hover:text-red-700"
                >
                  Bounced
                </button>
              </div>
              {(() => {
                const cp = getContactPerson(row.domain);
                const email =
                  cp.email.trim() ||
                  rankContactHints(extractContactHints(row))[0]?.email ||
                  "";
                return (
                  <div className="mt-2">
                    <CrmPushButton
                      domain={row.domain}
                      companyName={row.companyName}
                      outcome={outcome}
                      angle={row.angle}
                      icpScore={row.icpScore}
                      verdict={row.verdict}
                      email={email}
                      name={cp.name}
                      title={cp.title}
                      phone={cp.phone}
                      note={row.verdictReason}
                    />
                  </div>
                );
              })()}
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-border pt-2 text-[11px] font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={suppressed}
                  onChange={(e) => onToggleSuppressed?.(row.domain, e.target.checked, row.companyName)}
                  className="h-3.5 w-3.5 accent-ink"
                />
                Do not contact again (suppress permanently)
              </label>
            </div>
          )}

          {row.status === "done" && row.verdict !== "skip" && (
            <ReplyTriagePanel
              key={`triage-${row.id}`}
              domain={row.domain}
              companyName={row.companyName}
              outcome={outcome}
              initialSubject={row.emailSubject}
              initialBody={row.emailBody}
              toEmail={
                getContactPerson(row.domain).email.trim() ||
                rankContactHints(extractContactHints(row))[0]?.email ||
                ""
              }
              onApplyStatus={(st) => onSetOutcome(row, st)}
              onSuppress={() => onToggleSuppressed?.(row.domain, true, row.companyName)}
            />
          )}

          {row.status === "done" && (
            <>
              <SiteChangeNote domain={row.domain} />
              <ContactPersonCard
                domain={row.domain}
                emailHints={extractContactHints(row)}
                phoneHints={extractPhoneHints(row)}
                socials={extractSocialLinks(row)}
              />
            </>
          )}

          {row.scoreBreakdown && (
            <ScoreBreakdownPanel
              key={`canvas-score-${row.id}`}
              breakdown={row.scoreBreakdown}
              defaultOpen
            />
          )}

          {row.status === "done" && (
            <>
              <EvidenceEmailPanel
                key={`canvas-evidence-${row.id}`}
                rowId={row.id}
                status={row.status}
                verdict={row.verdict}
                emailSubject={row.emailSubject}
                emailSubjectAlt={row.emailSubjectAlt}
                emailBody={row.emailBody}
                followupDay3={row.followupDay3}
                followupDay7={row.followupDay7}
                signals={row.signals}
                crawledPages={row.crawledPages}
                copiedKey={copiedKey}
                onCopyText={(key, clean) => void copy(key, clean)}
                onUpdateDraft={(patch) => onUpdateDraft?.(row.id, patch)}
              />
              <HonestyChecklist
                emailSubject={row.emailSubject}
                emailBody={row.emailBody}
                followupDay3={row.followupDay3}
                followupDay7={row.followupDay7}
                signals={row.signals}
                verdict={row.verdict}
                crawledContextText={row.crawledContextText}
              />
              <AccountNotesPanel key={`notes-${row.id}`} domain={row.domain} />

              <div className="rounded-lg border border-border bg-surface p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    <MessageSquare className="h-3.5 w-3.5" />
                    LinkedIn DM
                  </div>
                  <div className="flex items-center gap-1.5">
                    {editingDm ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateDraft?.(row.id, { linkedinDm: dmDraft });
                            setEditingDm(false);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-ink bg-ink px-2 py-0.5 text-[11px] font-bold text-canvas"
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDm(false)}
                          aria-label="Cancel DM edit"
                          className="inline-flex cursor-pointer items-center rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </>
                    ) : (
                      <>
                        {onUpdateDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              setDmDraft(row.linkedinDm);
                              setEditingDm(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                          >
                            Edit
                          </button>
                        )}
                        {row.linkedinDm && (
                          <button
                            type="button"
                            onClick={() => void copy(`canvas-dm-${row.id}`, row.linkedinDm)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                          >
                            {copiedKey === `canvas-dm-${row.id}` ? (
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
                        {row.linkedinDm && (
                          <button
                            type="button"
                            onClick={() => {
                              logOutboundEmail(row.domain, { step: "linkedin", body: row.linkedinDm });
                              logActivity(row.domain, "contact", "LinkedIn DM logged as sent");
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:border-ink hover:text-ink"
                          >
                            Log as sent
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {editingDm ? (
                  <textarea
                    aria-label="Edit LinkedIn DM"
                    rows={4}
                    value={dmDraft}
                    onChange={(e) => setDmDraft(e.target.value)}
                    className="w-full resize-y rounded-md border border-border bg-canvas px-2.5 py-2 text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
                  />
                ) : (
                  <p className="text-[13px] leading-relaxed text-ink">
                    {row.linkedinDm || (
                      <span className="text-xs text-ink-subtle">
                        No DM drafted for this account.
                      </span>
                    )}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
