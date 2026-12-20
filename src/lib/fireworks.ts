export const FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";

// Nexus plan keys route through the "nexus" router (which serves the current
// Ultra-fast model, e.g. deepseek-v4p1-flash-1214-ultrafast). Direct
// accounts/fireworks/... model IDs return HTTP 403 on this plan, so fallbacks
// are the alternate router aliases rather than raw model IDs.
export const DEFAULT_FIREWORKS_MODEL =
  process.env.FIREWORKS_MODEL?.trim() || "nexus";

export const FALLBACK_FIREWORKS_MODELS = ["auto", "firerouter"];

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface StreamCompletionOptions {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface FireworksPerfMetrics {
  [key: string]: string | number | undefined;
}

export type FireworksStreamEvent =
  | {
      type: "start";
      model: string;
      usedFallback: boolean;
    }
  | {
      type: "model";
      model: string;
      usedFallback: boolean;
    }
  | {
      type: "token";
      text: string;
      estimatedTokens: number;
      elapsedMs: number;
      ttftMs: number;
    }
  | {
      type: "done";
      model: string;
      usedFallback: boolean;
      content: string;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      elapsedMs: number;
      ttftMs: number;
      tokensPerSec: number;
      perfMetrics?: FireworksPerfMetrics;
      retries?: number;
      hedgeUsed?: boolean;
    };

export function getFireworksApiKey(): string | null {
  const key = process.env.FIREWORKS_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

type DoneEvent = Extract<FireworksStreamEvent, { type: "done" }>;

/**
 * Tail-latency hedge for parallel batches: if a stream hasn't finished after
 * `hedgeAfterMs`, fire one duplicate request and take whichever stream
 * completes first. Normal rows finish in ~1.4–2.0s and never trigger it; a
 * single provider-throttled straggler (~7–8s) no longer stretches the whole
 * 10-account batch past the ~5s promise.
 */
export async function* streamFireworksCompletionHedged(
  options: StreamCompletionOptions & { hedgeAfterMs?: number },
): AsyncGenerator<FireworksStreamEvent, void, unknown> {
  const { hedgeAfterMs = 2000, ...baseOptions } = options;
  const primaryController = new AbortController();
  const hedgeController = new AbortController();

  const onParentAbort = () => {
    primaryController.abort();
    hedgeController.abort();
  };
  if (baseOptions.signal) {
    if (baseOptions.signal.aborted) onParentAbort();
    else baseOptions.signal.addEventListener("abort", onParentAbort, { once: true });
  }

  let hedgeTimer: ReturnType<typeof setTimeout> | null = null;
  let hedgePromise: Promise<{ model: string | null; done: DoneEvent } | null> | null =
    null;

  const startHedge = () => {
    if (hedgePromise) return hedgePromise;
    hedgePromise = (async () => {
      let model: string | null = null;
      try {
        for await (const evt of streamFireworksCompletion({
          ...baseOptions,
          signal: hedgeController.signal,
        })) {
          if (evt.type === "start" || evt.type === "model") model = evt.model;
          if (evt.type === "done") return { model, done: evt };
        }
      } catch {
        return null;
      }
      return null;
    })();
    return hedgePromise;
  };

  // Only resolves when the hedge actually produces a completion; if the hedge
  // fails, this promise stays pending and the primary stream finishes normally.
  const hedgeRace = new Promise<{ model: string | null; done: DoneEvent }>(
    (resolve) => {
      hedgeTimer = setTimeout(() => {
        void startHedge().then((res) => {
          if (res) resolve(res);
        });
      }, hedgeAfterMs);
    },
  );

  const primary = streamFireworksPrimary();

  function streamFireworksCompletionWithSignal() {
    return streamFireworksCompletion({
      ...baseOptions,
      signal: primaryController.signal,
    });
  }

  function streamFireworksPrimary() {
    return streamFireworksCompletionWithSignal()[Symbol.asyncIterator]();
  }

  try {
    while (true) {
      const nextPromise = primary.next();
      const winner = await Promise.race([
        nextPromise.then((r) => ({ source: "primary" as const, r })),
        hedgeRace.then((res) => ({ source: "hedge" as const, res })),
      ]);

      if (winner.source === "hedge") {
        primaryController.abort();
        const { model, done } = winner.res;
        const routed = model ?? done.model;
        yield { type: "start", model: routed, usedFallback: done.usedFallback };
        if (model) {
          yield { type: "model", model, usedFallback: done.usedFallback };
        }
        yield { ...done, hedgeUsed: true };
        return;
      }

      const { r } = winner;
      if (r.done) break;
      const evt = r.value;
      yield evt;
      if (evt.type === "done") return;
    }
  } finally {
    if (hedgeTimer) clearTimeout(hedgeTimer);
    hedgeController.abort();
    primaryController.abort();
    if (baseOptions.signal) {
      baseOptions.signal.removeEventListener("abort", onParentAbort);
    }
  }
}

export function formatModelShortName(modelId: string): string {
  const parts = modelId.split("/");
  return parts[parts.length - 1] || modelId;
}

function estimateTokenDelta(text: string): number {
  if (!text) return 0;
  // Rough live estimate (~4 chars/token, min 1 per non-empty chunk)
  // Replaced by exact Fireworks usage.completion_tokens when the final chunk arrives.
  return Math.max(1, Math.round(text.length / 3.8));
}

async function openFireworksStream(
  apiKey: string,
  model: string,
  options: StreamCompletionOptions,
  sendReasoningEffort: boolean,
): Promise<Response> {
  return fetch(`${FIREWORKS_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: options.messages,
      stream: true,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 700,
      stream_options: { include_usage: true },
      perf_metrics_in_response: true,
      // DeepSeek Ultra-fast models emit hidden reasoning tokens by default which
      // balloon TTFT and can truncate JSON; "none" disables them cleanly.
      ...(sendReasoningEffort ? { reasoning_effort: "none" } : {}),
    }),
    signal: options.signal,
  });
}

export async function* streamFireworksCompletion(
  options: StreamCompletionOptions,
): AsyncGenerator<FireworksStreamEvent, void, unknown> {
  const apiKey = getFireworksApiKey();
  if (!apiKey) {
    throw new Error(
      "FIREWORKS_API_KEY is not configured on the server. Add it to .env.local or Vercel Environment Variables.",
    );
  }

  const primaryModel = options.model?.trim() || DEFAULT_FIREWORKS_MODEL;
  const candidateModels = [
    primaryModel,
    ...FALLBACK_FIREWORKS_MODELS.filter((m) => m !== primaryModel),
  ];

  const startedAt = performance.now();
  let response: Response | null = null;
  let activeModel = primaryModel;
  let usedFallback = false;
  let lastErrorText = "";
  let retries = 0;

  for (let i = 0; i < candidateModels.length; i++) {
    const candidate = candidateModels[i];
    let res: Response | null = null;
    let errBody = "";
    let candidateRetries = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      res = await openFireworksStream(apiKey, candidate, options, true);
      if (!res.ok || !res.body) {
        errBody = await res.text().catch(() => "");

        // Some models/routes reject the reasoning_effort flag — retry once without it
        if (
          (res.status === 400 || res.status === 422) &&
          /reasoning/i.test(errBody)
        ) {
          res = await openFireworksStream(apiKey, candidate, options, false);
          if (!res.ok || !res.body) {
            errBody = await res.text().catch(() => errBody);
          }
        }
      }

      if (res.ok && res.body) break;

      // Transient provider failures: retry same candidate with exponential backoff.
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < 2 && !options.signal?.aborted) {
        candidateRetries += 1;
        const delay = 250 * 2 ** attempt + Math.floor(Math.random() * 120);
        await new Promise<void>((resolve, reject) => {
          const onAbort = () => {
            clearTimeout(timer);
            reject(new Error("Aborted"));
          };
          const timer = setTimeout(() => {
            options.signal?.removeEventListener("abort", onAbort);
            resolve();
          }, delay);
          if (options.signal) {
            if (options.signal.aborted) onAbort();
            else options.signal.addEventListener("abort", onAbort, { once: true });
          }
        });
        continue;
      }
      break;
    }

    if (res && res.ok && res.body) {
      response = res;
      activeModel = candidate;
      usedFallback = i > 0;
      retries = candidateRetries;
      break;
    }

    const status = res?.status ?? 0;
    lastErrorText = `Fireworks API (${status}) on ${candidate}: ${errBody.slice(0, 280)}`;

    // Retry next fallback on model-not-found / not-enabled / unsupported-model errors
    // (Nexus-plan keys return 403 for direct model IDs they don't expose).
    const isModelUnavailable =
      status === 404 ||
      status === 403 ||
      (status === 400 &&
        /model|not found|does not exist|unsupported|not enabled/i.test(errBody));

    if (!isModelUnavailable) {
      throw new Error(lastErrorText);
    }
  }

  if (!response || !response.body) {
    throw new Error(lastErrorText || "Failed to connect to Fireworks inference API.");
  }

  yield { type: "start", model: activeModel, usedFallback };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullContent = "";
  let estimatedTokens = 0;
  let ttftMs = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let perfMetrics: FireworksPerfMetrics | undefined;
  let routedModel: string | null = null;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith("data:")) continue;

        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;

        let parsed: {
          model?: string;
          choices?: Array<{
            delta?: { content?: string | null };
            finish_reason?: string | null;
          }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            total_tokens?: number;
          };
          perf_metrics?: FireworksPerfMetrics;
        };

        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }

        // Surface the real routed model the Nexus router actually served
        // (e.g. "deepseek-v4p1-flash-1214-ultrafast"), not just the alias requested.
        if (!routedModel && typeof parsed.model === "string" && parsed.model.trim()) {
          routedModel = parsed.model.trim();
          yield { type: "model", model: routedModel, usedFallback };
        }

        if (parsed.usage) {
          promptTokens = parsed.usage.prompt_tokens ?? promptTokens;
          completionTokens = parsed.usage.completion_tokens ?? completionTokens;
          totalTokens = parsed.usage.total_tokens ?? totalTokens;
        }

        if (parsed.perf_metrics) {
          perfMetrics = parsed.perf_metrics;
        }

        const deltaText = parsed.choices?.[0]?.delta?.content;
        if (deltaText) {
          const nowMs = Math.round(performance.now() - startedAt);
          if (ttftMs === 0) ttftMs = nowMs;
          fullContent += deltaText;
          estimatedTokens += estimateTokenDelta(deltaText);

          yield {
            type: "token",
            text: deltaText,
            estimatedTokens,
            elapsedMs: nowMs,
            ttftMs,
          };
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
  const finalCompletionTokens = completionTokens || estimatedTokens;
  const finalTotalTokens = totalTokens || promptTokens + finalCompletionTokens;
  // Compute generation tok/s over decode window if TTFT is available, else overall elapsed
  const decodeMs = Math.max(50, ttftMs > 0 && elapsedMs > ttftMs ? elapsedMs - ttftMs : elapsedMs);
  const tokensPerSec = Math.round((finalCompletionTokens / (decodeMs / 1000)) * 10) / 10;

  yield {
    type: "done",
    model: routedModel || activeModel,
    usedFallback,
    content: fullContent,
    promptTokens,
    completionTokens: finalCompletionTokens,
    totalTokens: finalTotalTokens,
    elapsedMs,
    ttftMs: ttftMs || elapsedMs,
    tokensPerSec,
    perfMetrics,
    retries,
  };
}
