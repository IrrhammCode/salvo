import { NextRequest } from "next/server";
import { streamFireworksCompletion } from "@/lib/fireworks";
import { guardApi } from "@/lib/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DEFAULT_PROMPT =
  "Write a crisp, high-signal 3-sentence cold outbound email to the Head of Growth at Linear pitching a 5-second account research tool, followed by a 1-sentence LinkedIn DM. No fluff, no clichés.";

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, { name: "stream-test", limit: 10, windowMs: 60000, maxBytes: 20000 });
  if (guarded) return guarded;
  let prompt = DEFAULT_PROMPT;
  let model: string | undefined;

  try {
    const body = (await req.json()) as { prompt?: string; model?: string };
    if (body.prompt && body.prompt.trim().length > 0) {
      prompt = body.prompt.trim().slice(0, 1200);
    }
    if (body.model && body.model.trim().length > 0) {
      model = body.model.trim();
    }
  } catch {
    // Allow empty POST body to run the default smoke prompt
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        for await (const evt of streamFireworksCompletion({
          model,
          temperature: 0.4,
          maxTokens: 350,
          signal: req.signal,
          messages: [
            {
              role: "system",
              content:
                "You are a sharp B2B GTM copywriter. Be concise, concrete, and completely free of sales clichés.",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
        })) {
          send(evt.type, evt);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unknown streaming error occurred.";
        send("error", { message });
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
