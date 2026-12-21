/**
 * Optional HubSpot CRM sync (private app access token).
 * Upserts the prospect contact with the Salvo outcome and a plain-text summary.
 * Configure HUBSPOT_ACCESS_TOKEN (scopes: crm.objects.contacts.read/write).
 */
import type { FounderOutcomeStatus } from "./types.ts";

export interface CrmContactInput {
  domain: string;
  companyName: string;
  email: string;
  name?: string;
  title?: string;
  phone?: string;
}

export interface CrmPushInput {
  contact: CrmContactInput;
  outcome: FounderOutcomeStatus;
  angle?: string;
  icpScore?: number;
  verdict?: string;
  note?: string;
}

export type CrmPushResult =
  | { ok: true; action: "created" | "updated"; contactId: string }
  | { ok: false; error: string; code?: "unconfigured" | "invalid" | "hubspot" };

const EMAIL_SYNTAX = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export interface CrmOverride {
  token?: string;
}

/** Per-request token from Settings → Integrations wins; env is the fallback. */
export function resolveCrmToken(override?: CrmOverride | null): string {
  const fromBody = override && typeof override === "object" && typeof override.token === "string" ? override.token.trim() : "";
  return (fromBody || (process.env.HUBSPOT_ACCESS_TOKEN || "").trim()).slice(0, 300);
}

export function crmConfigured(override?: CrmOverride | null): boolean {
  return resolveCrmToken(override).length > 0;
}

function apiBase(): string {
  return (process.env.HUBSPOT_API_BASE || "https://api.hubapi.com").replace(/\/$/, "");
}

/** Map Salvo outcomes onto HubSpot's standard hs_lead_status values. */
export function mapOutcomeToLeadStatus(status: FounderOutcomeStatus): string {
  switch (status) {
    case "contacted":
      return "ATTEMPTED_TO_CONTACT";
    case "replied":
      return "CONNECTED";
    case "meeting":
      return "IN_PROGRESS";
    case "won":
      return "OPEN_DEAL";
    case "lost":
      return "UNQUALIFIED";
    default:
      return "NEW";
  }
}

export function buildContactProperties(input: CrmPushInput): Record<string, string> {
  const c = input.contact;
  const props: Record<string, string> = {
    email: c.email.trim().toLowerCase(),
    company: c.companyName.trim().slice(0, 120),
    website: `https://${c.domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`,
    hs_lead_status: mapOutcomeToLeadStatus(input.outcome),
  };
  const name = (c.name || "").trim();
  if (name) {
    const [first, ...rest] = name.split(/\s+/);
    if (first) props.firstname = first.slice(0, 80);
    if (rest.length > 0) props.lastname = rest.join(" ").slice(0, 80);
  }
  if (c.title?.trim()) props.jobtitle = c.title.trim().slice(0, 100);
  if (c.phone?.trim()) props.phone = c.phone.trim().slice(0, 40);
  const noteParts = [
    "Synced from Salvo",
    input.verdict ? `verdict: ${input.verdict}` : "",
    input.angle ? `angle: ${input.angle}` : "",
    typeof input.icpScore === "number" ? `score: ${input.icpScore}/100` : "",
    `outcome: ${input.outcome}`,
    input.note?.trim() ? `note: ${input.note.trim().slice(0, 600)}` : "",
  ].filter(Boolean);
  props.description = noteParts.join(" · ").slice(0, 1000);
  return props;
}

async function hubspotFetch(
  path: string,
  init: { method: string; body?: unknown },
  token: string,
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  let json: Record<string, unknown> | null = null;
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

export async function pushContactToHubSpot(
  input: CrmPushInput,
  override?: CrmOverride | null,
): Promise<CrmPushResult> {
  const token = resolveCrmToken(override);
  if (!token) {
    return {
      ok: false,
      code: "unconfigured",
      error: "HubSpot is not connected. Add your access token in Settings → Integrations (or set HUBSPOT_ACCESS_TOKEN).",
    };
  }
  const email = (input.contact.email || "").trim().toLowerCase();
  if (!EMAIL_SYNTAX.test(email)) {
    return { ok: false, code: "invalid", error: "Add a valid contact email before pushing to HubSpot." };
  }
  const properties = buildContactProperties(input);
  try {
    // 1) Look up an existing contact by email
    const search = await hubspotFetch("/crm/v3/objects/contacts/search", {
      method: "POST",
      body: {
        filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: email }] }],
        properties: ["email"],
        limit: 1,
      },
    }, token);
    if (search.status >= 400) {
      return { ok: false, code: "hubspot", error: `HubSpot search failed (HTTP ${search.status}).` };
    }
    const results = (search.json?.results as Array<{ id?: string }> | undefined) ?? [];
    const existingId = results[0]?.id;
    if (existingId) {
      const patch = await hubspotFetch(`/crm/v3/objects/contacts/${existingId}`, {
        method: "PATCH",
        body: { properties },
      }, token);
      if (patch.status >= 400) {
        return { ok: false, code: "hubspot", error: `HubSpot update failed (HTTP ${patch.status}).` };
      }
      return { ok: true, action: "updated", contactId: String(existingId) };
    }
    const create = await hubspotFetch("/crm/v3/objects/contacts", {
      method: "POST",
      body: { properties },
    }, token);
    if (create.status >= 400) {
      return { ok: false, code: "hubspot", error: `HubSpot create failed (HTTP ${create.status}).` };
    }
    return { ok: true, action: "created", contactId: String(create.json?.id ?? "") };
  } catch (err) {
    return {
      ok: false,
      code: "hubspot",
      error: err instanceof Error ? `HubSpot request failed: ${err.message.slice(0, 120)}` : "HubSpot request failed.",
    };
  }
}
