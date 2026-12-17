import type { PresetBatch } from "./types";

export const STARTER_PRESETS: PresetBatch[] = [
  {
    id: "dev-tools",
    name: "10 Dev-Tool Startups",
    tag: "SaaS & Developer GTM",
    summary:
      "Recognizable developer tools — verify every pulled site signal and skip judgment yourself.",
    offer:
      "We help developer-tool GTM teams convert high-intent docs and pricing traffic into qualified pipeline using sub-5-second account intelligence and technical outbound — no SDR bloat.",
    targetPersona: "Head of Growth or Founding GTM Lead",
    domains: [
      "linear.app",
      "posthog.com",
      "resend.com",
      "supabase.com",
      "mintlify.com",
      "raycast.com",
      "cal.com",
      "dub.co",
      "trigger.dev",
      "stripe.com",
    ],
  },
  {
    id: "home-services",
    name: "10 HVAC & Plumbing Operators",
    tag: "Home Services GTM",
    summary:
      "Regional HVAC & plumbing companies pitched on missed-call & quote-capture website automation.",
    offer:
      "We rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups so operators stop losing $8k+ install jobs to slow callbacks.",
    targetPersona: "Owner / General Manager",
    domains: [
      "goettl.com",
      "horizonservices.com",
      "petermanhvac.com",
      "callpaschal.com",
      "bonfe.com",
      "heroplumbing.com",
      "abacusplumbing.net",
      "johnmooreservices.com",
      "ars.com",
      "roto-rooter.com",
    ],
  },
];
