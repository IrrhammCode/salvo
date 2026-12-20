import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/AuthForm";
import { SalvoBrand } from "@/components/SalvoLogo";
import { sanitizeNextPath } from "@/lib/workspace";

export const metadata = {
  title: "Sign in — Salvo",
  description:
    "Create a local Salvo account or sign in to open your outbound workspace. No server, no database.",
};

const FACTS = [
  "Create an account with just a name, email, and password — or sign in if you already have one.",
  "Passwords are salted and hashed locally (PBKDF2-SHA256); nothing is sent to a server.",
  "Each account keeps its own batches, defaults, offers, and Contacted / Replied marks in this browser.",
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; switch?: string }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = sanitizeNextPath(rawNext);
  const forceForm = params.switch === "1";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-canvas">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
          <SalvoBrand href="/" size="md" />
          <div className="flex items-center gap-1">
            <Link
              href="/#faq"
              className="link-underline rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
            >
              Help · FAQ
            </Link>
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
              Back to landing
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-10 outline-none sm:px-6 sm:py-14"
      >
        <div className="w-full max-w-[1040px]">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12">
            <div className="animate-fade-up min-w-0">
              <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
                Local accounts · no server
              </p>
              <h1 className="mt-4 font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink sm:text-[58px]">
                Your account, your <span className="text-accent">workspace</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
                Register a local account or sign in to open Salvo. Fill the setup
                form with what you sell, who you sell to, and your 10 domains —
                Salvo crawls the live sites and drafts the rest in about five
                seconds.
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
                      Everything stays in this browser
                    </span>{" "}
                    — accounts, saved batches, and outcome marks live in local
                    storage. There is no database and no email is sent. Reset
                    workspace data anytime from the canvas toolbar.
                  </p>
                </div>
              </div>
            </div>

            <Suspense fallback={null}>
              <AuthForm next={next} forceForm={forceForm} />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
