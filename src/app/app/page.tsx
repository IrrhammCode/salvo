import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

export default function AppPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label="Loading workspace"
          className="flex min-h-screen items-center justify-center bg-canvas px-4"
        >
          <div className="animate-fade-up w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
            <div className="flex items-center gap-2.5">
              <span className="animate-pulse-dot h-2 w-2 rounded-full bg-accent" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
                Loading workspace
              </span>
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="h-5 w-2/3 animate-pulse rounded bg-surface-subtle" />
              <div className="h-3 w-full animate-pulse rounded bg-surface-subtle" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-surface-subtle" />
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="h-14 animate-pulse rounded-lg bg-surface-subtle" />
                <div className="h-14 animate-pulse rounded-lg bg-surface-subtle" />
              </div>
            </div>
          </div>
        </div>
      }
    >
      <AppShell />
    </Suspense>
  );
}
