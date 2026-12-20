import { NextRequest } from "next/server";
import { crawlDomainCached, normalizeDomainInput } from "@/lib/crawler";
import { getFireworksApiKey, streamFireworksCompletion } from "@/lib/fireworks";
import { buildRowMessages, parseRowJsonOutput } from "@/lib/prompts";
import type { AngleId, CrawlSourceType } from "@/lib/types";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface SingleRowRequestBody {
  domain?: string;
  companyName?: string;
  offer?: string;
  targetPersona?: string;
  angle?: AngleId;
  manualNote?: string;
  customTone?: string;
  forceRecrawl?: boolean;
  cachedContextText?: string;
  cachedSources?: CrawlSourceType[];
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "row", limit: 30, windowMs: 60000, maxBytes: 200000 });
  if (guarded) return guarded;
  if (!getFireworksApiKey()) {
    return Response.json(
      { error: "FIREWORKS_API_KEY is not configured on the server." },
      { status: 500 },
    );
  }

  let body: SingleRowRequestBody;
  try {
    body = (await req.json()) as SingleRowRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const domain = normalizeDomainInput(body.domain || "") || (body.domain || "").trim();
  const offer = String(body.offer ?? "").trim();
  const targetPersona = String(body.targetPersona ?? "").trim();
  const angle: AngleId = body.angle || "default";
  const manualNote = String(body.manualNote ?? "").trim();
  const customTone = String(body.customTone ?? "").trim().slice(0, 200);
  const forceRecrawl = Boolean(body.forceRecrawl);
  const MAX_ROW_TOKENS = Number(process.env.SALVO_MAX_ROW_TOKENS || 8000);
  const ROW_TIMEOUT_MS = Number(process.env.SALVO_ROW_TIMEOUT_MS || 20000);
  const cachedContextText = String(body.cachedContextText ?? "").trim();

  if (!domain || offer.length < 10) {
    return Response.json(
      { error: "Provide a valid domain and offer." },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let rowAbort: AbortController | null = null;
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        let contextText = cachedContextText;
        let sources: CrawlSourceType[] =
          body.cachedSources && body.cachedSources.length > 0
            ? body.cachedSources
            : ["homepage"];
        let companyNameGuess = body.companyName?.trim() || domain;
        let crawlMs = 0;
        let crawledPages: unknown[] = [];

        if (manualNote.length >= 10) {
          contextText = `=== SOURCE: MANUAL OPERATOR NOTE (${domain}) ===\n${manualNote}`;
          sources = ["manual"];
          send("row_crawled", {
            domain,
            companyName: companyNameGuess,
            crawlStatus: "manual",
            crawledContextText: contextText,
            crawlMs: 0,
          });
        } else if (!contextText) {
          send("row_crawling", { domain });
          const crawl = await crawlDomainCached(domain, { fresh: forceRecrawl });
          crawlMs = crawl.crawlMs;
          companyNameGuess = crawl.companyNameGuess;

          if (crawl.status !== "ok") {
            send("row_blocked", {
              domain,
              companyName: crawl.companyNameGuess,
              crawlStatus: crawl.status,
              crawlErrorReason: crawl.errorReason || "Unable to fetch website",
              crawlMs,
            });
            controller.close();
            return;
          }

          contextText = crawl.combinedText;
          sources = crawl.pages.map((p) => p.source);
          crawledPages = crawl.pages;

          send("row_crawled", {
            domain,
            companyName: crawl.companyNameGuess,
            crawlStatus: "ok",
            crawledPages,
            crawledContextText: contextText,
            crawlMs,
          });
        }

        const messages = buildRowMessages({
          domain,
          companyNameGuess,
          offer,
          targetPersona,
          angle,
          customTone,
          crawledText: contextText,
          availableSources: sources,
        });

        const controllerRow = new AbortController();
        rowAbort = controllerRow;
        const onParentAbort = () => controllerRow.abort();
        if (req.signal.aborted) controllerRow.abort();
        else req.signal.addEventListener("abort", onParentAbort, { once: true });
        const rowTimer = setTimeout(() => controllerRow.abort(), ROW_TIMEOUT_MS);

        const consumeOnce = async () => {
          let rawBuffer = "";
          let lastEmitAt = 0;
          for await (const evt of streamFireworksCompletion({
            messages,
            temperature: 0.3,
            maxTokens: 1120,
            signal: controllerRow.signal,
          })) {
            if (evt.type === "token") {
              rawBuffer += evt.text;
              if (evt.estimatedTokens > MAX_ROW_TOKENS) {
                throw new Error(
                  `Row exceeded the ${MAX_ROW_TOKENS}-token budget and was stopped.`,
                );
              }
              const now = performance.now();
              if (now - lastEmitAt >= 65) {
                lastEmitAt = now;
                send("row_token", {
                  domain,
                  rawPreview: rawBuffer,
                  rowTokens: evt.estimatedTokens,
                });
              }
            } else if (evt.type === "done") {
              const parsed = parseRowJsonOutput(
                evt.content,
                companyNameGuess,
                sources[0] || "homepage",
                contextText,
              );
              return { parsed, evt };
            }
          }
          throw new Error("Model stream ended without a completion.");
        };

        const isUnparseable = (err: unknown) =>
          err instanceof Error &&
          /^Model returned (unparseable JSON output|an empty JSON object)/.test(
            err.message,
          );
        const attemptWithRetry = async () => {
          try {
            const first = await consumeOnce();
            const p = first.parsed;
            const isEmptyOutput =
              !p.emailBody &&
              (p.signals?.length ?? 0) === 0 &&
              !p.disqualifyingSignal;
            if (isEmptyOutput) {
              send("row_retrying", {
                domain,
                reason: "Empty model output — retrying once.",
              });
              return await consumeOnce();
            }
            return first;
          } catch (err) {
            if (isUnparseable(err) && !controllerRow.signal.aborted && !req.signal.aborted) {
              send("row_retrying", {
                domain,
                reason: "Unparseable model output — retrying once.",
              });
              return await consumeOnce();
            }
            throw err;
          }
        };

        try {
          const { parsed, evt } = await attemptWithRetry();
          send("row_done", {
            domain,
            result: parsed,
            angle,
            crawlMs,
            inferenceMs: evt.elapsedMs,
            ttftMs: evt.ttftMs,
            completionTokens: evt.completionTokens,
            tokensPerSec: evt.tokensPerSec,
            crawledContextText: contextText,
            retries: evt.retries ?? 0,
            ungroundedSignals: parsed.ungroundedSignals ?? 0,
          });
        } finally {
          clearTimeout(rowTimer);
          req.signal.removeEventListener("abort", onParentAbort);
        }
      } catch (err) {
        if (!req.signal.aborted) {
          let message = err instanceof Error ? err.message : "Generation failed.";
          if (rowAbort?.signal.aborted) {
            message = `Row timed out after ${(ROW_TIMEOUT_MS / 1000).toFixed(0)}s.`;
          }
          send("row_error", { domain, message });
        }
      } finally {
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
