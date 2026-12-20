import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { crawlDomainCached, normalizeDomainInput } from "@/lib/crawler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface SiteCheckBody {
  domains?: unknown;
}

/** Re-crawl tracked domains (fresh, bypassing the cache) for site-change detection. */
export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "site-check",
    limit: 8,
    windowMs: 60_000,
    maxBytes: 6_000,
  });
  if (guarded) return guarded;

  let body: SiteCheckBody;
  try {
    body = (await req.json()) as SiteCheckBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const rawDomains = (Array.isArray(body.domains) ? body.domains : [])
    .map((d) => normalizeDomainInput(String(d)))
    .filter((d): d is string => Boolean(d))
    .slice(0, 10);
  if (rawDomains.length === 0) {
    return Response.json({ error: "Provide at least 1 valid domain." }, { status: 400 });
  }

  const startedAt = performance.now();
  const results = await Promise.all(
    rawDomains.map(async (domain) => {
      const crawl = await crawlDomainCached(domain, { fresh: true });
      return {
        domain,
        status: crawl.status,
        error: crawl.status === "ok" ? undefined : crawl.errorReason || "Unable to fetch website",
        crawlMs: crawl.crawlMs,
        pages:
          crawl.status === "ok"
            ? crawl.pages.map((p) => ({ source: p.source, url: p.url, excerpt: p.excerpt }))
            : [],
      };
    }),
  );
  logEvent("site_check", {
    domains: rawDomains.length,
    ok: results.filter((r) => r.status === "ok").length,
    elapsedMs: Math.round(performance.now() - startedAt),
  });
  return Response.json({ results });
}
