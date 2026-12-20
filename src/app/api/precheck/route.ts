import { NextRequest } from "next/server";
import { parseDomainListWithMeta } from "@/lib/domains";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface PrecheckResult {
  domain: string;
  status: "live" | "redirect" | "unreachable";
  httpStatus?: number;
  redirectTo?: string;
}

async function checkOne(domain: string): Promise<PrecheckResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`https://${domain}`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "User-Agent": "Salvo-Precheck/1.0" },
    });
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }
    if (res.status >= 300 && res.status < 400) {
      return {
        domain,
        status: "redirect",
        httpStatus: res.status,
        redirectTo: res.headers.get("location") ?? undefined,
      };
    }
    if (res.status >= 200 && res.status < 400) {
      return { domain, status: "live", httpStatus: res.status };
    }
    return { domain, status: "unreachable", httpStatus: res.status };
  } catch {
    return { domain, status: "unreachable" };
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "precheck", limit: 20, windowMs: 60000, maxBytes: 50000 });
  if (guarded) return guarded;
  let domains: string[] = [];
  try {
    const body = (await req.json()) as { domains?: string[] | string };
    const raw = Array.isArray(body.domains) ? body.domains.join("\n") : String(body.domains ?? "");
    domains = parseDomainListWithMeta(raw, 10).domains;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  if (domains.length === 0) {
    return Response.json({ error: "Provide at least 1 valid public domain." }, { status: 400 });
  }
  const results: PrecheckResult[] = [];
  for (let i = 0; i < domains.length; i += 3) {
    const batch = domains.slice(i, i + 3);
    const settled = await Promise.allSettled(batch.map((d) => checkOne(d)));
    for (const item of settled) {
      if (item.status === "fulfilled") results.push(item.value);
    }
  }
  return Response.json({ results });
}
