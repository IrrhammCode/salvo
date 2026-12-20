"use client";

import { useEffect, useState } from "react";
import { Loader2, MailCheck, UserRound } from "lucide-react";
import { getContactPerson, saveContactPerson, type ContactPerson } from "@/lib/contacts";
import { classifyEmail, rankContactHints } from "@/lib/contact-quality";

interface ContactPersonCardProps {
  domain: string;
  emailHints?: string[];
  phoneHints?: string[];
  socials?: string[];
}

export function ContactPersonCard({ domain, emailHints = [], phoneHints = [], socials = [] }: ContactPersonCardProps) {
  const [contact, setContact] = useState<ContactPerson>(() => getContactPerson(domain));
  const [saved, setSaved] = useState(false);
  const [mxLoading, setMxLoading] = useState(false);
  const [mxResult, setMxResult] = useState<{ ok: boolean; note: string } | null>(null);

  const set = (patch: Partial<ContactPerson>) => {
    setContact((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  };

  const rankedHints = rankContactHints(emailHints);
  const bestHint = rankedHints[0];
  const emailQuality = contact.email.trim() ? classifyEmail(contact.email) : null;

  useEffect(() => {
    setMxResult(null);
  }, [contact.email, domain]);

  const checkMailboxDomain = async () => {
    const email = contact.email.trim();
    if (!email || mxLoading) return;
    setMxLoading(true);
    setMxResult(null);
    try {
      const res = await fetch("/api/email-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        validSyntax?: boolean;
        mxFound?: boolean;
        note?: string;
        error?: string;
      };
      if (!res.ok || data.error) {
        setMxResult({ ok: false, note: data.error || "Check failed — try again." });
      } else {
        setMxResult({
          ok: Boolean(data.validSyntax && data.mxFound),
          note: data.note || (data.mxFound ? "Domain accepts mail." : "No MX records — will bounce."),
        });
      }
    } catch {
      setMxResult({ ok: false, note: "Network error — check the server and try again." });
    } finally {
      setMxLoading(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-canvas p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
        <UserRound className="h-3.5 w-3.5" />
        Contact person (local)
      </div>
      {bestHint && !contact.email && (
        <button
          type="button"
          onClick={() => set({ email: bestHint.email })}
          title={bestHint.detail}
          className="mb-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-left transition hover:border-ink"
        >
          <span className="truncate font-mono text-[10px] text-ink">{bestHint.email}</span>
          <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-wide text-ink-muted">
            Use hint · {bestHint.label}
          </span>
        </button>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          aria-label="Contact name"
          type="text"
          value={contact.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="Name (e.g. Dana Ruiz)"
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-ink"
        />
        <input
          aria-label="Contact title"
          type="text"
          value={contact.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="Title (e.g. Owner)"
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-ink"
        />
        <input
          aria-label="Contact email"
          type="email"
          value={contact.email}
          onChange={(e) => set({ email: e.target.value })}
          placeholder="Email"
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-ink"
        />
        <input
          aria-label="Contact phone"
          type="text"
          value={contact.phone}
          onChange={(e) => set({ phone: e.target.value })}
          placeholder="Phone"
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-ink"
        />
      </div>
      {phoneHints.length > 0 && !contact.phone && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
            Phone hints
          </span>
          {phoneHints.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => set({ phone: p })}
              className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink transition hover:border-ink"
            >
              {p}
            </button>
          ))}
        </div>
      )}
      {socials.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
            Socials
          </span>
          {socials.map((u) => (
            <a
              key={u}
              href={u}
              target="_blank"
              rel="noopener noreferrer"
              className="max-w-[220px] truncate rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted transition hover:border-ink hover:text-ink"
            >
              {u.replace(/^https?:\/\/(www\.)?/, "")}
            </a>
          ))}
        </div>
      )}
      {emailQuality && (
        <p
          className={`mt-1.5 text-[11px] leading-relaxed ${
            emailQuality.severity === "warn"
              ? "font-semibold text-red-700"
              : emailQuality.severity === "ok"
                ? "text-emerald-800"
                : "text-ink-muted"
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wide">
            {emailQuality.label}
          </span>{" "}
          — {emailQuality.detail}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setContact(saveContactPerson(domain, contact));
            setSaved(true);
          }}
          className="cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
        >
          Save contact
        </button>
        {emailQuality && emailQuality.kind !== "invalid" && (
          <button
            type="button"
            onClick={() => void checkMailboxDomain()}
            disabled={mxLoading}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:opacity-50"
          >
            {mxLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <MailCheck className="h-3 w-3" />}
            {mxLoading ? "Checking MX…" : "Check MX"}
          </button>
        )}
        {saved && <span className="font-mono text-[10px] text-emerald-700">Saved locally.</span>}
      </div>
      {mxResult && (
        <p
          className={`mt-1.5 text-[11px] leading-relaxed ${
            mxResult.ok ? "text-emerald-800" : "font-semibold text-red-700"
          }`}
        >
          {mxResult.ok ? "Mailbox domain OK — " : "Bounce risk — "}
          {mxResult.note}
        </p>
      )}
    </div>
  );
}
