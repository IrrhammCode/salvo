import Link from "next/link";
import { ArrowLeft, Zap } from "lucide-react";
import { DemoProfileLauncher } from "@/components/DemoProfileLauncher";

export const metadata = {
  title: "Sign in — Salvo Demo Workspace",
  description:
    "Enter the Salvo demo workspace in one click as Irham (Services Founder) or Alex (SaaS Founder). No signup, no database.",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-canvas">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-canvas">
              <Zap className="h-3.5 w-3.5 fill-accent text-accent" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-ink">
              Salvo
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to landing
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-border bg-surface p-6 shadow-[0_1px_3px_rgba(17,17,16,0.04)] sm:p-7">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
              Demo access · local only
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Enter Salvo Demo Workspace
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Pick a demo founder. No password, no signup — you land straight in the
              dashboard with that founder&apos;s preset and defaults ready.
            </p>

            <div className="mt-5">
              <DemoProfileLauncher variant="stack" />
            </div>

            <p className="mt-5 border-t border-border pt-4 text-[11px] leading-relaxed text-ink-subtle">
              Demo sessions stay locally in your browser — no signup, no database,
              instant reset anytime.
            </p>
          </div>

          <p className="mt-4 text-center font-mono text-[10px] text-ink-subtle">
            Powered by Fireworks Nexus Ultra-fast · ends at drafts, weekly plan &amp; CSV
          </p>
        </div>
      </main>
    </div>
  );
}
