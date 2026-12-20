"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  MessageSquareReply,
  Send,
  ShieldAlert,
} from "lucide-react";
import type { FounderOutcomeStatus } from "@/lib/types";
import {
  ALL_REPLY_CLASSES,
  REPLY_LABELS,
  nextStepFor,
  statusFor,
  type ReplyClassification,
  type ReplyTriageResult,
} from "@/lib/reply-triage";
import {
  addReminder,
  daysFromNow,
  getReminder,
  removeReminder,
  type Reminder,
} from "@/lib/reminders";
import {
  attachInboundTriage,
  getThread,
  logOutboundEmail,
  logOutboundReply,
  recordInboundReply,
  threadHistoryForPrompt,
  THREAD_STEP_LABELS,
  type ThreadMessage,
} from "@/lib/threads";
import { logActivity } from "@/lib/activity";
import { SendViaSmtpButton } from "@/components/SendViaSmtpButton";
import { loadWorkspace } from "@/lib/workspace";

const BADGE_CLASS: Record<ReplyClassification, string> = {
  interested: "border-emerald-300 bg-emerald-50 text-emerald-900",
  not_now: "border-amber-300 bg-amber-50 text-amber-900",
  not_interested: "border-stone-300 bg-stone-100 text-stone-800",
  unsubscribe: "border-red-300 bg-red-50 text-red-800",
  out_of_office: "border-stone-300 bg-stone-100 text-stone-700",
  referral: "border-accent-border bg-accent-soft text-accent",
  unclear: "border-border bg-surface text-ink",
};

const STATUS_ACTION_LABEL: Partial<Record<FounderOutcomeStatus, string>> = {
  lost: "Lost",
  replied: "Replied",
  contacted: "Contacted",
  meeting: "Meeting booked",
  won: "Won",
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

interface ReplyTriagePanelProps {
  domain: string;
  companyName: string;
  outcome: FounderOutcomeStatus;
  /** First-touch email for this account, so the thread can be started from here. */
  initialSubject?: string;
  initialBody?: string;
  /** Recipient for real SMTP sending (contact person email or best hint). */
  toEmail?: string;
  onApplyStatus: (status: FounderOutcomeStatus) => void;
  onSuppress?: () => void;
}

export function ReplyTriagePanel({
  domain,
  companyName,
  outcome,
  initialSubject,
  initialBody,
  toEmail,
  onApplyStatus,
  onSuppress,
}: ReplyTriagePanelProps) {
  const [thread, setThread] = useState<ThreadMessage[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [replyText, setReplyText] = useState("");
  const [result, setResult] = useState<ReplyTriageResult | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [sentLogged, setSentLogged] = useState(false);
  const [appliedStatus, setAppliedStatus] = useState<FounderOutcomeStatus | undefined>(undefined);
  const [suppressedByTriage, setSuppressedByTriage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reminder, setReminder] = useState<Reminder | null>(null);

  const refresh = useCallback(() => {
    setThread(getThread(domain));
  }, [domain]);

  useEffect(() => {
    refresh();
    setReplyText("");
    setResult(null);
    setReplyDraft("");
    setSentLogged(false);
    setAppliedStatus(undefined);
    setSuppressedByTriage(false);
    setError(null);
    setCopied(false);
    setExpanded({});
    setReminder(getReminder(domain));
  }, [domain, refresh]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ domain?: string }>).detail;
      if (!detail?.domain || detail.domain === domain.toLowerCase()) refresh();
    };
    window.addEventListener("salvo-thread-change", handler);
    return () => window.removeEventListener("salvo-thread-change", handler);
  }, [domain, refresh]);

  const hasOutbound = thread.some((m) => m.direction === "out");

  const logFirstEmail = () => {
    if (!initialBody) return;
    logOutboundEmail(domain, { step: "day0", subject: initialSubject, body: initialBody });
    logActivity(domain, "note", "Email 1 logged as sent");
    refresh();
  };

  const handleEmail1SentViaSmtp = () => {
    logFirstEmail();
    if (outcome === "none") onApplyStatus("contacted");
    logActivity(domain, "contact", `Email 1 sent via SMTP to ${toEmail || "contact"}`);
  };

  const handleReplySentViaSmtp = () => {
    logReplySent();
    logActivity(domain, "contact", `Reply sent via SMTP to ${toEmail || "contact"}`);
  };

  const triage = async () => {
    const text = replyText.trim();
    if (text.length < 2 || loading) return;
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const ws = loadWorkspace();
      const res = await fetch("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replyText: text,
          companyName,
          offer: ws.defaults.offer,
          senderName: ws.compliance.senderName,
          history: threadHistoryForPrompt(domain, 8),
        }),
      });
      const data = (await res.json()) as ReplyTriageResult & { error?: string };
      if (!res.ok || data.error) {
        setError(data.error || "Triage failed — try again.");
        return;
      }
      const inbound = recordInboundReply(domain, text);
      if (inbound) attachInboundTriage(domain, inbound.id, data);
      logActivity(domain, "note", `Reply received & triaged as ${data.label}`);
      refresh();
      setResult(data);
      setReplyDraft(data.draftReply);
      setReplyText("");
      setSentLogged(false);
      setAppliedStatus(undefined);
      setSuppressedByTriage(false);
    } catch {
      setError("Network error — check the server and try again.");
    } finally {
      setLoading(false);
    }
  };

  const copyDraft = async () => {
    const text = replyDraft.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied((c) => (c ? false : c)), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const logReplySent = () => {
    const text = replyDraft.trim();
    if (text.length < 2) return;
    logOutboundReply(domain, text);
    logActivity(domain, "note", `Reply sent (${result?.label ?? "reply"})`);
    refresh();
    setSentLogged(true);
  };

  const applyStatus = () => {
    if (!result) return;
    onApplyStatus(result.suggestedStatus);
    setAppliedStatus(result.suggestedStatus);
    let didSuppress = false;
    if (result.shouldSuppress && onSuppress) {
      onSuppress();
      didSuppress = true;
      setSuppressedByTriage(true);
    }
    logActivity(
      domain,
      "note",
      `Reply triaged as ${result.label} — status set to ${result.suggestedStatus}${didSuppress ? ", domain suppressed" : ""}`,
    );
  };

  const overrideClass = (cls: ReplyClassification) => {
    if (!result || result.classification === cls) return;
    const { suggestedStatus, shouldSuppress } = statusFor(cls);
    const next: ReplyTriageResult = {
      ...result,
      classification: cls,
      label: REPLY_LABELS[cls],
      nextStep: nextStepFor(cls),
      suggestedStatus,
      shouldSuppress,
    };
    setResult(next);
    setAppliedStatus(undefined);
    setSuppressedByTriage(false);
    // Re-attach the corrected triage to the latest inbound message in the thread.
    const lastInbound = [...thread].reverse().find((m) => m.direction === "in");
    if (lastInbound) attachInboundTriage(domain, lastInbound.id, next);
    refresh();
    logActivity(domain, "note", `Reply triage corrected to ${REPLY_LABELS[cls]}`);
  };

  const setRemind = (days: number) => {
    if (!result) return;
    const r = addReminder(domain, {
      companyName,
      dueAt: daysFromNow(days),
      note: `${REPLY_LABELS[result.classification]}: ${result.summary}`.slice(0, 240),
    });
    if (r) {
      setReminder(r);
      logActivity(domain, "note", `Reconnect reminder set for ${new Date(r.dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`);
    }
  };

  const clearReminder = () => {
    removeReminder(domain);
    setReminder(null);
    logActivity(domain, "note", "Reconnect reminder removed");
  };

  return (
    <div className="rounded-lg border border-border bg-canvas p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <MessageSquareReply className="h-3.5 w-3.5" />
          Conversation · reply triage
        </div>
        {thread.length > 0 && (
          <span className="font-mono text-[10px] text-ink-subtle">{thread.length} msg</span>
        )}
      </div>

      {initialBody && !hasOutbound && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          <SendViaSmtpButton
            to={toEmail}
            subject={initialSubject || "Quick note"}
            body={initialBody}
            label="Send Email 1 via SMTP"
            onSent={handleEmail1SentViaSmtp}
            showMissingHint
          />
        </div>
      )}

      {/* -------- Conversation history -------- */}
      {thread.length === 0 ? (
        <div className="mb-2.5 rounded-md border border-dashed border-border bg-surface px-2.5 py-2 text-[11px] leading-relaxed text-ink-muted">
          No conversation logged yet.{" "}
          {initialBody && !hasOutbound ? (
            <>
              Mark <strong>Contacted</strong> to log Email 1, or{" "}
              <button
                type="button"
                onClick={logFirstEmail}
                className="cursor-pointer font-bold text-ink underline decoration-border underline-offset-2 hover:decoration-ink"
              >
                log Email 1 as sent
              </button>{" "}
              to start the thread.
            </>
          ) : (
            <>Paste the prospect&apos;s reply below — the AI reads this thread as context.</>
          )}
        </div>
      ) : (
        <div className="mb-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              Conversation history
            </span>
            {initialBody && !hasOutbound && (
              <button
                type="button"
                onClick={logFirstEmail}
                className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
              >
                Log Email 1 as sent
              </button>
            )}
          </div>
          <ol className="space-y-1.5">
            {thread.map((m) => {
              const long = m.body.length > 300;
              const isOpen = Boolean(expanded[m.id]);
              const shown = long && !isOpen ? `${m.body.slice(0, 300).trimEnd()}…` : m.body;
              const stepLabel =
                m.direction === "out"
                  ? m.step === "reply"
                    ? "Your reply"
                    : (THREAD_STEP_LABELS[m.step] ?? m.step)
                  : "Reply received";
              return (
                <li
                  key={m.id}
                  className={`rounded-md border px-2.5 py-2 ${
                    m.direction === "in"
                      ? "border-accent-border bg-accent-soft/40"
                      : "border-border bg-surface"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                    {m.direction === "out" ? (
                      <ArrowUpRight className="h-3 w-3 text-ink-muted" />
                    ) : (
                      <ArrowDownLeft className="h-3 w-3 text-accent" />
                    )}
                    <span className="font-bold uppercase tracking-wide text-ink">
                      {stepLabel}
                    </span>
                    {m.direction === "out" && m.subject && (
                      <span className="truncate text-ink-muted">· {m.subject}</span>
                    )}
                    <span className="ml-auto text-ink-subtle">{formatWhen(m.at)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink">
                    {shown}
                  </p>
                  {long && (
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [m.id]: !isOpen }))}
                      className="mt-0.5 inline-flex cursor-pointer items-center gap-0.5 text-[10px] font-bold text-ink-muted hover:text-ink"
                    >
                      {isOpen ? (
                        <>
                          <ChevronUp className="h-3 w-3" /> Show less
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3 w-3" /> Show full message
                        </>
                      )}
                    </button>
                  )}
                  {m.direction === "in" && m.triage && (
                    <div className="mt-1.5 border-t border-border pt-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${BADGE_CLASS[m.triage.classification]}`}
                        >
                          {m.triage.label}
                        </span>
                        <span className="font-mono text-[9px] text-ink-subtle">
                          AI · {m.triage.confidence} confidence
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink">
                        {m.triage.summary}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                        <span className="font-bold uppercase tracking-wider text-ink-subtle">
                          Next ·{" "}
                        </span>
                        {m.triage.nextStep}
                      </p>
                      {m.triage.draftReply && m.triage.draftReply !== replyDraft && (
                        <details className="mt-1">
                          <summary className="cursor-pointer font-mono text-[10px] font-bold text-ink-muted hover:text-ink">
                            AI suggested reply
                          </summary>
                          <p className="mt-1 whitespace-pre-wrap rounded border border-border bg-canvas px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                            {m.triage.draftReply}
                          </p>
                        </details>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* -------- Paste a reply -------- */}
      <textarea
        aria-label="Prospect reply text"
        value={replyText}
        onChange={(e) => setReplyText(e.target.value)}
        rows={3}
        placeholder="Paste the prospect's reply…"
        className="w-full resize-y rounded-md border border-border bg-surface px-2.5 py-2 text-xs leading-relaxed text-ink outline-none focus:border-ink"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void triage()}
          disabled={replyText.trim().length < 2 || loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <MessageSquareReply className="h-3 w-3" />}
          {loading ? "Triaging…" : "Triage reply"}
        </button>
        {error && <span className="text-[11px] font-semibold text-red-700">{error}</span>}
      </div>

      {/* -------- Triage result + editable reply -------- */}
      {result && (
        <div className="mt-3 rounded-md border border-border bg-surface p-2.5" aria-live="polite">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${BADGE_CLASS[result.classification]}`}
              >
                {result.label}
              </span>
              <span className="font-mono text-[10px] text-ink-subtle">
                {result.confidence} confidence · {result.source === "fireworks" ? "model" : "rules"}
                {typeof result.elapsedMs === "number" ? ` · ${(result.elapsedMs / 1000).toFixed(1)}s` : ""}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink">{result.summary}</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
              <span className="font-bold uppercase tracking-wider text-ink-subtle">Next step · </span>
              {result.nextStep}
            </p>

            {sentLogged ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[10px] font-bold text-emerald-800">
                <Check className="h-3 w-3" />
                Reply logged as sent — the thread now has it
              </p>
            ) : (
              <div className="mt-2 rounded-md border border-border bg-canvas p-2.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor={`reply-draft-${domain}`}
                    className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle"
                  >
                    Your reply (editable)
                  </label>
                  <button
                    type="button"
                    onClick={() => void copyDraft()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink transition hover:border-ink"
                  >
                    {copied ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id={`reply-draft-${domain}`}
                  aria-label="Suggested reply draft"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  rows={4}
                  className="w-full resize-y rounded border border-border bg-surface px-2 py-1.5 text-xs leading-relaxed text-ink outline-none focus:border-ink"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={logReplySent}
                    disabled={replyDraft.trim().length < 2}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink bg-canvas px-2 py-1 text-[11px] font-bold text-ink transition hover:bg-ink hover:text-canvas disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    Log reply as sent
                  </button>
                  <SendViaSmtpButton
                    to={toEmail}
                    subject={initialSubject ? `Re: ${initialSubject}` : "Re: your note"}
                    body={replyDraft}
                    label="Send reply via SMTP"
                    onSent={handleReplySentViaSmtp}
                    showMissingHint
                  />
                </div>
              </div>
            )}

            {/* Manual override when the model got the class wrong */}
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                Wrong class?
              </span>
              {ALL_REPLY_CLASSES.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  aria-pressed={result.classification === cls}
                  onClick={() => overrideClass(cls)}
                  className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide transition ${
                    result.classification === cls
                      ? "border-ink bg-ink text-canvas"
                      : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                  }`}
                >
                  {REPLY_LABELS[cls]}
                </button>
              ))}
            </div>

            {/* Reconnect reminder for "not now" replies (sequence is stopped, lead isn't lost) */}
            {(result.classification === "not_now" || reminder) && (
              <div className="mt-2 rounded-md border border-border bg-canvas px-2.5 py-2">
                {reminder ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-ink">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                        Reminder ·{" "}
                      </span>
                      reconnect{" "}
                      <strong>
                        {new Date(reminder.dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </strong>{" "}
                      — shows up in Today when due.
                    </span>
                    <button
                      type="button"
                      onClick={clearReminder}
                      className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                      Remind me
                    </span>
                    {[
                      { label: "In 2 weeks", days: 14 },
                      { label: "In 1 month", days: 30 },
                      { label: "In 3 months", days: 90 },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setRemind(opt.days)}
                        className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink transition hover:border-ink"
                      >
                        {opt.label}
                      </button>
                    ))}
                    <span className="text-[10px] text-ink-muted">— resurfaces in Today on that date.</span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyStatus}
                disabled={
                  appliedStatus === result.suggestedStatus &&
                  (!result.shouldSuppress || suppressedByTriage)
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="h-3 w-3" />
                Apply: mark {STATUS_ACTION_LABEL[result.suggestedStatus] ?? result.suggestedStatus}
                {result.shouldSuppress ? " + suppress" : ""}
              </button>
              {appliedStatus && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700">
                  <Check className="h-3 w-3" />
                  Applied · outcome is now {outcome === "none" ? appliedStatus : outcome}
                  {suppressedByTriage ? " · suppressed" : ""}
                </span>
              )}
              {result.shouldSuppress && !suppressedByTriage && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                  <ShieldAlert className="h-3 w-3" />
                  Do not contact again after this.
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
