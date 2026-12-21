"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, UploadCloud } from "lucide-react";
import type { FounderOutcomeStatus } from "@/lib/types";
import { crmPayload, loadIntegrations } from "@/lib/integrations-store";

interface CrmPushButtonProps {
  domain: string;
  companyName: string;
  outcome: FounderOutcomeStatus;
  angle?: string;
  icpScore?: number;
  verdict?: string;
  email?: string;
  name?: string;
  title?: string;
  phone?: string;
  note?: string;
}

let envCrmCache: boolean | null = null;

/** "Push to HubSpot" — hidden unless a token is saved in Settings → Integrations or set via env. */
export function CrmPushButton(props: CrmPushButtonProps) {
  const [envConfigured, setEnvConfigured] = useState<boolean | null>(envCrmCache);
  const [localTick, setLocalTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const userConfigured = Boolean(loadIntegrations().crm);
  const configured = userConfigured ? true : envConfigured;

  useEffect(() => {
    const bump = () => setLocalTick((t) => t + 1);
    window.addEventListener("salvo-integrations-change", bump);
    return () => window.removeEventListener("salvo-integrations-change", bump);
  }, []);

  useEffect(() => {
    if (envCrmCache !== null || userConfigured) return;
    let cancelled = false;
    fetch("/api/crm-sync")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        envCrmCache = Boolean(d.configured);
        if (!cancelled) setEnvConfigured(envCrmCache);
      })
      .catch(() => {
        if (!cancelled) setEnvConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userConfigured, localTick]);

  useEffect(() => {
    setStatus(null);
  }, [props.domain, props.outcome]);

  if (configured !== true) return null;

  const push = async () => {
    if (loading) return;
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/crm-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: {
            domain: props.domain,
            companyName: props.companyName,
            email: props.email || "",
            name: props.name,
            title: props.title,
            phone: props.phone,
          },
          outcome: props.outcome,
          angle: props.angle,
          icpScore: props.icpScore,
          verdict: props.verdict,
          note: props.note,
          ...(crmPayload() ? { crm: crmPayload() } : {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; action?: string; error?: string };
      if (!res.ok || !data.ok) {
        setStatus({ ok: false, message: data.error || "Push failed." });
        return;
      }
      setStatus({ ok: true, message: `HubSpot ${data.action === "updated" ? "updated" : "created"}` });
    } catch {
      setStatus({ ok: false, message: "Network error — try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => void push()}
        disabled={loading || !props.email}
        title={props.email ? `Push ${props.email} to HubSpot` : "Add a contact email first"}
        className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <UploadCloud className="h-3 w-3" />}
        {loading ? "Pushing…" : "Push to HubSpot"}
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
