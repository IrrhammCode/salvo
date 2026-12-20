import { NextRequest } from "next/server";
import { crawlDomainCached, parseDomainList } from "@/lib/crawler";
import {
  formatModelShortName,
  getFireworksApiKey,
  streamFireworksCompletionHedged,
} from "@/lib/fireworks";
import { buildRowMessages, parseRowJsonOutput } from "@/lib/prompts";
import type { AngleId, CrawlSourceType } from "@/lib/types";
import { guardApi, logEvent } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface BatchRequestBody {
  domains?: string[] | string;
  offer?: string;
  targetPersona?: string;
  angle?: AngleId;
  customTone?: string;
  suppress?: string[];
}

const MAX_ROW_TOKENS = Number(process.env.SALVO_MAX_ROW_TOKENS || 8000);
const MAX_BATCH_TOKENS = Number(process.env.SALVO_MAX_BATCH_TOKENS || 150000);
const ROW_TIMEOUT_MS = Number(process.env.SALVO_ROW_TIMEOUT_MS || 15000);

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "batch", limit: 10, windowMs: 60000, maxBytes: 200000 });
  if (guarded) return guarded;
  if (!getFireworksApiKey()) {
    return Response.json(
      {
        error:
          "FIREWORKS_API_KEY is not configured. Add it to .env.local or Vercel environment variables.",
      },
      { status: 500 },
    );
  }

  let body: BatchRequestBody;
  try {
    body = (await req.json()) as BatchRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const rawDomains = Array.isArray(body.domains)
    ? body.domains.join("\n")
    : String(body.domains ?? "");
  const parsedDomains = parseDomainList(rawDomains, 10);
  const suppressSet = new Set(
    (Array.isArray(body.suppress) ? body.suppress : [])
      .map((d) => String(d).toLowerCase().trim())
      .filter(Boolean),
  );
  const domains = parsedDomains.filter((d) => !suppressSet.has(d.toLowerCase()));
  const skippedSuppressed = parsedDomains.length - domains.length;
  const offer = String(body.offer ?? "").trim();
  const targetPersona = String(body.targetPersona ?? "").trim();
  const customTone = String(body.customTone ?? "").trim().slice(0, 200);
  const angle: AngleId = body.angle || "default";

  if (domains.length === 0) {
    return Response.json(
      {
        error:
          parsedDomains.length > 0
            ? "All provided domains are on your suppression list."
            : "Provide at least 1 valid public domain (e.g. linear.app).",
      },
      { status: 400 },
    );
  }
  if (offer.length < 10) {
    return Response.json(
      { error: "Describe your offer in at least one concise sentence." },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();
  const batchStartedAt = performance.now();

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

      send("batch_start", {
        domains,
        totalRows: domains.length,
        angle,
        skippedSuppressed,
      });
      logEvent("batch_start", {
        domains: domains.length,
        skippedSuppressed,
        angle,
        customTone: Boolean(customTone),
      });

      let totalTokens = 0;
      let retriesTotal = 0;
      let hedgeTotal = 0;
      const batchAbort = new AbortController();
      let completedRows = 0;
      let blockedRows = 0;
      let activeModel: string | null = null;
      let usedFallback = false;
      let routedModelAnnounced = false;

      // Launch all domain pipelines in parallel; each row starts Fireworks immediately after its own crawl completes
      await Promise.allSettled(
        domains.map(async (domain, index) => {
          const rowId = `${index}-${domain}`;

          send("row_crawling", { rowId, index, domain });
          const crawl = await crawlDomainCached(domain);

          if (crawl.status !== "ok") {
            blockedRows += 1;
            send("row_blocked", {
              rowId,
              index,
              domain,
              companyName: crawl.companyNameGuess,
              crawlStatus: crawl.status,
              crawlErrorReason: crawl.errorReason || "Unable to fetch website",
              crawlMs: crawl.crawlMs,
            });
            return;
          }

          const availableSources: CrawlSourceType[] = crawl.pages.map(
            (p) => p.source,
          );

          send("row_crawled", {
            rowId,
            index,
            domain,
            companyName: crawl.companyNameGuess,
            crawledPages: crawl.pages,
            crawledContextText: crawl.combinedText,
            crawlMs: crawl.crawlMs,
          });

          const rowAbort = new AbortController();
          try {
            const messages = buildRowMessages({
              domain,
              companyNameGuess: crawl.companyNameGuess,
              offer,
              targetPersona,
              customTone,
              angle,
              crawledText: crawl.combinedText,
              availableSources,
            });

            const onParentAbort = () => rowAbort.abort();
            if (req.signal.aborted) rowAbort.abort();
            else req.signal.addEventListener("abort", onParentAbort, { once: true });
            if (batchAbort.signal.aborted) rowAbort.abort();
            else batchAbort.signal.addEventListener("abort", onParentAbort, { once: true });
            const rowTimer = setTimeout(() => rowAbort.abort(), ROW_TIMEOUT_MS);

            const consumeRowOnce = async () => {
            let rawBuffer = "";
            let lastEmitAt = 0;
            let lastTokens = 0;
            for await (const evt of streamFireworksCompletionHedged({
              messages,
              temperature: 0.3,
              maxTokens: 1120,
              signal: rowAbort.signal,
              hedgeAfterMs: Number(process.env.SALVO_HEDGE_MS || 2000),
            })) {
              if (evt.type === "start") {
                if (!activeModel) {
                  activeModel = evt.model;
                  usedFallback = evt.usedFallback;
                  send("batch_model", {
                    model: evt.model,
                    modelShort: formatModelShortName(evt.model),
                    usedFallback: evt.usedFallback,
                  });
                }
              } else if (evt.type === "model") {
                // Routed model served by Nexus (e.g. deepseek-v4p1-flash-1214-ultrafast)
                if (!routedModelAnnounced) {
                  routedModelAnnounced = true;
                  activeModel = evt.model;
                  usedFallback = evt.usedFallback;
                  send("batch_model", {
                    model: evt.model,
                    modelShort: formatModelShortName(evt.model),
                    usedFallback: evt.usedFallback,
                    routed: true,
                  });
                }
              } else if (evt.type === "token") {
                rawBuffer += evt.text;
                const tokenDelta = Math.max(0, evt.estimatedTokens - lastTokens);
                lastTokens = evt.estimatedTokens;
                totalTokens += tokenDelta;
                if (evt.estimatedTokens > MAX_ROW_TOKENS) {
                  throw new Error(
                    `Row exceeded the ${MAX_ROW_TOKENS}-token budget and was stopped.`,
                  );
                }
                if (totalTokens > MAX_BATCH_TOKENS) {
                  batchAbort.abort();
                  throw new Error(
                    `Batch exceeded the ${MAX_BATCH_TOKENS}-token budget and was stopped.`,
                  );
                }

                const now = performance.now();
                if (now - lastEmitAt >= 75) {
                  lastEmitAt = now;
                  send("row_token", {
                    rowId,
                    index,
                    domain,
                    rawPreview: rawBuffer,
                    rowTokens: evt.estimatedTokens,
                    batchTotalTokens: totalTokens,
                    elapsedMs: Math.round(now - batchStartedAt),
                  });
                }
              } else if (evt.type === "done") {
                const correction = evt.completionTokens - lastTokens;
                totalTokens = Math.max(0, totalTokens + correction);
                if (evt.retries) retriesTotal += evt.retries;
                if (evt.hedgeUsed) hedgeTotal += 1;

                const parsed = parseRowJsonOutput(
                  evt.content,
                  crawl.companyNameGuess,
                  availableSources[0] || "homepage",
                  crawl.combinedText,
                );

                return { parsed, evt };
              }
            }
            throw new Error("Model stream ended without a completion.");
            };

            const retryingEvent = (reason: string) =>
              send("row_retrying", { rowId, index, domain, reason });
            const isUnparseable = (err: unknown) =>
              err instanceof Error &&
              /^Model returned (unparseable JSON output|an empty JSON object)/.test(
                err.message,
              );
            const attemptWithRetry = async () => {
              try {
                const first = await consumeRowOnce();
                const p = first.parsed;
                const isEmptyOutput =
                  !p.emailBody &&
                  (p.signals?.length ?? 0) === 0 &&
                  !p.disqualifyingSignal;
                if (isEmptyOutput) {
                  retryingEvent("Empty model output — retrying once.");
                  return await consumeRowOnce();
                }
                return first;
              } catch (err) {
                if (isUnparseable(err) && !rowAbort.signal.aborted && !req.signal.aborted) {
                  retryingEvent("Unparseable model output — retrying once.");
                  return await consumeRowOnce();
                }
                throw err;
              }
            };

            try {
              const { parsed, evt } = await attemptWithRetry();

              completedRows += 1;

              send("row_done", {
                rowId,
                index,
                domain,
                result: parsed,
                angle,
                crawlMs: crawl.crawlMs,
                inferenceMs: evt.elapsedMs,
                ttftMs: evt.ttftMs,
                completionTokens: evt.completionTokens,
                tokensPerSec: evt.tokensPerSec,
                retries: evt.retries ?? 0,
                hedgeUsed: Boolean(evt.hedgeUsed),
                ungroundedSignals: parsed.ungroundedSignals ?? 0,
                batchTotalTokens: totalTokens,
                batchElapsedMs: Math.round(performance.now() - batchStartedAt),
              });
            } finally {
              clearTimeout(rowTimer);
              req.signal.removeEventListener("abort", onParentAbort);
              batchAbort.signal.removeEventListener("abort", onParentAbort);
            }
          } catch (err) {
            if (req.signal.aborted) return;
            let message =
              err instanceof Error ? err.message : "Model generation failed.";
            if (rowAbort.signal.aborted) {
              message = batchAbort.signal.aborted
                ? `Batch exceeded the ${MAX_BATCH_TOKENS}-token budget and was stopped.`
                : `Row timed out after ${(ROW_TIMEOUT_MS / 1000).toFixed(0)}s.`;
            }
            send("row_error", {
              rowId,
              index,
              domain,
              companyName: crawl.companyNameGuess,
              message,
            });
          }
        }),
      );

      const totalElapsedMs = Math.max(
        1,
        Math.round(performance.now() - batchStartedAt),
      );
      const aggregateTokensPerSec = Math.round(
        (totalTokens / (totalElapsedMs / 1000)) * 10,
      ) / 10;

      send("batch_done", {
        totalElapsedMs,
        totalTokens,
        aggregateTokensPerSec,
        completedRows,
        blockedRows,
        totalRows: domains.length,
        model: activeModel,
        modelShort: activeModel ? formatModelShortName(activeModel) : null,
        usedFallback,
        skippedSuppressed,
        retriesTotal,
        hedgeTotal,
      });
      logEvent("batch_done", {
        domains: domains.length,
        completedRows,
        blockedRows,
        skippedSuppressed,
        elapsedMs: totalElapsedMs,
        totalTokens,
        model: activeModel,
        retriesTotal,
        hedgeTotal,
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
