"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  Play,
  RotateCcw,
  Zap,
} from "lucide-react";

interface HealthState {
  ok: boolean;
  fireworksConfigured: boolean;
  defaultModel: string;
  defaultModelShort: string;
}

const DEFAULT_TEST_PROMPT =
  "Write a crisp 3-sentence cold outbound email to the Head of Growth at Linear pitching a 5-second batch account research engine, followed by a 1-sentence LinkedIn DM. No fluff or sales clichés.";

export function StreamingSkeletonTest() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [prompt, setPrompt] = useState(DEFAULT_TEST_PROMPT);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<"idle" | "streaming" | "done" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [ttftMs, setTtftMs] = useState<number | null>(null);
  const [tokens, setTokens] = useState(0);
  const [tokensPerSec, setTokensPerSec] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthState) => setHealth(data))
      .catch(() => setHealth(null));

    return () => {
      abortRef.current?.abort();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const stopTimer = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const runStreamTest = async () => {
    abortRef.current?.abort();
    stopTimer();

    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("streaming");
    setOutput("");
    setErrorMessage(null);
    setElapsedMs(0);
    setTtftMs(null);
    setTokens(0);
    setTokensPerSec(null);
    setUsedFallback(false);

    startTimeRef.current = performance.now();
    const tick = () => {
      setElapsedMs(Math.round(performance.now() - startTimeRef.current));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    try {
      const res = await fetch("/api/stream-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Request failed with status ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const block of chunks) {
          const lines = block.split("\n");
          let dataLine = "";
          currentEvent = "";

          for (const line of lines) {
            if (line.startsWith("event:")) currentEvent = line.slice(6).trim();
            if (line.startsWith("data:")) dataLine += line.slice(5).trim();
          }

          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);

          if (currentEvent === "start") {
            setActiveModel(payload.model);
            setUsedFallback(Boolean(payload.usedFallback));
          } else if (currentEvent === "token") {
            setOutput((prev) => prev + payload.text);
            setTokens(payload.estimatedTokens);
            if (payload.ttftMs) setTtftMs(payload.ttftMs);
            const decodeSec = Math.max(
              0.08,
              (payload.elapsedMs - (payload.ttftMs || 0)) / 1000,
            );
            setTokensPerSec(Math.round(payload.estimatedTokens / decodeSec));
          } else if (currentEvent === "done") {
            stopTimer();
            setElapsedMs(payload.elapsedMs);
            setTtftMs(payload.ttftMs);
            setTokens(payload.completionTokens);
            setTokensPerSec(Math.round(payload.tokensPerSec));
            setActiveModel(payload.model);
            setUsedFallback(Boolean(payload.usedFallback));
            setStatus("done");
          } else if (currentEvent === "error") {
            throw new Error(payload.message || "Fireworks stream failed.");
          }
        }
      }

      stopTimer();
      setStatus((prev) => (prev === "streaming" ? "done" : prev));
    } catch (err) {
      stopTimer();
      if ((err as Error).name === "AbortError") {
        setStatus("idle");
        return;
      }
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "Stream test failed.");
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const modelLabel = activeModel
    ? activeModel.split("/").pop()
    : health?.defaultModelShort || "deepseek-v4p1-flash-1017-ultrafast";

  return (
    <div className="flex min-h-screen flex-col">
      {/* Slim Product Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-canvas">
              <Zap className="h-3.5 w-3.5 fill-accent text-accent" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-[15px] font-semibold tracking-tight text-ink">
                Salvo
              </span>
              <span className="hidden text-xs text-ink-subtle sm:inline">
                Pipeline Skeleton · Step 1
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted md:inline-flex">
              {modelLabel}
            </span>
            {health && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                  health.fireworksConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health.fireworksConfigured ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {health.fireworksConfigured ? "Fireworks Ready" : "API Key Pending"}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Tool Surface */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {/* Live Telemetry HUD */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Elapsed
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
              {(elapsedMs / 1000).toFixed(2)}s
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              TTFT
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
              {ttftMs !== null ? `${ttftMs}ms` : "—"}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Tokens
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
              {tokens.toLocaleString()}
            </div>
          </div>

          <div className="rounded-xl border border-accent-border bg-accent-soft/60 px-4 py-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-accent">
              Throughput
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-accent">
              {tokensPerSec !== null ? `${tokensPerSec} tok/s` : "—"}
            </div>
          </div>
        </section>

        {/* Input & Trigger */}
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="smoke-prompt"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Fireworks Ultra-Fast Stream Smoke Test
              </label>
              <span className="font-mono text-[11px] text-ink-subtle">
                POST /api/stream-test → SSE
              </span>
            </div>

            <textarea
              id="smoke-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full resize-none rounded-xl border border-border bg-canvas px-3.5 py-3 text-sm leading-relaxed text-ink outline-none transition focus:border-ink"
              placeholder="Enter a prompt to test Fireworks Ultra-fast streaming..."
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">
                Verifies live token streaming, TTFT, and server-side Fireworks routing before building the 10-domain parallel batch engine.
              </p>

              <button
                type="button"
                onClick={runStreamTest}
                disabled={status === "streaming" || !prompt.trim()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "streaming" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Streaming…
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Run Stream Test
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Output / Error Card */}
        <section className="flex min-h-[220px] flex-col rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <span>Live Stream Output</span>
              {status === "done" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium normal-case text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Completed
                </span>
              )}
              {usedFallback && (
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-normal normal-case text-ink-muted">
                  Fallback model active
                </span>
              )}
            </div>

            {output && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-canvas px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:border-border-strong hover:text-ink"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            )}
          </div>

          {status === "error" && errorMessage ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                Stream request failed
              </div>
              <p className="font-mono text-xs leading-relaxed text-red-800">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={runStreamTest}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-900 transition hover:bg-red-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : output ? (
            <div className="whitespace-pre-wrap text-[15px] leading-7 text-ink">
              {output}
              {status === "streaming" && (
                <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-accent align-middle" />
              )}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-ink-subtle">
              Click <span className="mx-1 font-medium text-ink">Run Stream Test</span> to verify live Fireworks Ultra-fast inference.
            </div>
          )}
        </section>
      </main>

      {/* Footer Badge */}
      <footer className="border-t border-border bg-canvas py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-ink-subtle sm:px-6">
          <span>Salvo · Batch Outbound Research &amp; Personalization</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-medium text-ink-muted">
            <Zap className="h-3 w-3 fill-accent text-accent" />
            Built with Nexus / Fireworks Ultra-fast
          </span>
        </div>
      </footer>
    </div>
  );
}
