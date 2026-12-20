"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Upload, X } from "lucide-react";
import {
  extractDomainsFromTabular,
  normalizeDomainInput,
  parseDomainListWithMeta,
} from "@/lib/domains";
import type { SavedOffer } from "@/lib/offer-library";
import { ANGLE_OPTIONS, type AngleId } from "@/lib/types";

export type KnownDomainKind =
  | "contacted"
  | "replied"
  | "meeting"
  | "won"
  | "lost"
  | "seen"
  | "suppressed";

export type KnownDomainMap = Record<
  string,
  { label: string; kind: KnownDomainKind }
>;

export interface SetupInputs {
  offer: string;
  targetPersona: string;
  domainsInput: string;
  angle: AngleId;
  customTone?: string;
}

interface WorkspaceSetupDrawerProps {
  open: boolean;
  initial: SetupInputs;
  knownDomains?: KnownDomainMap;
  offers?: SavedOffer[];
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
  knownDomains = {},
  offers = [],
  onClose,
  onRun,
}: WorkspaceSetupDrawerProps) {
  const [offer, setOffer] = useState(initial.offer);
  const [targetPersona, setTargetPersona] = useState(initial.targetPersona);
  const [domainsInput, setDomainsInput] = useState(initial.domainsInput);
  const [angle, setAngle] = useState<AngleId>(initial.angle);
  const [skipKnown, setSkipKnown] = useState(true);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [customTone, setCustomTone] = useState(initial.customTone ?? "");
  const [prechecking, setPrechecking] = useState(false);
  const [precheckResults, setPrecheckResults] = useState<
    Record<string, { status: "live" | "redirect" | "unreachable"; httpStatus?: number; redirectTo?: string }>
  >({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setOffer(initial.offer);
    setTargetPersona(initial.targetPersona);
    setDomainsInput(initial.domainsInput);
    setAngle(initial.angle);
    setCustomTone(initial.customTone ?? "");
    setImportNote(null);
    setPrecheckResults({});
  }, [open, initial.offer, initial.targetPersona, initial.domainsInput, initial.angle, initial.customTone]);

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

  const knownHits = useMemo(
    () =>
      meta.domains
        .map((d) => ({ domain: d, info: knownDomains[d.toLowerCase()] }))
        .filter(
          (x): x is {
            domain: string;
            info: { label: string; kind: KnownDomainKind };
          } => Boolean(x.info),
        ),
    [meta.domains, knownDomains],
  );
  const suppressedDomains = useMemo(
    () =>
      new Set(
        knownHits
          .filter(
            (h) =>
              h.info.kind === "contacted" ||
              h.info.kind === "replied" ||
              h.info.kind === "meeting" ||
              h.info.kind === "won" ||
              h.info.kind === "lost" ||
              h.info.kind === "suppressed",
          )
          .map((h) => h.domain.toLowerCase()),
      ),
    [knownHits],
  );
  const hardSuppressed = useMemo(
    () =>
      new Set(
        knownHits
          .filter((h) => h.info.kind === "suppressed")
          .map((h) => h.domain.toLowerCase()),
      ),
    [knownHits],
  );
  const effectiveDomainsText = useMemo(() => {
    if (hardSuppressed.size === 0 && (!skipKnown || suppressedDomains.size === 0)) {
      return domainsInput;
    }
    return domainsInput
      .split(/\r?\n/)
      .filter((line) => {
        const norm = normalizeDomainInput(line);
        if (!norm) return true;
        if (hardSuppressed.has(norm)) return false;
        if (skipKnown && suppressedDomains.has(norm)) return false;
        return true;
      })
      .join("\n");
  }, [domainsInput, skipKnown, suppressedDomains, hardSuppressed]);
  const effectiveCount = useMemo(
    () => parseDomainListWithMeta(effectiveDomainsText, 10).domains.length,
    [effectiveDomainsText],
  );
  const canRun = offerOk && effectiveCount > 0;

  const mergeDomains = (incoming: string) => {
    const cleaned = extractDomainsFromTabular(incoming);
    if (!cleaned) return;
    const existing = domainsInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const merged = [...existing];
    let added = 0;
    for (const line of cleaned.split(/\r?\n/)) {
      const norm = normalizeDomainInput(line);
      const key = norm ?? line.trim().toLowerCase();
      if (!key) continue;
      if (merged.some((m) => (normalizeDomainInput(m) ?? m.trim().toLowerCase()) === key)) continue;
      merged.push(line.trim());
      added += 1;
    }
    setDomainsInput(merged.join("\n"));
    setImportNote(`Imported ${added} new domain${added === 1 ? "" : "s"} — ${merged.length} total lines.`);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      mergeDomains(text);
    } catch {
      setImportNote("Could not read that file — paste the domains instead.");
    }
  };

  const runPrecheck = async () => {
    const domains = parseDomainListWithMeta(domainsInput, 10).domains;
    if (domains.length === 0 || prechecking) return;
    setPrechecking(true);
    try {
      const res = await fetch("/api/precheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domains }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            domain: string;
            status: "live" | "redirect" | "unreachable";
            httpStatus?: number;
            redirectTo?: string;
          }>;
        };
        const map: Record<
          string,
          { status: "live" | "redirect" | "unreachable"; httpStatus?: number; redirectTo?: string }
        > = {};
        for (const r of data.results ?? []) map[r.domain.toLowerCase()] = r;
        setPrecheckResults(map);
      }
    } catch {
      // Precheck is advisory; ignore network failures.
    } finally {
      setPrechecking(false);
    }
  };

  const submit = () => {
    if (!canRun) return;
    onRun({
      offer: offer.trim(),
      targetPersona: targetPersona.trim(),
      domainsInput: effectiveDomainsText,
      angle,
      customTone: customTone.trim() || undefined,
    });
  };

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
            submit();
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
              Fill the fields (custom tone is optional) and run — Salvo crawls the
              live sites and drafts the rest.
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
          {offers.length > 0 && (
            <div>
              <label
                htmlFor="setup-offers"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
              >
                Use a saved offer
              </label>
              <select
                id="setup-offers"
                value=""
                onChange={(e) => {
                  const picked = offers.find((o) => o.id === e.target.value);
                  if (!picked) return;
                  setOffer(picked.offer);
                  setTargetPersona(picked.targetPersona);
                }}
                className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
              >
                <option value="">— pick one —</option>
                {offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}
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
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <label
                htmlFor="setup-domains"
                className="block whitespace-nowrap text-xs font-bold uppercase tracking-wider text-ink-muted"
              >
                3 · This week&apos;s 10 accounts
              </label>
              <span className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={validDomains === 0 || prechecking}
                  onClick={() => void runPrecheck()}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {prechecking ? "Checking…" : "Check domains"}
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                >
                  <Upload className="h-3 w-3" />
                  Import CSV
                </button>
              </span>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/plain"
                aria-label="Import domains from CSV or TXT file"
                className="hidden"
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
            <textarea
              id="setup-domains"
              rows={6}
              value={domainsInput}
              onChange={(e) => setDomainsInput(e.target.value)}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text/plain");
                if (text.includes(",") || text.includes("\t")) {
                  e.preventDefault();
                  mergeDomains(text);
                }
              }}
              placeholder={"company-one.com\ncompany-two.com\ncompany-three.com\n— paste one per line, or paste a spreadsheet column"}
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
            {importNote && (
              <p className="mt-1 font-mono text-[10px] text-emerald-700">{importNote}</p>
            )}
            {Object.keys(precheckResults).length > 0 && (
              <ul className="mt-2 space-y-0.5 rounded-lg border border-border bg-canvas p-2 font-mono text-[10px]">
                {Object.entries(precheckResults).map(([domain, r]) => (
                  <li key={domain} className="flex items-center justify-between gap-2">
                    <span className="truncate text-ink">{domain}</span>
                    <span
                      className={`shrink-0 font-bold uppercase ${
                        r.status === "live"
                          ? "text-emerald-700"
                          : r.status === "redirect"
                            ? "text-amber-700"
                            : "text-red-700"
                      }`}
                    >
                      {r.status === "live"
                        ? `live ${r.httpStatus ?? ""}`
                        : r.status === "redirect"
                          ? `redirect → ${r.redirectTo?.replace(/^https?:\/\//, "").split("/")[0] ?? "?"}`
                          : `unreachable ${r.httpStatus ?? ""}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {knownHits.length > 0 && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950">
                <div className="font-bold">
                  Already in your local memory ({knownHits.length})
                </div>
                <ul className="mt-1 space-y-0.5">
                  {knownHits.map((hit) => (
                    <li key={hit.domain} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="truncate">{hit.domain}</span>
                      <span className="shrink-0 font-bold uppercase">
                        {hit.info.kind} · {hit.info.label}
                      </span>
                    </li>
                  ))}
                </ul>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                  <input
                    id="setup-skip-known"
                    type="checkbox"
                    checked={skipKnown}
                    onChange={(e) => setSkipKnown(e.target.checked)}
                    className="h-3.5 w-3.5 accent-ink"
                  />
                  Skip domains already contacted or replied
                </label>
              </div>
            )}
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

          <div>
            <label
              htmlFor="setup-tone"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              5 · Custom tone / instruction (optional)
            </label>
            <textarea
              id="setup-tone"
              rows={2}
              maxLength={200}
              value={customTone}
              onChange={(e) => setCustomTone(e.target.value)}
              placeholder="e.g. Keep it blunt and short. Mention our 2-week pilot."
              className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 text-sm leading-relaxed text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
            <p className="mt-1 font-mono text-[10px] text-ink-subtle">
              Appended to every draft prompt · {customTone.length}/200
            </p>
          </div>
        </div>

        <div className="border-t border-border p-4">
          <button
            type="button"
            disabled={!canRun}
            onClick={submit}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {effectiveCount > 0
              ? `Research These ${effectiveCount} Live (~5s)`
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
