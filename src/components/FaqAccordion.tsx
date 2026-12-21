"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "Do I need an account or a database?",
    a: "No. Open the workspace, fill the setup form (offer, buyer, 10 domains), and run live. Saved weekly batches, workspace defaults, and Contacted / Replied marks live only in this browser's localStorage — Reset data wipes them in one confirmed click.",
  },
  {
    q: "Does Salvo send emails or sync my CRM?",
    a: "Only if you connect it. By default Salvo ends at drafts, a Tuesday/Thursday weekly plan, and CSV or clipboard export. In Settings → Integrations you can optionally connect your own SMTP mailbox (send Email 1 and replies), IMAP (sync replies into threads) and HubSpot (push contacts) — credentials stay in your browser, and you approve every send.",
  },
  {
    q: "Where do the scores come from?",
    a: "Every score is summed in code: Segment Fit /30 + Budget Signal /25 + Timing Signal /25 + Contact Access /20. The model only cites evidence; it never decides the number. If a page shows no signal, the row says \"No signal found\" instead of guessing.",
  },
  {
    q: "What does Skip — Save Your Shot mean?",
    a: "It means Salvo judged the account a poor fit for your offer and deliberately drafted zero follow-ups for it. Skips are excluded from CSV export by default so your week stays focused on the three accounts worth Tuesday.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="mt-8 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
      {FAQ_ITEMS.map((item, idx) => {
        const open = openIndex === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIndex(open ? null : idx)}
              aria-expanded={open}
              className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-4 text-left transition-colors hover:bg-canvas sm:px-5"
            >
              <span className="flex items-baseline gap-3">
                <span className="font-mono text-[10px] font-bold tabular-nums text-accent">
                  0{idx + 1}
                </span>
                <span className="text-sm font-bold tracking-tight text-ink sm:text-[15px]">
                  {item.q}
                </span>
              </span>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                  open
                    ? "border-ink bg-ink text-canvas"
                    : "border-border bg-surface text-ink-muted"
                }`}
              >
                {open ? (
                  <Minus className="h-3 w-3" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
              </span>
            </button>
            <div
              className={`grid transition-all duration-300 ease-out ${
                open
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden">
                <p className="px-4 pb-4 pl-[3.1rem] text-[13px] leading-relaxed text-ink-muted sm:px-5 sm:pl-[3.6rem]">
                  {item.a}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
