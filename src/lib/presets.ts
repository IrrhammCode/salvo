import type { PresetBatch } from "./types";

/**
 * Both preset batches are live-crawl-verified (10/10 crawlable) and intentionally
 * include 2 non-ICP/enterprise accounts so Salvo's Skip judgment is real, never staged.
 */
export const FOUNDER_PRESETS: PresetBatch[] = [
  {
    id: "founder-services",
    name: "Founder selling services",
    situation: "Solo founder pitching website + missed-call automation to local HVAC & plumbing owners",
    tag: "Preset 1 · Services Founder",
    summary:
      "10 real US HVAC & plumbing sites (8 regional family operators + 2 national franchises Salvo should flag as skips).",
    offer:
      "I rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups so owner-operators stop losing $8k+ install jobs to slow callbacks.",
    targetPersona: "Owner / General Manager",
    domains: [
      "applewoodfixit.com",
      "christophersplumbing.com",
      "cooperclimatecontrol.com",
      "azperfectcomfort.com",
      "teamaustin.com",
      "abacusplumbing.net",
      "bakerbrothersplumbing.com",
      "happyhiller.com",
      "roto-rooter.com",
      "servpro.com",
    ],
  },
  {
    id: "founder-saas",
    name: "Founder selling SaaS",
    situation: "Technical founder pitching docs-to-pipeline outbound intelligence to dev-tool teams",
    tag: "Preset 2 · SaaS Founder",
    summary:
      "10 recognizable dev-tool companies so you can verify every crawled signal and skip decision yourself.",
    offer:
      "We help lean dev-tool teams turn high-intent docs and pricing traffic into qualified founder-led demos with sub-5-second account research and technical outreach — no SDR headcount.",
    targetPersona: "Founder or Head of Growth",
    domains: [
      "linear.app",
      "posthog.com",
      "resend.com",
      "supabase.com",
      "mintlify.com",
      "cal.com",
      "dub.co",
      "trigger.dev",
      "raycast.com",
      "stripe.com",
    ],
  },
];

// Alias kept for backwards imports if any
export const STARTER_PRESETS = FOUNDER_PRESETS;
