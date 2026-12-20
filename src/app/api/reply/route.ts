import { NextRequest } from "next/server";
import { getFireworksApiKey, streamFireworksCompletion } from "@/lib/fireworks";
import { guardApi, logEvent } from "@/lib/api-guard";
import {
  buildReplyTriageMessages,
  deterministicTriage,
  parseReplyTriage,
  type ReplyTriageHistoryItem,
  type ReplyTriageResult,
} from "@/lib/reply-triage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface ReplyRequestBody {
  replyText?: string;
  companyName?: string;
  offer?: string;
  senderName?: string;
  history?: Array<{ direction?: string; at?: string; body?: string }>;
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "reply",
    limit: 20,
    windowMs: 60_000,
    maxBytes: 16_000,
  });
  if (guarded) return guarded;

  let body: ReplyRequestBody;
  try {
    body = (await req.json()) as ReplyRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const replyText = String(body.replyText ?? "").trim().slice(0, 4000);
  if (replyText.length < 2) {
    return Response.json(
      { error: "Paste the prospect's reply (at least a couple of words)." },
      { status: 400 },
    );
  }
  const companyName = String(body.companyName ?? "").trim().slice(0, 120);
  const offer = String(body.offer ?? "").trim().slice(0, 2000);
  const senderName = String(body.senderName ?? "").trim().slice(0, 60);

  const history: ReplyTriageHistoryItem[] = (Array.isArray(body.history) ? body.history : [])
    .filter((h) => h && (h.direction === "in" || h.direction === "out") && typeof h.body === "string" && h.body.trim())
    .slice(-8)
    .map((h) => ({
      direction: h.direction === "out" ? ("out" as const) : ("in" as const),
      at: typeof h.at === "string" ? h.at.slice(0, 32) : undefined,
      body: String(h.body).slice(0, 1200),
    }));

  const fallback = deterministicTriage({ replyText, companyName, offer, senderName });

  if (!getFireworksApiKey()) {
    return Response.json(fallback);
  }

  const startedAt = performance.now();
  try {
    const messages = buildReplyTriageMessages({ replyText, companyName, offer, senderName, history });
    let finalContent = "";
    let completionTokens = 0;
    for await (const evt of streamFireworksCompletion({
      messages,
      temperature: 0.25,
      maxTokens: 640,
      signal: req.signal,
    })) {
      if (evt.type === "done") {
        finalContent = evt.content;
        completionTokens = evt.completionTokens;
      }
    }

    const parsed = parseReplyTriage(finalContent, fallback);
    const result: ReplyTriageResult = {
      ...parsed,
      elapsedMs: Math.round(performance.now() - startedAt),
      tokens: completionTokens,
    };
    logEvent("reply_triaged", {
      classification: result.classification,
      source: result.source,
      elapsedMs: result.elapsedMs,
    });
    return Response.json(result);
  } catch (err) {
    logEvent("reply_triage_fallback", {
      reason: err instanceof Error ? err.message.slice(0, 120) : "unknown",
    });
    return Response.json({
      ...fallback,
      elapsedMs: Math.round(performance.now() - startedAt),
    });
  }
}
