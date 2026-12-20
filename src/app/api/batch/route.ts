import { NextRequest } from "next/server";
import { crawlDomain, parseDomainList } from "@/lib/crawler";
import {
  formatModelShortName,
  getFireworksApiKey,
  streamFireworksCompletionHedged,
} from "@/lib/fireworks";
import { buildRowMessages, parseRowJsonOutput } from "@/lib/prompts";
import type { AngleId, CrawlSourceType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface BatchRequestBody {
  domains?: string[] | string;
  offer?: string;
  targetPersona?: string;
  angle?: AngleId;
  customTone?: string;
}

export async function POST(req: NextRequest) {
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
  const domains = parseDomainList(rawDomains, 10);
  const offer = String(body.offer ?? "").trim();
  const targetPersona = String(body.targetPersona ?? "").trim();
  const customTone = String(body.customTone ?? "").trim().slice(0, 200);
  const angle: AngleId = body.angle || "default";

  if (domains.length === 0) {
    return Response.json(
      { error: "Provide at least 1 valid public domain (e.g. linear.app)." },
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
      });

      let totalTokens = 0;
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
          const crawl = await crawlDomain(domain);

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

            let rawBuffer = "";
            let lastEmitAt = 0;
            let lastTokens = 0;

            for await (const evt of streamFireworksCompletionHedged({
              messages,
              temperature: 0.3,
              maxTokens: 1120,
              signal: req.signal,
              hedgeAfterMs: 2000,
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

                const parsed = parseRowJsonOutput(
                  evt.content,
                  crawl.companyNameGuess,
                  availableSources[0] || "homepage",
                );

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
                  batchTotalTokens: totalTokens,
                  batchElapsedMs: Math.round(performance.now() - batchStartedAt),
                });
              }
            }
          } catch (err) {
            if (req.signal.aborted) return;
            const message =
              err instanceof Error ? err.message : "Model generation failed.";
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
