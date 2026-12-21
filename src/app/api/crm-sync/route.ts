import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { crmConfigured, pushContactToHubSpot, type CrmPushInput } from "@/lib/crm-sync";
import type { FounderOutcomeStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const OUTCOMES: FounderOutcomeStatus[] = ["none", "contacted", "replied", "meeting", "won", "lost"];

export async function GET(req: NextRequest) {
  const guarded = await guardApi(req, { name: "crm-sync-info", limit: 60, windowMs: 60_000 });
  if (guarded) return guarded;
  return Response.json({ configured: crmConfigured() });
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "crm-sync",
    limit: 20,
    windowMs: 60_000,
    maxBytes: 12_000,
  });
  if (guarded) return guarded;

  let body: Partial<CrmPushInput> & { crm?: { token?: string } };
  try {
    body = (await req.json()) as Partial<CrmPushInput> & { crm?: { token?: string } };
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const crmOverride = body.crm && typeof body.crm === "object" ? body.crm : null;
  const contact = body.contact;
  if (!contact || typeof contact.domain !== "string" || typeof contact.companyName !== "string") {
    return Response.json({ error: "Missing contact details." }, { status: 400 });
  }
  const outcome = OUTCOMES.includes(body.outcome as FounderOutcomeStatus)
    ? (body.outcome as FounderOutcomeStatus)
    : "none";

  const result = await pushContactToHubSpot({
    contact: {
      domain: contact.domain.slice(0, 200),
      companyName: contact.companyName.slice(0, 160),
      email: String(contact.email ?? "").slice(0, 160),
      name: contact.name ? String(contact.name).slice(0, 120) : undefined,
      title: contact.title ? String(contact.title).slice(0, 120) : undefined,
      phone: contact.phone ? String(contact.phone).slice(0, 60) : undefined,
    },
    outcome,
    angle: body.angle ? String(body.angle).slice(0, 40) : undefined,
    icpScore: typeof body.icpScore === "number" ? body.icpScore : undefined,
    verdict: body.verdict ? String(body.verdict).slice(0, 20) : undefined,
    note: body.note ? String(body.note).slice(0, 600) : undefined,
  }, crmOverride);

  if (!result.ok) {
    logEvent("crm_sync_failed", { code: result.code || "hubspot" });
    const status = result.code === "unconfigured" ? 503 : result.code === "invalid" ? 400 : 502;
    return Response.json({ error: result.error, code: result.code }, { status });
  }
  logEvent("crm_synced", { action: result.action });
  return Response.json({ ok: true, action: result.action, contactId: result.contactId });
}
