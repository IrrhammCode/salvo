export const FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";

export const DEFAULT_FIREWORKS_MODEL =
  process.env.FIREWORKS_MODEL?.trim() ||
  "accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast";

export const FALLBACK_FIREWORKS_MODELS = [
  "accounts/fireworks/models/deepseek-v4p1-flash",
  "accounts/fireworks/models/glm-5p3-flash",
  "accounts/fireworks/models/llama-v3p3-70b-instruct",
];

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
    };

export function getFireworksApiKey(): string | null {
  const key = process.env.FIREWORKS_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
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

  for (let i = 0; i < candidateModels.length; i++) {
    const candidate = candidateModels[i];
    const res = await openFireworksStream(apiKey, candidate, options);

    if (res.ok && res.body) {
      response = res;
      activeModel = candidate;
      usedFallback = i > 0;
      break;
    }

    const errBody = await res.text().catch(() => "");
    lastErrorText = `Fireworks API (${res.status}) on ${candidate}: ${errBody.slice(0, 280)}`;

    // Only retry next fallback on model-not-found / unsupported-model style 400/404 errors
    const isModelUnavailable =
      res.status === 404 ||
      (res.status === 400 && /model|not found|does not exist|unsupported/i.test(errBody));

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
    model: activeModel,
    usedFallback,
    content: fullContent,
    promptTokens,
    completionTokens: finalCompletionTokens,
    totalTokens: finalTotalTokens,
    elapsedMs,
    ttftMs: ttftMs || elapsedMs,
    tokensPerSec,
    perfMetrics,
  };
}
