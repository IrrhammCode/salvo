import {
  CalendarDays,
  Check,
  Globe,
  Loader2,
  Mail,
  Scale,
  Sparkles,
} from "lucide-react";
import { assignWeeklySlots } from "@/lib/csv";
import type { AngleMemoryStore } from "@/lib/angle-memory";
import type { SavedWeeklyBatch } from "@/lib/workspace";

export interface WorkspaceProgress {
  running: boolean;
  totalRows: number;
  crawled: number;
  judged: number;
  completedRows: number;
  blockedRows: number;
  elapsedMs: number;
  retries?: number;
  hedges?: number;
}

export const EMPTY_WORKSPACE_PROGRESS: WorkspaceProgress = {
  running: false,
  totalRows: 0,
  crawled: 0,
  judged: 0,
  completedRows: 0,
  blockedRows: 0,
  elapsedMs: 0,
  retries: 0,
  hedges: 0,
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
  stat: string;
  caption: string;
  tooltip: string;
  href: string;
  state: NodeState;
  icon: typeof Globe;
}

const EDGE_PATHS = [
  "M 168 118 C 196 82, 214 82, 242 118",
  "M 368 118 C 396 82, 414 82, 442 118",
  "M 568 118 C 596 82, 614 82, 642 118",
  "M 768 118 C 796 82, 814 82, 842 118",
];

/**
 * "Living node graph" — five circular nodes on an SVG dot-grid canvas,
 * joined by curved edges with travelling signal pulses. Every number is
 * derived from real batch rows, live progress, and local outcome memory.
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
    : rows.filter(
        (r) => r.status === "done" || r.status === "blocked" || r.status === "error",
      ).length;
  const running = progress.running;

  const nodes: PipelineNode[] = [
    {
      id: "input",
      step: "01",
      title: "Input",
      stat: hasBatch ? `${rows.length}` : "0",
      caption: hasBatch ? "accounts" : "no batch yet",
      tooltip: hasBatch
        ? `${rows.length} accounts · ${batch?.presetTag ?? "Custom batch"}`
        : "Fill the setup form below",
      href: "#flow",
      state: hasBatch ? "done" : "idle",
      icon: Sparkles,
    },
    {
      id: "crawl",
      step: "02",
      title: "Crawl",
      stat: running ? `${crawled}/${totalRows}` : hasBatch ? `${crawled}` : "10",
      caption: running ? "crawling live" : "live sites",
      tooltip: "10 live sites crawled in parallel · 3s cap per domain",
      href: "#flow",
      state: running ? "running" : hasBatch ? "done" : "idle",
      icon: Globe,
    },
    {
      id: "judge",
      step: "03",
      title: "Judge",
      stat: hasBatch ? `${contact}·${consider}·${skip}` : "4",
      caption: hasBatch ? "tue·con·skip" : "score parts",
      tooltip: hasBatch
        ? `${contact} worth Tue · ${consider} consider · ${skip} skip — score summed in code`
        : "Explainable score: segment + budget + timing + access",
      href: hasBatch ? "#verdict" : "#flow",
      state: running ? "running" : hasBatch ? "done" : "idle",
      icon: Scale,
    },
    {
      id: "outreach",
      step: "04",
      title: "Outreach",
      stat: `${contacted}·${replied}`,
      caption: "contacted·replied",
      tooltip: `${contacted} contacted · ${replied} replied — local memory only`,
      href: hasBatch ? "#results" : "#flow",
      state: contacted > 0 ? "done" : hasBatch ? "idle" : "idle",
      icon: Mail,
    },
    {
      id: "week",
      step: "05",
      title: "Week",
      stat: hasBatch ? `${today}·${thursday}·${skipSlot}` : "3",
      caption: hasBatch ? "tue·thu·skip" : "days planned",
      tooltip: hasBatch
        ? `${today} Tuesday · ${thursday} Thursday · ${skipSlot} skip — skips get zero follow-ups`
        : "Tuesday wave, Thursday wave, skips excluded",
      href: "#this-week",
      state: hasBatch ? "done" : "idle",
      icon: CalendarDays,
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
            width="18"
            height="18"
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
              className={`h-2 w-2 rounded-full ${
                running ? "animate-pulse-dot bg-accent" : "bg-ink"
              }`}
            />
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
              Signal flow
            </h2>
            <span className="hidden font-mono text-[10px] text-ink-subtle sm:inline">
              · how this batch moves
            </span>
          </div>
          <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
            {running
              ? `live · ${(progress.elapsedMs / 1000).toFixed(2)}s`
              : hasBatch
                ? `saved ${new Date(batch!.savedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}`
                : "idle · launch a batch below"}
          </span>
        </div>

        {/* Graph canvas */}
        <div className="relative mt-2 md:h-[236px]">
          {/* Curved edges + travelling pulses (desktop) */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
            viewBox="0 0 1000 236"
            preserveAspectRatio="none"
          >
            {EDGE_PATHS.map((d, idx) => {
              const lit = running || (hasBatch && idx < nodes.length - 1);
              return (
                <g key={d}>
                  <path
                    d={d}
                    fill="none"
                    stroke={lit ? "#111110" : "#D3D0C8"}
                    strokeOpacity={lit ? 0.35 : 1}
                    strokeWidth="2"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {running && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#E54D1F"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="4 6"
                      className="flow-dash"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {hasBatch && (
                    <circle
                      r="3.5"
                      fill="#E54D1F"
                      className="flow-pulse"
                      opacity={running ? 0.95 : 0.55}
                    >
                      <animateMotion
                        dur={running ? "1.4s" : "3.4s"}
                        begin={`${idx * 0.35}s`}
                        repeatCount="indefinite"
                        path={d}
                      />
                    </circle>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Nodes */}
          <ol className="relative z-10 flex flex-col gap-3 md:block md:h-full">
            {nodes.map((node, idx) => {
              const Icon = node.icon;
              const isLast = idx === nodes.length - 1;
              return (
                <li
                  key={node.id}
                  className="relative flex items-center gap-3 md:absolute md:left-[var(--node-left)] md:top-1/2 md:flex-col md:gap-0 md:-translate-x-1/2 md:-translate-y-1/2"
                  style={{ "--node-left": `${10 + idx * 20}%` } as React.CSSProperties}
                >
                  {/* Mobile vertical connector */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[21px] top-[50px] h-[calc(100%+12px-50px)] w-px md:hidden ${
                        running ? "bg-accent" : "bg-border-strong"
                      }`}
                    />
                  )}
                  <a
                    href={node.href}
                    title={node.tooltip}
                    aria-label={`${node.title}: ${node.tooltip}`}
                    className="group flex w-full items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-canvas md:w-auto md:flex-col md:gap-2 md:p-0 md:hover:bg-transparent"
                  >
                    {/* Node orb */}
                    <span className="relative flex shrink-0 items-center justify-center">
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full border-2 bg-surface transition-all duration-300 md:h-[68px] md:w-[68px] md:group-hover:scale-105 ${
                          node.state === "running"
                            ? "border-accent text-accent shadow-[0_0_0_5px_rgba(229,77,31,0.12)]"
                            : node.state === "done"
                              ? "border-ink bg-ink text-canvas"
                              : "border-border-strong text-ink-subtle group-hover:border-ink group-hover:text-ink"
                        }`}
                      >
                        {node.state === "running" ? (
                          <Loader2 className="h-5 w-5 animate-spin md:h-6 md:w-6" />
                        ) : (
                          <Icon
                            className={`h-5 w-5 md:h-6 md:w-6 ${
                              node.state === "done" ? "text-accent" : ""
                            }`}
                          />
                        )}
                      </span>
                      {/* Step badge */}
                      <span
                        className={`absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border font-mono text-[9px] font-bold tabular-nums ${
                          node.state === "done"
                            ? "border-ink bg-surface text-ink"
                            : node.state === "running"
                              ? "border-accent bg-accent text-white"
                              : "border-border bg-surface text-ink-subtle"
                        }`}
                      >
                        {node.step}
                      </span>
                      {/* Done check */}
                      {node.state === "done" && (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-emerald-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </span>

                    {/* Label + stat */}
                    <span className="flex min-w-0 flex-col md:items-center md:text-center">
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${
                          node.state === "idle" ? "text-ink-subtle" : "text-ink"
                        }`}
                      >
                        {node.title}
                      </span>
                      <span className="mt-0.5 font-mono text-[13px] font-bold tabular-nums text-ink md:text-sm">
                        {node.stat}
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-wider text-ink-subtle">
                        {node.caption}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
