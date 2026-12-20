"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, X } from "lucide-react";
import { parseDomainListWithMeta } from "@/lib/domains";
import { ANGLE_OPTIONS, type AngleId } from "@/lib/types";

export interface SetupInputs {
  offer: string;
  targetPersona: string;
  domainsInput: string;
  angle: AngleId;
}

interface WorkspaceSetupDrawerProps {
  open: boolean;
  initial: SetupInputs;
  onClose: () => void;
  onRun: (inputs: SetupInputs) => void;
}

/**
 * Single place to fill every input for a weekly batch:
 * what you sell, who you sell to, the 10 accounts, and the starting angle.
 */
export function WorkspaceSetupDrawer({
  open,
  initial,
  onClose,
  onRun,
}: WorkspaceSetupDrawerProps) {
  const [offer, setOffer] = useState(initial.offer);
  const [targetPersona, setTargetPersona] = useState(initial.targetPersona);
  const [domainsInput, setDomainsInput] = useState(initial.domainsInput);
  const [angle, setAngle] = useState<AngleId>(initial.angle);

  useEffect(() => {
    if (!open) return;
    setOffer(initial.offer);
    setTargetPersona(initial.targetPersona);
    setDomainsInput(initial.domainsInput);
    setAngle(initial.angle);
  }, [open, initial.offer, initial.targetPersona, initial.domainsInput, initial.angle]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const meta = useMemo(() => parseDomainListWithMeta(domainsInput, 10), [domainsInput]);
  const validDomains = meta.domains.length;
  const offerOk = offer.trim().length >= 10;
  const canRun = offerOk && validDomains > 0;

  if (!open) return null;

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
        aria-label="Batch setup form"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canRun) {
            e.preventDefault();
            onRun({
              offer: offer.trim(),
              targetPersona: targetPersona.trim(),
              domainsInput,
              angle,
            });
          }
        }}
        className="animate-slide-in-right flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-[-8px_0_24px_rgba(17,17,16,0.10)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
              Setup
            </div>
            <h2 className="mt-0.5 text-base font-bold text-ink">Your weekly batch</h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
              Fill these four fields and run — Salvo crawls the live sites and drafts
              the rest.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-canvas text-ink-muted transition hover:border-ink hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div>
            <label
              htmlFor="setup-offer"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              1 · What you sell
            </label>
            <textarea
              id="setup-offer"
              rows={3}
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              placeholder="e.g. I rebuild local HVAC & plumbing websites with instant online booking and missed-call text-back."
              className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 text-sm leading-relaxed text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
            <p className="mt-1 font-mono text-[10px] text-ink-subtle">
              {offer.trim().length < 10
                ? "One or two sentences is enough."
                : "Looks good."}
            </p>
          </div>

          <div>
            <label
              htmlFor="setup-persona"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              2 · Who you sell to
            </label>
            <input
              id="setup-persona"
              type="text"
              value={targetPersona}
              onChange={(e) => setTargetPersona(e.target.value)}
              placeholder="e.g. Owner / General Manager"
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
          </div>

          <div>
            <label
              htmlFor="setup-domains"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              3 · This week&apos;s 10 accounts (one domain per line)
            </label>
            <textarea
              id="setup-domains"
              rows={6}
              value={domainsInput}
              onChange={(e) => setDomainsInput(e.target.value)}
              placeholder={"company-one.com\ncompany-two.com\ncompany-three.com"}
              className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-subtle">
              <span className="font-bold text-ink">{validDomains} / 10</span>
              {meta.invalidCount > 0 && (
                <span className="text-ink-muted">{meta.invalidCount} invalid skipped</span>
              )}
              {meta.overflowCount > 0 && (
                <span className="text-amber-700">
                  +{meta.overflowCount} trimmed (max 10)
                </span>
              )}
              <span>· private hosts &amp; raw IPs are skipped</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="setup-angle"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              4 · Starting angle
            </label>
            <select
              id="setup-angle"
              value={angle}
              onChange={(e) => setAngle(e.target.value as AngleId)}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition focus:border-ink"
            >
              {ANGLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-border p-4">
          <button
            type="button"
            disabled={!canRun}
            onClick={() =>
              onRun({
                offer: offer.trim(),
                targetPersona: targetPersona.trim(),
                domainsInput,
                angle,
              })
            }
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {validDomains > 0
              ? `Research These ${validDomains} Live (~5s)`
              : "Research These Accounts Live (~5s)"}
          </button>
          <p className="mt-2 text-center font-mono text-[10px] text-ink-subtle">
            Cmd/Ctrl + Enter to run · no login · drafts stay in this browser
          </p>
        </div>
      </aside>
    </div>
  );
}
