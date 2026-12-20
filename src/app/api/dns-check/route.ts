import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { normalizeDomainInput } from "@/lib/domains";
import { checkSenderDomain } from "@/lib/sender-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface DnsCheckBody {
  domain?: string;
  dkimSelector?: string;
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "dns",
    limit: 30,
    windowMs: 60_000,
    maxBytes: 2_000,
  });
  if (guarded) return guarded;

  let body: DnsCheckBody;
  try {
    body = (await req.json()) as DnsCheckBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const domain = normalizeDomainInput(String(body.domain ?? "").trim());
  if (!domain) {
    return Response.json(
      { error: "Enter a valid public domain, e.g. yourdomain.com." },
      { status: 400 },
    );
  }
  const selectorRaw = String(body.dkimSelector ?? "").trim().toLowerCase();
  const dkimSelector = /^[a-z0-9._-]{1,63}$/.test(selectorRaw) ? selectorRaw : undefined;

  try {
    const result = await checkSenderDomain(domain, dkimSelector);
    logEvent("dns_checked", {
      domain,
      verdict: result.verdict,
      missing: result.checks.filter((c) => !c.passed).map((c) => c.id).join(","),
    });
    return Response.json(result);
  } catch (err) {
    logEvent("dns_check_failed", {
      domain,
      reason: err instanceof Error ? err.message.slice(0, 120) : "unknown",
    });
    return Response.json(
      { error: "DNS lookup failed — try again in a moment." },
      { status: 502 },
    );
  }
}
