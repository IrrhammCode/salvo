import { NextRequest } from "next/server";
import { getFireworksApiKey, streamFireworksCompletion } from "@/lib/fireworks";
import {
  buildFallbackVerdict,
  buildVerdictMessages,
  safeParseLlmJson,
} from "@/lib/prompts";
import type { AngleId, BatchRowResult, BatchVerdict } from "@/lib/types";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface VerdictRequestBody {
  offer?: string;
  angle?: AngleId;
  rows?: BatchRowResult[];
  localMemoryNote?: string;
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "verdict", limit: 20, windowMs: 60000, maxBytes: 300000 });
  if (guarded) return guarded;
  let body: VerdictRequestBody;
  try {
    body = (await req.json()) as VerdictRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const offer = String(body.offer ?? "").trim();
  const angle: AngleId = body.angle || "default";
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const customTone = String((body as { customTone?: string }).customTone ?? "").trim().slice(0, 200);

  if (rows.length === 0) {
    return Response.json({ error: "No rows provided for verdict." }, { status: 400 });
  }

  const fallback = buildFallbackVerdict(rows, angle);
  if (!getFireworksApiKey()) {
    return Response.json(fallback);
  }

  const startedAt = performance.now();
  try {
    const messages = buildVerdictMessages({
      offer,
      angle,
      rows,
      localMemoryNote: body.localMemoryNote,
      customTone,
    });
    let finalContent = "";
    let completionTokens = 0;

    for await (const evt of streamFireworksCompletion({
      messages,
      temperature: 0.25,
      maxTokens: 720,
      signal: req.signal,
    })) {
      if (evt.type === "done") {
        finalContent = evt.content;
        completionTokens = evt.completionTokens;
      }
    }

    const parsed = safeParseLlmJson<Partial<BatchVerdict>>(finalContent);
    const rowByDomain = new Map(rows.map((r) => [r.domain.toLowerCase(), r]));

    const contactFirst = Array.isArray(parsed.contactFirst)
      ? parsed.contactFirst
          .slice(0, 3)
          .map((item) => {
            const matched = rowByDomain.get(String(item.domain || "").toLowerCase());
            return {
              domain: matched?.domain || String(item.domain || ""),
              companyName: matched?.companyName || String(item.companyName || item.domain || ""),
              // Always anchor score to the actual code-summed row score, never letting verdict invent a different number
              icpScore: matched?.icpScore ?? Number(item.icpScore || 0),
              reason: String(item.reason || matched?.verdictReason || "").trim(),
            };
          })
          // Only keep picks that map to a real row in this batch — never let the
          // model invent a domain that wasn't judged.
          .filter((item) => rowByDomain.has(item.domain.toLowerCase()))
      : fallback.contactFirst;

    const skipList = Array.isArray(parsed.skipList)
      ? parsed.skipList
          .slice(0, 8)
          .map((item) => {
            const matched = rowByDomain.get(String(item.domain || "").toLowerCase());
            return {
              domain: matched?.domain || String(item.domain || ""),
              companyName: matched?.companyName || String(item.companyName || item.domain || ""),
              disqualifyingSignal: String(
                item.disqualifyingSignal ||
                  matched?.disqualifyingSignal ||
                  matched?.crawlErrorReason ||
                  "Weak fit against offer",
              ).trim(),
            };
          })
          .filter((item) => rowByDomain.has(item.domain.toLowerCase()))
      : fallback.skipList;

    const verdict: BatchVerdict = {
      angle,
      patternAcrossBatch:
        typeof parsed.patternAcrossBatch === "string" &&
        parsed.patternAcrossBatch.trim().length > 0
          ? parsed.patternAcrossBatch.trim()
          : fallback.patternAcrossBatch,
      recommendedAngleNote:
        typeof parsed.recommendedAngleNote === "string" &&
        parsed.recommendedAngleNote.trim().length > 0
          ? parsed.recommendedAngleNote.trim()
          : fallback.recommendedAngleNote,
      contactFirst: contactFirst.length > 0 ? contactFirst : fallback.contactFirst,
      skipList,
      elapsedMs: Math.round(performance.now() - startedAt),
      tokens: completionTokens,
      source: "fireworks",
    };

    return Response.json(verdict);
  } catch (err) {
    console.error(
      "[api/verdict] synthesis failed, serving deterministic fallback:",
      err instanceof Error ? err.message : err,
    );
    return Response.json({
      ...fallback,
      elapsedMs: Math.round(performance.now() - startedAt),
    });
  }
}
