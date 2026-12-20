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

/** Structured one-line JSON log for server-side observability. */
export function logEvent(event: string, data: Record<string, unknown> = {}): void {
  try {
    console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...data }));
  } catch {
    // Ignore logging failures
  }
}

/**
 * Optional persistent rate limiting via Upstash Redis REST API. Enabled when
 * UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set (useful for
 * multi-instance/serverless deploys); falls back to in-memory otherwise.
 */
async function upstashFixedWindow(
  key: string,
  windowMs: number,
): Promise<{ count: number; ttlMs: number } | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["PEXPIRE", key, windowMs, "NX"],
        ["PTTL", key],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 0);
    const ttlMs = Number(data?.[2]?.result ?? windowMs);
    return { count, ttlMs: ttlMs > 0 ? ttlMs : windowMs };
  } catch {
    return null;
  }
}

/** Returns a 413/429 Response when the request should be rejected, else null. */
export async function guardApi(req: NextRequest, opts: GuardOptions): Promise<Response | null> {
  const ip = getClientIp(req);
  if (opts.maxBytes) {
    const lengthHeader = req.headers.get("content-length");
    const length = lengthHeader ? Number(lengthHeader) : 0;
    if (Number.isFinite(length) && length > opts.maxBytes) {
      logEvent("api_rejected", { reason: "body_too_large", route: opts.name, ip, length });
      return Response.json(
        { error: `Request body too large (max ${Math.round(opts.maxBytes / 1024)} KB).` },
        { status: 413 },
      );
    }
  }
  const windowId = Math.floor(Date.now() / opts.windowMs);
  const remote = await upstashFixedWindow(
    `salvo:rl:${opts.name}:${ip}:${windowId}`,
    opts.windowMs,
  );
  if (remote) {
    if (remote.count > opts.limit) {
      const retryAfterSec = Math.max(1, Math.ceil(remote.ttlMs / 1000));
      logEvent("api_rejected", { reason: "rate_limited", route: opts.name, ip });
      return Response.json(
        { error: "Too many requests — slow down and try again shortly." },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }
    return null;
  }
  const result = checkRateLimit(`${opts.name}:${ip}`, opts.limit, opts.windowMs);
  if (!result.ok) {
    logEvent("api_rejected", { reason: "rate_limited", route: opts.name, ip });
    return Response.json(
      { error: "Too many requests — slow down and try again shortly." },
      { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } },
    );
  }
  return null;
}
