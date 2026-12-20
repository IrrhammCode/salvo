import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, getClientIp, guardApi } from "../src/lib/api-guard.ts";

test("checkRateLimit allows up to the limit then blocks with retryAfter", () => {
  const key = `test-${Date.now()}-${Math.random()}`;
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkRateLimit(key, 3, 60_000, t0 + i).ok, true);
  }
  const blocked = checkRateLimit(key, 3, 60_000, t0 + 10);
  assert.equal(blocked.ok, false);
  assert(blocked.retryAfterSec >= 1);
  // After the window passes, requests are allowed again.
  assert.equal(checkRateLimit(key, 3, 60_000, t0 + 61_000).ok, true);
});

test("guardApi rejects oversized bodies (413) and excess requests (429)", async () => {
  const makeReq = (headers: Record<string, string>) =>
    ({ headers: { get: (k: string) => headers[k.toLowerCase()] ?? null } }) as never;
  const tooBig = await guardApi(makeReq({ "content-length": "999999", "x-forwarded-for": "1.2.3.4" }), {
    name: "unit-big",
    limit: 10,
    windowMs: 60_000,
    maxBytes: 1000,
  });
  assert.equal(tooBig?.status, 413);

  const ip = `9.9.9.${Math.floor(Math.random() * 200)}`;
  const req = makeReq({ "x-forwarded-for": ip });
  for (let i = 0; i < 2; i++) {
    assert.equal(await guardApi(req, { name: "unit-rl", limit: 2, windowMs: 60_000 }), null);
  }
  const limited = await guardApi(req, { name: "unit-rl", limit: 2, windowMs: 60_000 });
  assert.equal(limited?.status, 429);
});

test("getClientIp reads x-forwarded-for first IP", () => {
  const req = { headers: { get: (k: string) => (k === "x-forwarded-for" ? "5.6.7.8, 10.0.0.1" : null) } } as never;
  assert.equal(getClientIp(req), "5.6.7.8");
});
