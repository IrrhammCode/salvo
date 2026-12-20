"use client";

import { useState } from "react";
import { UserRound } from "lucide-react";
import { getContactPerson, saveContactPerson, type ContactPerson } from "@/lib/contacts";

interface ContactPersonCardProps {
  domain: string;
  emailHints?: string[];
}

export function ContactPersonCard({ domain, emailHints = [] }: ContactPersonCardProps) {
  const [contact, setContact] = useState<ContactPerson>(() => getContactPerson(domain));
  const [saved, setSaved] = useState(false);

  const set = (patch: Partial<ContactPerson>) => {
    setContact((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  };

  return (
    <div className="rounded-lg border border-border bg-canvas p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <UserRound className="h-3.5 w-3.5" />
          Contact person (local)
        </div>
        {emailHints.length > 0 && !contact.email && (
          <button
            type="button"
            onClick={() => set({ email: emailHints[0] })}
            className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[9px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
          >
            Use hint: {emailHints[0]}
          </button>
        )}
      </div>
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
      <div className="mt-2 flex items-center gap-2">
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
        {saved && <span className="font-mono text-[10px] text-emerald-700">Saved locally.</span>}
      </div>
    </div>
  );
}
