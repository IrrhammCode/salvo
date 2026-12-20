"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { WARMUP_GUIDE, type SenderHealthResult } from "@/lib/sender-health";
import { sendPacingStats, type PacingStats } from "@/lib/threads";

const STORAGE_KEY = "salvo_sender_domain_v1";

export function SenderHealthCard() {
  const [domain, setDomain] = useState("");
  const [selector, setSelector] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SenderHealthResult | null>(null);
  const [pacing, setPacing] = useState<PacingStats | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setDomain(saved);
    } catch {
      // ignore
    }
    setPacing(sendPacingStats());
    const refresh = () => setPacing(sendPacingStats());
    window.addEventListener("salvo-thread-change", refresh);
    return () => window.removeEventListener("salvo-thread-change", refresh);
  }, []);

  const check = async () => {
    const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      // ignore
    }
    try {
      const res = await fetch("/api/dns-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: clean, dkimSelector: selector.trim() || undefined }),
      });
      const data = (await res.json()) as SenderHealthResult & { error?: string };
      if (!res.ok || data.error) {
        setError(data.error || "DNS check failed — try again.");
        setResult(null);
        return;
      }
      setResult(data);
    } catch {
      setError("Network error — check the server and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-bold tracking-tight text-ink">
        Sender health (deliverability)
      </h2>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
        Checks your sending domain&apos;s DNS — MX, SPF, DKIM, DMARC — via DNS-over-HTTPS. Gmail and
        Yahoo require authentication, and most cold email lands in spam because one of these four is
        missing. Salvo never sends email; this tells you if your mailbox is set up to reach the inbox.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="sender-domain" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Sending domain
          </label>
          <input
            id="sender-domain"
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void check();
            }}
            placeholder="e.g. yourdomain.com or outbound.yourdomain.com"
            className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
          />
        </div>
        <div className="w-40">
          <label htmlFor="sender-selector" className="mb-1 block whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            DKIM selector
          </label>
          <input
            id="sender-selector"
            type="text"
            value={selector}
            onChange={(e) => setSelector(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void check();
            }}
            placeholder="optional · google"
            className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
          />
        </div>
        <button
          type="button"
          onClick={() => void check()}
          disabled={domain.trim().length < 3 || loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
          {loading ? "Checking DNS…" : "Check DNS"}
        </button>
      </div>
      {error && <p className="mt-2 text-[11px] font-semibold text-red-700">{error}</p>}

      {result && (
        <div className="mt-3 rounded-lg border border-border bg-canvas p-3" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-ink">{result.domain}</span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
                result.verdict === "ready"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-amber-300 bg-amber-50 text-amber-900"
              }`}
            >
              {result.verdict === "ready" ? "Ready to send" : "Needs work"}
            </span>
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {result.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-xs leading-relaxed">
                {c.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" />
                )}
                <span>
                  <span className="font-bold text-ink">{c.label}</span>
                  <span className="text-ink-muted"> — {c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
          {result.recommendations.length > 0 && (
            <div
              className={`mt-2.5 rounded-md border px-2.5 py-2 ${
                result.verdict === "ready"
                  ? "border-border bg-surface"
                  : "border-amber-200 bg-amber-50"
              }`}
            >
              <div
                className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                  result.verdict === "ready" ? "text-ink-subtle" : "text-amber-900"
                }`}
              >
                {result.verdict === "ready" ? "Optional polish" : "Fix next"}
              </div>
              <ul
                className={`mt-1 list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed ${
                  result.verdict === "ready" ? "text-ink-muted" : "text-amber-950"
                }`}
              >
                {result.recommendations.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {pacing && (
        <div className="mt-3 rounded-lg border border-border bg-canvas px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              Sending pace · from logged threads
            </span>
            <span className="font-mono text-[11px] text-ink">
              Sent today <strong className="tabular-nums">{pacing.today}</strong> · last 7 days{" "}
              <strong className="tabular-nums">{pacing.last7Days}</strong>
            </span>
          </div>
          <div className="mt-2 flex items-end gap-1.5" aria-hidden="true">
            {pacing.perDay.map((d) => {
              const max = Math.max(1, ...pacing.perDay.map((x) => x.count));
              const h = Math.max(3, Math.round((d.count / max) * 28));
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className={`w-full rounded-sm ${d.count > 0 ? "bg-ink" : "bg-border"}`}
                    style={{ height: `${h}px` }}
                    title={`${d.date}: ${d.count}`}
                  />
                  <span className="font-mono text-[8px] text-ink-subtle">{d.date.slice(8)}</span>
                </div>
              );
            })}
          </div>
          <p
            className={`mt-1.5 text-[11px] leading-relaxed ${
              pacing.today > 40 ? "font-semibold text-amber-800" : "text-ink-muted"
            }`}
          >
            {pacing.today > 40
              ? `${pacing.today} sends today is over the 40/day ceiling — pause and let the mailbox recover.`
              : "Daily guide: week 1 → 10–15, week 2 → 20–25, then ≤ 40. Every email you log (Contacted, Mark sent, Log reply) counts here."}
          </p>
        </div>
      )}

      <details className="mt-3 rounded-lg border border-border bg-canvas px-3 py-2">
        <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          Sending rhythm &amp; warmup guide
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-muted">
          {WARMUP_GUIDE.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
