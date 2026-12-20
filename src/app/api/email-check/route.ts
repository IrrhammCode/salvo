import { NextRequest } from "next/server";
import { guardApi, logEvent } from "@/lib/api-guard";
import { classifyEmail } from "@/lib/contact-quality";
import { lookupMx } from "@/lib/sender-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface EmailCheckBody {
  email?: string;
}

export async function POST(req: NextRequest) {
  const guarded = await guardApi(req, {
    name: "email-check",
    limit: 40,
    windowMs: 60_000,
    maxBytes: 1_500,
  });
  if (guarded) return guarded;

  let body: EmailCheckBody;
  try {
    body = (await req.json()) as EmailCheckBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const raw = String(body.email ?? "").trim().toLowerCase().slice(0, 120);
  const quality = classifyEmail(raw);
  if (quality.kind === "invalid") {
    return Response.json({
      email: raw,
      domain: "",
      validSyntax: false,
      mxFound: false,
      mxHosts: [],
      kind: quality.kind,
      label: quality.label,
      note: "Not a valid email address.",
    });
  }
  const domain = raw.split("@")[1] || "";
  try {
    const { mxHosts, reachable } = await lookupMx(domain);
    const mxFound = mxHosts.length > 0;
    logEvent("email_checked", { domain, mxFound, kind: quality.kind, reachable });
    return Response.json({
      email: raw,
      domain,
      validSyntax: true,
      mxFound,
      mxHosts,
      kind: quality.kind,
      label: quality.label,
      note: !reachable
        ? "Could not reach DNS — try again in a moment."
        : mxFound
          ? `Domain accepts mail via ${mxHosts[0]}${mxHosts.length > 1 ? ` (+${mxHosts.length - 1})` : ""}.`
          : `No MX records for ${domain} — email to this address will bounce.`,
    });
  } catch {
    return Response.json(
      { error: "Mailbox-domain check failed — try again in a moment." },
      { status: 502 },
    );
  }
}
