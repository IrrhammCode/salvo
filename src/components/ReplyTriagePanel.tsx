"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2, MessageSquareReply, RotateCcw, ShieldAlert } from "lucide-react";
import type { FounderOutcomeStatus } from "@/lib/types";
import type { ReplyClassification, ReplyTriageResult } from "@/lib/reply-triage";
import { logActivity } from "@/lib/activity";
import { loadWorkspace } from "@/lib/workspace";

const STORAGE_KEY = "salvo_reply_triage_v1";

interface StoredTriage {
  replyText: string;
  result: ReplyTriageResult;
  appliedStatus?: FounderOutcomeStatus;
  suppressed?: boolean;
}

type TriageStore = Record<string, StoredTriage>;

function loadStore(): TriageStore {
  try {
    if (typeof window === "undefined") return {};
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    return raw && typeof raw === "object" ? (raw as TriageStore) : {};
  } catch {
    return {};
  }
}

function saveEntry(domain: string, entry: StoredTriage | null) {
  try {
    if (typeof window === "undefined") return;
    const store = loadStore();
    if (entry) store[domain.toLowerCase()] = entry;
    else delete store[domain.toLowerCase()];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage failures
  }
}

const BADGE_CLASS: Record<ReplyClassification, string> = {
  interested: "border-emerald-300 bg-emerald-50 text-emerald-900",
  not_now: "border-amber-300 bg-amber-50 text-amber-900",
  not_interested: "border-stone-300 bg-stone-100 text-stone-800",
  unsubscribe: "border-red-300 bg-red-50 text-red-800",
  unclear: "border-border bg-surface text-ink",
};

interface ReplyTriagePanelProps {
  domain: string;
  companyName: string;
  outcome: FounderOutcomeStatus;
  onApplyStatus: (status: FounderOutcomeStatus) => void;
  onSuppress?: () => void;
}

export function ReplyTriagePanel({
  domain,
  companyName,
  outcome,
  onApplyStatus,
  onSuppress,
}: ReplyTriagePanelProps) {
  const [replyText, setReplyText] = useState("");
  const [result, setResult] = useState<ReplyTriageResult | null>(null);
  const [appliedStatus, setAppliedStatus] = useState<FounderOutcomeStatus | undefined>(undefined);
  const [suppressedByTriage, setSuppressedByTriage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stored = loadStore()[domain.toLowerCase()];
    if (stored) {
      setReplyText(stored.replyText);
      setResult(stored.result);
      setAppliedStatus(stored.appliedStatus);
      setSuppressedByTriage(Boolean(stored.suppressed));
    } else {
      setReplyText("");
      setResult(null);
      setAppliedStatus(undefined);
      setSuppressedByTriage(false);
    }
    setError(null);
    setCopied(false);
  }, [domain]);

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
        }),
      });
      const data = (await res.json()) as ReplyTriageResult & { error?: string };
      if (!res.ok || data.error) {
        setError(data.error || "Triage failed — try again.");
        return;
      }
      setResult(data);
      setAppliedStatus(undefined);
      setSuppressedByTriage(false);
      saveEntry(domain, { replyText: text, result: data });
    } catch {
      setError("Network error — check the server and try again.");
    } finally {
      setLoading(false);
    }
  };

  const copyDraft = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.draftReply);
      setCopied(true);
      setTimeout(() => setCopied((c) => (c ? false : c)), 1600);
    } catch {
      // clipboard unavailable
    }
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
    saveEntry(domain, {
      replyText,
      result,
      appliedStatus: result.suggestedStatus,
      suppressed: didSuppress || suppressedByTriage,
    });
  };

  const clear = () => {
    setReplyText("");
    setResult(null);
    setAppliedStatus(undefined);
    setSuppressedByTriage(false);
    setError(null);
    saveEntry(domain, null);
  };

  return (
    <div className="rounded-lg border border-border bg-canvas p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <MessageSquareReply className="h-3.5 w-3.5" />
          Reply triage
        </div>
        {(replyText || result) && (
          <button
            type="button"
            onClick={clear}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Clear
          </button>
        )}
      </div>
      <p className="mb-2 text-[11px] leading-relaxed text-ink-muted">
        Got a reply? Paste it here — Salvo classifies it, drafts your response, and updates the
        outcome (unsubscribe / not-interested suppresses the domain).
      </p>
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

      {result && (
        <div className="mt-3 rounded-md border border-border bg-surface p-2.5" aria-live="polite">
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

          <div className="mt-2 rounded-md border border-border bg-canvas p-2.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                Suggested reply
              </span>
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
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">{result.draftReply}</p>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={applyStatus}
              disabled={appliedStatus === result.suggestedStatus && (!result.shouldSuppress || suppressedByTriage)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check className="h-3 w-3" />
              Apply: mark {result.suggestedStatus === "lost" ? "Lost" : "Replied"}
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
      )}
    </div>
  );
}
