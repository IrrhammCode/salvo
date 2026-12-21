"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Send } from "lucide-react";
import { loadIntegrations, smtpPayload } from "@/lib/integrations-store";

interface SendViaSmtpButtonProps {
  to?: string;
  subject: string;
  body: string;
  label: string;
  onSent: () => void;
  /** Show a subtle hint when SMTP is configured but the account has no email yet. */
  showMissingHint?: boolean;
  className?: string;
}

let envConfiguredCache: boolean | null = null;

/** Two-step "send via your SMTP mailbox" button — hidden when neither browser nor server SMTP is configured. */
export function SendViaSmtpButton({
  to,
  subject,
  body,
  label,
  onSent,
  showMissingHint = false,
  className = "",
}: SendViaSmtpButtonProps) {
  const [envConfigured, setEnvConfigured] = useState<boolean | null>(envConfiguredCache);
  const [localTick, setLocalTick] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const userConfigured = Boolean(loadIntegrations().smtp);
  const configured = userConfigured ? true : envConfigured;

  useEffect(() => {
    const bump = () => setLocalTick((t) => t + 1);
    window.addEventListener("salvo-integrations-change", bump);
    return () => window.removeEventListener("salvo-integrations-change", bump);
  }, []);

  useEffect(() => {
    if (envConfiguredCache !== null || userConfigured) return;
    let cancelled = false;
    fetch("/api/send-email")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        envConfiguredCache = Boolean(d.configured);
        if (!cancelled) setEnvConfigured(envConfiguredCache);
      })
      .catch(() => {
        if (!cancelled) setEnvConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userConfigured, localTick]);

  useEffect(() => {
    setConfirming(false);
    setStatus(null);
  }, [to, subject]);

  if (configured !== true) return null;
  if (!to) {
    if (!showMissingHint) return null;
    return (
      <span className="text-[10px] text-ink-subtle">Add a contact email to send via SMTP.</span>
    );
  }

  const send = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const smtp = smtpPayload();
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, subject, body, ...(smtp ? { smtp } : {}) }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatus({ ok: false, message: data.error || "Send failed." });
        return;
      }
      setConfirming(false);
      setStatus({ ok: true, message: `Sent to ${to}` });
      onSent();
    } catch {
      setStatus({ ok: false, message: "Network error — try again." });
    } finally {
      setLoading(false);
    }
  };

  if (confirming) {
    return (
      <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
        <span className="font-mono text-[10px] text-ink">Send to {to}?</span>
        <button
          type="button"
          onClick={() => void send()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-ink bg-ink px-2 py-0.5 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
          {loading ? "Sending…" : "Send now"}
        </button>
        <button
          type="button"
          onClick={() => {
            setStatus(null);
            setConfirming(false);
          }}
          disabled={loading}
          className="cursor-pointer rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
        >
          Cancel
        </button>
        {status && (
          <span
            role="alert"
            className={`inline-flex max-w-full items-center gap-1 break-words font-mono text-[10px] font-bold ${
              status.ok ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {status.ok && <Check className="h-3 w-3 shrink-0" />}
            {status.message}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => {
          setStatus(null);
          setConfirming(true);
        }}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink bg-canvas px-2 py-1 text-[11px] font-bold text-ink transition hover:bg-ink hover:text-canvas"
      >
        <Send className="h-3 w-3" />
        {label}
      </button>
      {status && (
        <span
          className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold ${
            status.ok ? "text-emerald-700" : "text-red-700"
          }`}
        >
          {status.ok && <Check className="h-3 w-3" />}
          {status.message}
        </span>
      )}
    </span>
  );
}
