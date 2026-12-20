import Link from "next/link";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import { DemoProfileLauncher } from "@/components/DemoProfileLauncher";
import { SalvoBrand } from "@/components/SalvoLogo";
import { sanitizeNextPath } from "@/lib/demo-workspace";

export const metadata = {
  title: "Sign in — Salvo Demo Workspace",
  description:
    "Enter the Salvo demo workspace in one click as Irham (Services Founder) or Alex (SaaS Founder). No signup, no database.",
};

const SIGN_IN_FACTS = [
  "One click — no password, no signup, no fake OTP forms.",
  "Each founder keeps their own saved batches, weekly plan, and angle memory.",
  "Switching founders never deletes saved batch history.",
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

      <main id="main-content" tabIndex={-1} className="flex flex-1 items-start justify-center px-4 py-10 outline-none sm:px-6 sm:py-14">
        <div className="w-full max-w-[1040px]">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-12">
            {/* Editorial intro */}
            <div className="animate-fade-up min-w-0">
              <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
                Demo access · local only
              </p>
              <h1 className="mt-4 font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink sm:text-[58px]">
                Sign in to <span className="text-accent">Salvo</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
                Pick a demo founder and you&apos;re in. Each profile opens the
                workspace with its preset, offer, target buyer, and weekly plan
                pre-loaded — ready to run 10 accounts live in about 5 seconds.
              </p>

              <ul className="animate-fade-up stagger-2 mt-6 flex flex-col gap-2.5">
                {SIGN_IN_FACTS.map((fact) => (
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
                    <span className="font-bold text-ink">
                      Demo sessions stay locally in your browser
                    </span>{" "}
                    — no signup, no database, no email sent. Switch profiles or
                    reset everything anytime from{" "}
                    <span className="font-medium text-ink">
                      Demo Profile → Clear All Local Data
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>

            {/* 1-click account chooser */}
            <div className="animate-fade-up stagger-2 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(17,17,16,0.04)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Choose a demo founder
                </h2>
                <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  2 profiles · 1 click
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                Click a founder to open their dashboard. No password fields, no
                email verification — just the working workspace.
              </p>

              <div className="mt-4">
                <DemoProfileLauncher variant="stack" next={next} />
              </div>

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
