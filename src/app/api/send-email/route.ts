import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { getSmtpConfig, sendEmailViaSmtp } from "@/lib/email-send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const guarded = await guardApi(req, { name: "send-email-info", limit: 60, windowMs: 60_000 });
  if (guarded) return guarded;
  const config = getSmtpConfig();
  return Response.json({
    configured: Boolean(config),
    from: config?.from ?? null,
    fromName: config?.fromName || null,
  });
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "send-email",
    limit: 20,
    windowMs: 60_000,
    maxBytes: 30_000,
  });
  if (guarded) return guarded;

  let body: {
    to?: string;
    subject?: string;
    body?: string;
    replyTo?: string;
    smtp?: {
      host?: string;
      port?: number | string;
      secure?: boolean;
      user?: string;
      pass?: string;
      from?: string;
      fromName?: string;
    };
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const result = await sendEmailViaSmtp({
    to: String(body.to ?? ""),
    subject: String(body.subject ?? ""),
    body: String(body.body ?? ""),
    replyTo: body.replyTo ? String(body.replyTo) : undefined,
    smtp: body.smtp && typeof body.smtp === "object" ? body.smtp : null,
  });

  if (!result.ok) {
    logEvent("email_send_failed", {
      code: result.code || "smtp",
      toDomain: String(body.to ?? "").split("@")[1] || "",
    });
    const status = result.code === "unconfigured" ? 503 : result.code === "invalid" ? 400 : 502;
    return Response.json({ error: result.error, code: result.code }, { status });
  }

  logEvent("email_sent", {
    toDomain: result.to.split("@")[1] || "",
    subjectLen: result.subject.length,
  });
  return Response.json({ ok: true, messageId: result.messageId, to: result.to });
}
