import { NextRequest } from "next/server";
import { parseDomainListWithMeta } from "@/lib/domains";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 1x1 transparent PNG — returned (HTTP 200) when a domain has no favicon so the
// browser never logs a failed-resource error.
const EMPTY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAS8AAAABQAB2y5wAAAAAElFTkSuQmCC",
  "base64",
);

export async function GET(req: NextRequest) {
  const guarded = await guardApi(req, { name: "favicon", limit: 120, windowMs: 60_000 });
  if (guarded) return guarded;
  const raw = req.nextUrl.searchParams.get("domain") ?? "";
  const { domains } = parseDomainListWithMeta(raw, 1);
  const domain = domains[0];

  const fallback = new Response(EMPTY_PNG, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });

  if (!domain) return fallback;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
      { signal: controller.signal, redirect: "follow" },
    );
    clearTimeout(timeout);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return fallback;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return fallback;
    return new Response(buf, {
      status: 200,
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return fallback;
  }
}
