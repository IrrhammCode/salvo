import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { SalvoBrand } from "@/components/SalvoLogo";
import { sanitizeNextPath } from "@/lib/demo-workspace";

export const metadata = {
  title: "Open your workspace — Salvo",
  description:
    "Open the Salvo workspace in one click. No signup, no database — fill your offer and 10 domains and run live.",
};

const FACTS = [
  "No password, no signup, no fake OTP forms — one click and you are in.",
  "Your workspace starts empty: you add your own offer, buyer, and 10 domains.",
  "Saved batches and Contacted / Replied marks stay in this browser only.",
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = sanitizeNextPath(rawNext);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-canvas">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
          <SalvoBrand href="/" size="md" />
          <Link
            href="/"
            className="group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
            Back to landing
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-start justify-center px-4 py-10 outline-none sm:px-6 sm:py-14"
      >
        <div className="w-full max-w-[1040px]">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-12">
            <div className="animate-fade-up min-w-0">
              <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
                Local workspace · no login
              </p>
              <h1 className="mt-4 font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink sm:text-[58px]">
                Open your <span className="text-accent">workspace</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
                One click and you are in. Fill the setup form with what you sell,
                who you sell to, and your 10 domains — Salvo crawls the live sites
                and drafts the rest in about five seconds.
              </p>

              <ul className="animate-fade-up stagger-2 mt-6 flex flex-col gap-2.5">
                {FACTS.map((fact) => (
                  <li
                    key={fact}
                    className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted"
                  >
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                    <span className="min-w-0">{fact}</span>
                  </li>
                ))}
              </ul>

              <div className="animate-fade-up stagger-3 mt-7 rounded-xl border border-border bg-surface-subtle/70 p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                  <p className="text-[11px] leading-relaxed text-ink-muted">
                    <span className="font-semibold text-ink">
                      Everything stays locally in your browser
                    </span>{" "}
                    — no signup, no database, no email sent. Reset everything anytime
                    from{" "}
                    <span className="font-medium text-ink">
                      Reset data
                    </span>{" "}
                    on the workspace canvas.
                  </p>
                </div>
              </div>
            </div>

            <div className="animate-fade-up stagger-2 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(17,17,16,0.04)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Your local workspace
                </h2>
                <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  1 click · no password
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                Click to open the canvas. If it is your first visit, the setup form
                opens so you can add your own offer and 10 domains.
              </p>

              <Link
                href={next}
                className="group mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-ink bg-ink p-4 text-left text-canvas transition hover:bg-ink/90"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold">
                    Open workspace
                  </span>
                  <span className="mt-0.5 block text-xs text-xs text-canvas/70">
                    Your data stays in this browser · reset anytime
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent px-2.5 py-1 font-mono text-[11px] font-bold text-white">
                  Enter
                  <ArrowRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </Link>

              <p className="mt-4 border-t border-border pt-3 font-mono text-[10px] leading-relaxed text-ink-subtle">
                Powered by Fireworks Nexus Ultra-fast · ends at drafts, weekly plan
                &amp; CSV export
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
