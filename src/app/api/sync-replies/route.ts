import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { fetchRecentReplies, imapConfigured, resolveImapConfig } from "@/lib/imap-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const guarded = await guardApi(req, { name: "sync-replies-info", limit: 60, windowMs: 60_000 });
  if (guarded) return guarded;
  return Response.json({ configured: imapConfigured() });
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "sync-replies",
    limit: 10,
    windowMs: 60_000,
    maxBytes: 20_000,
  });
  if (guarded) return guarded;

  let body: {
    domains?: unknown;
    since?: unknown;
    imap?: { host?: string; port?: number | string; secure?: boolean; user?: string; pass?: string; mailbox?: string };
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const imapOverride = body.imap && typeof body.imap === "object" ? body.imap : null;
  if (!resolveImapConfig(imapOverride)) {
    return Response.json(
      {
        error: "IMAP is not connected. Add your mailbox settings in Settings → Integrations (or set IMAP_* env vars).",
        code: "imap_unconfigured",
      },
      { status: 503 },
    );
  }
  const domains = (Array.isArray(body.domains) ? body.domains : [])
    .map((d) => String(d).trim().toLowerCase().slice(0, 200))
    .filter(Boolean)
    .slice(0, 200);
  if (domains.length === 0) {
    return Response.json({ error: "No tracked domains provided." }, { status: 400 });
  }
  let since: Date | undefined;
  if (typeof body.since === "string") {
    const d = new Date(body.since);
    if (!Number.isNaN(d.getTime())) since = d;
  }

  try {
    const { replies, scanned } = await fetchRecentReplies({ domains, since, imap: imapOverride });
    logEvent("imap_synced", { domains: domains.length, scanned, matched: replies.length });
    return Response.json({ replies, scanned });
  } catch (err) {
    logEvent("imap_sync_failed", {
      reason: err instanceof Error ? err.message.slice(0, 160) : "unknown",
    });
    return Response.json(
      { error: "IMAP sync failed — check the mailbox credentials and try again." },
      { status: 502 },
    );
  }
}
