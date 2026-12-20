"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { SendViaSmtpButton } from "@/components/SendViaSmtpButton";

interface Status {
  smtp: { configured: boolean; from: string | null };
  imap: { configured: boolean };
  crm: { configured: boolean };
}

const ENV_HINTS = {
  smtp: "SMTP_HOST · SMTP_PORT · SMTP_USER · SMTP_PASS · SMTP_FROM",
  imap: "IMAP_HOST · IMAP_PORT · IMAP_USER · IMAP_PASS",
  crm: "HUBSPOT_ACCESS_TOKEN",
};

export function IntegrationsCard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [testTo, setTestTo] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/send-email").then((r) => r.json()),
      fetch("/api/sync-replies").then((r) => r.json()),
      fetch("/api/crm-sync").then((r) => r.json()),
    ])
      .then(([smtp, imap, crm]) => {
        if (cancelled) return;
        setStatus({
          smtp: { configured: Boolean(smtp.configured), from: smtp.from ?? null },
          imap: { configured: Boolean(imap.configured) },
          crm: { configured: Boolean(crm.configured) },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({ smtp: { configured: false, from: null }, imap: { configured: false }, crm: { configured: false } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows: Array<{ id: keyof typeof ENV_HINTS; label: string; configured: boolean; detail: string }> = [
    {
      id: "smtp",
      label: "Email sending (SMTP)",
      configured: Boolean(status?.smtp.configured),
      detail: status?.smtp.configured
        ? `Sending as ${status.smtp.from} — “Send via SMTP” buttons appear on drafts and replies.`
        : "Optional. Configure to send Email 1 and replies straight from Salvo through your own mailbox.",
    },
    {
      id: "imap",
      label: "Reply sync (IMAP)",
      configured: Boolean(status?.imap.configured),
      detail: status?.imap.configured
        ? "Mailbox connected — use “Sync replies” in Today to import prospect replies into threads and auto-triage."
        : "Optional. Configure to pull prospect replies from your mailbox into conversation threads automatically.",
    },
    {
      id: "crm",
      label: "CRM sync (HubSpot)",
      configured: Boolean(status?.crm.configured),
      detail: status?.crm.configured
        ? "Connected — “Push to HubSpot” appears on every account with a contact email."
        : "Optional. Configure a HubSpot private app token to upsert contacts with their Salvo outcome.",
    },
  ];

  return (
    <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-bold tracking-tight text-ink">Integrations (optional)</h2>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
        Salvo works fully local without any of these. Add credentials to <code className="font-mono">.env.local</code> and
        restart to unlock real sending, mailbox reply sync, and CRM push.
      </p>
      {status === null ? (
        <p className="mt-3 font-mono text-[11px] text-ink-subtle">Checking integration status…</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-2 rounded-lg border border-border bg-canvas px-3 py-2">
              {r.configured ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              ) : (
                <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-ink">{r.label}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${
                      r.configured
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-border bg-surface text-ink-muted"
                    }`}
                  >
                    {r.configured ? "Connected" : "Not configured"}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{r.detail}</p>
                {!r.configured && (
                  <p className="mt-0.5 font-mono text-[10px] text-ink-subtle">{ENV_HINTS[r.id]}</p>
                )}
                {r.id === "smtp" && r.configured && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      aria-label="SMTP test recipient"
                      type="email"
                      value={testTo}
                      onChange={(e) => setTestTo(e.target.value)}
                      placeholder="you@yourdomain.com"
                      className="w-56 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink outline-none focus:border-ink"
                    />
                    <SendViaSmtpButton
                      to={testTo.trim() || undefined}
                      subject="Salvo SMTP test"
                      body="This is a test email sent from Salvo through your SMTP mailbox. If you received it, sending is configured correctly."
                      label="Send test email"
                      onSent={() => {}}
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
