import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

export default function AppPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas font-mono text-xs text-ink-subtle">
          Loading workspace…
        </div>
      }
    >
      <AppShell />
    </Suspense>
  );
}
