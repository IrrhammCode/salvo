import type { NextRequest } from "next/server";

/**
 * Lightweight in-memory guard for public API routes: sliding-window rate
 * limiting per IP + route, plus a Content-Length body-size cap. No external
 * state — fine for a single-region deployment; resets on cold start.
 */

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;

export interface GuardOptions {
  /** Route name used in the bucket key (e.g. "batch"). */
  name: string;
  /** Max requests allowed per window. */
  limit: number;
  /** Window length in ms. */
  windowMs: number;
  /** Max request body size in bytes (Content-Length check). */
  maxBytes?: number;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): { ok: boolean; retryAfterSec: number; remaining: number } {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    const oldest = hits[0] ?? now;
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      remaining: 0,
    };
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > MAX_BUCKETS) {
    const first = buckets.keys().next().value;
    if (first) buckets.delete(first);
  }
  return { ok: true, retryAfterSec: 0, remaining: limit - hits.length };
}

/** Returns a 413/429 Response when the request should be rejected, else null. */
export function guardApi(req: NextRequest, opts: GuardOptions): Response | null {
  if (opts.maxBytes) {
    const lengthHeader = req.headers.get("content-length");
    const length = lengthHeader ? Number(lengthHeader) : 0;
    if (Number.isFinite(length) && length > opts.maxBytes) {
      return Response.json(
        { error: `Request body too large (max ${Math.round(opts.maxBytes / 1024)} KB).` },
        { status: 413 },
      );
    }
  }
  const ip = getClientIp(req);
  const result = checkRateLimit(`${opts.name}:${ip}`, opts.limit, opts.windowMs);
  if (!result.ok) {
    return Response.json(
      { error: "Too many requests — slow down and try again shortly." },
      { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } },
    );
  }
  return null;
}
