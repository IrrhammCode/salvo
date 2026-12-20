import { Check, CircleDot, Loader2 } from "lucide-react";
import { assignWeeklySlots } from "@/lib/csv";
import type { AngleMemoryStore } from "@/lib/angle-memory";
import type { SavedWeeklyBatch } from "@/lib/demo-workspace";

export interface WorkspaceProgress {
  running: boolean;
  totalRows: number;
  crawled: number;
  judged: number;
  completedRows: number;
  blockedRows: number;
  elapsedMs: number;
}

export const EMPTY_WORKSPACE_PROGRESS: WorkspaceProgress = {
  running: false,
  totalRows: 0,
  crawled: 0,
  judged: 0,
  completedRows: 0,
  blockedRows: 0,
  elapsedMs: 0,
};

interface NodePipelineProps {
  batch: SavedWeeklyBatch | null;
  memoryStore: AngleMemoryStore;
  progress: WorkspaceProgress;
}

type NodeState = "idle" | "running" | "done";

interface PipelineNode {
  id: string;
  step: string;
  title: string;
  value: string;
  hint: string;
  href: string;
  state: NodeState;
}

/**
 * Five-node "Signal Flow" overview of the current batch:
 * Input → Crawl → Judge → Outreach → Week. Purely derived from real local
 * batch rows, progress telemetry, and angle-memory outcomes.
 */
export function NodePipeline({ batch, memoryStore, progress }: NodePipelineProps) {
  const rows = batch?.rows ?? [];
  const hasBatch = rows.length > 0;
  const doneRows = rows.filter((r) => r.status === "done");
  const contact = doneRows.filter((r) => r.verdict === "contact").length;
  const consider = doneRows.filter((r) => r.verdict === "consider").length;
  const skip = doneRows.filter((r) => r.verdict === "skip").length;

  const slots = hasBatch ? assignWeeklySlots(rows) : {};
  let today = 0;
  let thursday = 0;
  let skipSlot = 0;
  for (const r of rows) {
    const slot = slots[r.id] ?? "skip";
    if (slot === "today") today += 1;
    else if (slot === "thursday") thursday += 1;
    else skipSlot += 1;
  }

  const batchDomains = new Set(rows.map((r) => r.domain.toLowerCase()));
  let contacted = 0;
  let replied = 0;
  for (const entry of Object.values(memoryStore.outcomes)) {
    if (hasBatch && !batchDomains.has(entry.domain.toLowerCase())) continue;
    if (entry.status === "replied") {
      replied += 1;
      contacted += 1;
    } else if (entry.status === "contacted") {
      contacted += 1;
    }
  }

  const totalRows = progress.totalRows || rows.length;
  const crawled = progress.totalRows
    ? progress.crawled
    : rows.filter(
        (r) =>
          r.status === "done" ||
          r.status === "streaming" ||
          r.status === "blocked" ||
          r.status === "error" ||
          r.crawlStatus === "ok",
      ).length;
  const judged = progress.totalRows
    ? progress.judged
    : rows.filter((r) => r.status === "done" || r.status === "blocked" || r.status === "error")
        .length;
  const running = progress.running;

  const nodes: PipelineNode[] = [
    {
      id: "input",
      step: "01",
      title: "Input",
      value: hasBatch ? `${rows.length} accounts` : "No batch yet",
      hint: hasBatch
        ? batch?.presetTag ?? "Custom batch"
        : "Pick a preset or paste 10 domains below",
      href: "#flow",
      state: hasBatch ? "done" : "idle",
    },
    {
      id: "crawl",
      step: "02",
      title: "Crawl",
      value: running
        ? `${crawled}/${totalRows} crawled`
        : hasBatch
          ? `${crawled} sites crawled`
          : "10 live sites",
      hint: "3s cap per domain, in parallel",
      href: "#flow",
      state: running ? "running" : hasBatch ? "done" : "idle",
    },
    {
      id: "judge",
      step: "03",
      title: "Judge",
      value: hasBatch
        ? `${contact} Tue · ${consider} consider · ${skip} skip`
        : "Explainable score",
      hint: "segment + budget + timing + access",
      href: hasBatch ? "#verdict" : "#flow",
      state: running ? "running" : hasBatch ? "done" : "idle",
    },
    {
      id: "outreach",
      step: "04",
      title: "Outreach",
      value: `${contacted} contacted · ${replied} replied`,
      hint: "Not contacted → Contacted → Replied",
      href: hasBatch ? "#results" : "#flow",
      state: contacted > 0 ? "done" : hasBatch ? "idle" : "idle",
    },
    {
      id: "week",
      step: "05",
      title: "This week",
      value: hasBatch
        ? `${today} Tue · ${thursday} Thu · ${skipSlot} skip`
        : "Tuesday / Thursday",
      hint: "Skips get zero follow-ups",
      href: "#this-week",
      state: hasBatch ? "done" : "idle",
    },
  ];

  return (
    <section
      aria-label="Batch signal flow"
      className="relative overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,16,0.04)]"
    >
      {/* Dot-grid canvas (SVG pattern — no CSS gradients) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <pattern
            id="salvo-node-dots"
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1" fill="#E6E4DE" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#salvo-node-dots)" />
      </svg>

      <div className="relative p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                running ? "animate-pulse-dot bg-accent" : "bg-ink"
              }`}
            />
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
              Signal flow · how this batch moves
            </h2>
          </div>
          <span className="font-mono text-[10px] text-ink-subtle">
            {running
              ? `live · ${(progress.elapsedMs / 1000).toFixed(2)}s`
              : hasBatch
                ? `saved ${new Date(batch!.savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                : "idle · launch a batch below"}
          </span>
        </div>

        <ol className="mt-4 grid gap-3 lg:grid-cols-5 lg:items-stretch">
          {nodes.map((node, idx) => {
            const isLast = idx === nodes.length - 1;
            return (
              <li key={node.id} className="relative flex">
                <a
                  href={node.href}
                  className={`group relative flex w-full flex-col rounded-xl border bg-surface p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(17,17,16,0.06)] ${
                    node.state === "running"
                      ? "border-accent"
                      : node.state === "done"
                        ? "border-ink/25 hover:border-ink"
                        : "border-border hover:border-border-strong"
                  }`}
                >
                  {/* Ports */}
                  <span
                    aria-hidden="true"
                    className={`absolute -top-[5px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 bg-surface lg:left-auto lg:right-[-5px] lg:top-1/2 lg:-translate-y-1/2 lg:translate-x-0 ${
                      node.state === "running"
                        ? "animate-pulse-dot border-accent"
                        : node.state === "done"
                          ? "border-ink"
                          : "border-border-strong"
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute left-1/2 top-[-5px] hidden h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 bg-surface lg:block lg:left-[-5px] lg:top-1/2 lg:-translate-y-1/2 lg:translate-x-0 ${
                      node.state === "idle" ? "border-border-strong" : "border-ink"
                    }`}
                  />

                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                      {node.step} · {node.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider ${
                        node.state === "running"
                          ? "text-accent"
                          : node.state === "done"
                            ? "text-ink"
                            : "text-ink-subtle"
                      }`}
                    >
                      {node.state === "running" ? (
                        <>
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          Live
                        </>
                      ) : node.state === "done" ? (
                        <>
                          <Check className="h-2.5 w-2.5" />
                          Done
                        </>
                      ) : (
                        <>
                          <CircleDot className="h-2.5 w-2.5" />
                          Idle
                        </>
                      )}
                    </span>
                  </span>

                  <span className="mt-1.5 block text-[13px] font-bold leading-snug text-ink">
                    {node.value}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-ink-muted">
                    {node.hint}
                  </span>

                  {/* Connector to next node */}
                  {!isLast && (
                    <svg
                      aria-hidden="true"
                      className={`absolute -bottom-3 left-1/2 hidden h-3 w-2 -translate-x-1/2 rotate-90 lg:block lg:left-auto lg:right-[-12px] lg:top-1/2 lg:h-2 lg:w-3 lg:translate-x-0 lg:-translate-y-1/2 lg:rotate-0 ${
                        running ? "text-accent" : "text-border-strong"
                      }`}
                      viewBox="0 0 12 8"
                      fill="none"
                    >
                      <path
                        d="M0 4h10M8 1.5 10.5 4 8 6.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={running ? "2 2" : undefined}
                        className={running ? "flow-dash" : undefined}
                      />
                    </svg>
                  )}
                  {!isLast && (
                    <svg
                      aria-hidden="true"
                      className={`absolute -bottom-3 left-1/2 h-2 w-3 -translate-x-1/2 rotate-90 text-border-strong lg:hidden ${
                        running ? "text-accent" : ""
                      }`}
                      viewBox="0 0 12 8"
                      fill="none"
                    >
                      <path
                        d="M0 4h10M8 1.5 10.5 4 8 6.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
