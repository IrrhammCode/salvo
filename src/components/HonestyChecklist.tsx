"use client";

import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { auditEmailHonesty } from "@/lib/honesty-check";
import { loadCompliance } from "@/lib/compliance";
import type { EvidenceSignal, RowVerdict } from "@/lib/types";

interface HonestyChecklistProps {
  emailSubject?: string;
  emailBody: string;
  followupDay3?: string;
  followupDay7?: string;
  signals: EvidenceSignal[];
  verdict: RowVerdict;
  crawledContextText?: string;
}

export function HonestyChecklist({
  emailSubject,
  emailBody,
  followupDay3,
  followupDay7,
  signals,
  verdict,
  crawledContextText,
}: HonestyChecklistProps) {
  const audit = useMemo(
    () =>
      auditEmailHonesty({
        emailSubject,
        emailBody,
        followupDay3,
        followupDay7,
        signals,
        verdict,
        crawledContextText,
        compliance: (() => {
          const c = loadCompliance();
          return c.appendToDrafts
            ? { active: true, hasAddress: Boolean(c.companyAddress.trim()), hasOptOut: Boolean(c.optOutLine.trim()) }
            : undefined;
        })(),
      }),
    [emailSubject, emailBody, followupDay3, followupDay7, signals, verdict, crawledContextText],
  );

  if (!emailBody.trim()) return null;

  const depthBadgeClass =
    audit.personalizationDepth === "deep"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : audit.personalizationDepth === "grounded"
        ? "border-border bg-surface text-ink"
        : "border-amber-200 bg-amber-50 text-amber-900";

  return (
    <div className="rounded-lg border border-border bg-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-ink" />
          <span>Send-Readiness Audit</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${depthBadgeClass}`}
          >
            {audit.personalizationLabel}
          </span>
          <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
            {audit.passedCount}/{audit.totalCount}
          </span>
        </div>
      </div>

      <div className="mt-2.5 grid gap-1.5">
        {audit.checks.map((check) => (
          <div
            key={check.id}
            className="flex items-start gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[11px]"
          >
            {check.passed ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            )}
            <div className="min-w-0 flex-1">
              <span className="font-bold text-ink">{check.label}: </span>
              <span className="text-ink-muted">{check.detail}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
