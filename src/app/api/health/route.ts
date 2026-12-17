import { NextResponse } from "next/server";
import {
  DEFAULT_FIREWORKS_MODEL,
  formatModelShortName,
  getFireworksApiKey,
} from "@/lib/fireworks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "salvo",
    fireworksConfigured: Boolean(getFireworksApiKey()),
    defaultModel: DEFAULT_FIREWORKS_MODEL,
    defaultModelShort: formatModelShortName(DEFAULT_FIREWORKS_MODEL),
    timestamp: new Date().toISOString(),
  });
}
