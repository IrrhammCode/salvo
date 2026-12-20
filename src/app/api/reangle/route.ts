import { NextRequest } from "next/server";
import { getFireworksApiKey, streamFireworksCompletionHedged } from "@/lib/fireworks";
import { buildReangleRowMessages, safeParseLlmJson } from "@/lib/prompts";
import type { AngleId, EvidenceSignal, RowVerdict } from "@/lib/types";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface ReangleRowPayload {
  id: string;
  domain: string;
  companyName: string;
  verdict: RowVerdict;
  signals: EvidenceSignal[];
  crawledContextText?: string;
}

interface ReangleBatchBody {
  offer?: string;
  targetPersona?: string;
  angle?: AngleId;
  customTone?: string;
  rows?: ReangleRowPayload[];
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "reangle", limit: 20, windowMs: 60000, maxBytes: 400000 });
  if (guarded) return guarded;
  if (!getFireworksApiKey()) {
    return Response.json(
      { error: "FIREWORKS_API_KEY is not configured on the server." },
      { status: 500 },
    );
  }

  let body: ReangleBatchBody;
  try {
    body = (await req.json()) as ReangleBatchBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const offer = String(body.offer ?? "").trim();
  const targetPersona = String(body.targetPersona ?? "").trim();
  const angle: AngleId = body.angle || "default";
  const customTone = String(body.customTone ?? "").trim().slice(0, 200);
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 10) : [];

  if (rows.length === 0 || offer.length < 10) {
    return Response.json(
      { error: "Provide completed rows and an offer to re-angle." },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();
  const startedAt = performance.now();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      send("reangle_start", { angle, totalRows: rows.length });

      let totalTokens = 0;
      let succeededCount = 0;

      // Zero re-crawling — pure parallel Fireworks Ultra-fast rewrites across all rows simultaneously!
      await Promise.allSettled(
        rows.map(async (row) => {
          try {
            const messages = buildReangleRowMessages({
              domain: row.domain,
              companyName: row.companyName,
              offer,
              targetPersona,
              angle,
              signals: row.signals || [],
              verdict: row.verdict,
              crawledExcerpt: row.crawledContextText || "",
              customTone,
            });

            let rawBuffer = "";
            let lastEmitAt = 0;
            let lastTokens = 0;

            for await (const evt of streamFireworksCompletionHedged({
              messages,
              temperature: 0.35,
              maxTokens: 560,
              signal: req.signal,
              hedgeAfterMs: Number(process.env.SALVO_HEDGE_MS || 2500),
            })) {
              if (evt.type === "token") {
                rawBuffer += evt.text;
                const delta = Math.max(0, evt.estimatedTokens - lastTokens);
                lastTokens = evt.estimatedTokens;
                totalTokens += delta;

                const now = performance.now();
                if (now - lastEmitAt >= 65) {
                  lastEmitAt = now;
                  send("reangle_token", {
                    rowId: row.id,
                    domain: row.domain,
                    rawPreview: rawBuffer,
                    totalTokens,
                    elapsedMs: Math.round(now - startedAt),
                  });
                }
              } else if (evt.type === "done") {
                totalTokens = Math.max(0, totalTokens + (evt.completionTokens - lastTokens));
                const parsed = safeParseLlmJson<{
                  emailSubject?: string;
                  emailSubjectAlt?: string;
                  emailBody?: string;
                  followupDay3?: string;
                  followupDay7?: string;
                  linkedinDm?: string;
                  hookSummary?: string;
                }>(evt.content);

                succeededCount += 1;
                send("reangle_row_done", {
                  rowId: row.id,
                  domain: row.domain,
                  angle,
                  emailSubject: String(parsed.emailSubject || "").trim(),
                  emailSubjectAlt: String(parsed.emailSubjectAlt || "").trim() || undefined,
                  emailBody: String(parsed.emailBody || "").trim(),
                  followupDay3:
                    row.verdict === "skip"
                      ? ""
                      : String(parsed.followupDay3 || "").trim(),
                  followupDay7:
                    row.verdict === "skip"
                      ? ""
                      : String(parsed.followupDay7 || "").trim(),
                  linkedinDm: String(parsed.linkedinDm || "").trim(),
                  hookSummary: String(parsed.hookSummary || "").trim(),
                  inferenceMs: evt.elapsedMs,
                  completionTokens: evt.completionTokens,
                  tokensPerSec: evt.tokensPerSec,
                  totalTokens,
                  elapsedMs: Math.round(performance.now() - startedAt),
                });
              }
            }
          } catch (err) {
            if (req.signal.aborted) return;
            send("reangle_row_error", {
              rowId: row.id,
              domain: row.domain,
              message: err instanceof Error ? err.message : "Rewrite failed.",
            });
          }
        }),
      );

      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      const tokensPerSec =
        Math.round((totalTokens / (elapsedMs / 1000)) * 10) / 10;

      send("reangle_done", {
        angle,
        elapsedMs,
        totalTokens,
        tokensPerSec,
        succeededCount,
        totalRows: rows.length,
      });

      if (!closed) {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
