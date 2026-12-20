"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  Globe,
  Loader2,
  Mail,
  Maximize,
  Play,
  Scale,
  Settings,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AccountNodeDrawer } from "@/components/AccountNodeDrawer";
import { ScoreRing } from "@/components/ScoreRing";
import { StatusChain } from "@/components/StatusChain";
import type { WorkspaceProgress } from "@/components/NodePipeline";
import { assignWeeklySlots } from "@/lib/csv";
import type { AngleMemoryStore } from "@/lib/angle-memory";
import { FOUNDER_PRESETS } from "@/lib/presets";
import type {
  BatchRowResult,
  FounderOutcomeStatus,
  RowVerdict,
  WeeklySlot,
} from "@/lib/types";
import type { SavedWeeklyBatch } from "@/lib/demo-workspace";

interface NodeCanvasProps {
  batch: SavedWeeklyBatch | null;
  profileName: string;
  profileRole: string;
  memoryStore: AngleMemoryStore;
  progress: WorkspaceProgress;
  nexusStatus: string;
  onSetOutcome: (row: BatchRowResult, status: FounderOutcomeStatus) => void;
  onQuickLaunch: (presetId: string) => void;
  onOpenSections: (sectionId?: string) => void;
}

type NodeState = "idle" | "running" | "done";

interface CanvasNode {
  id: string;
  kind: "stage" | "verdict" | "account" | "lane" | "settings" | "start";
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  stat?: string;
  caption?: string;
  state?: NodeState;
  icon?: typeof Globe;
  row?: BatchRowResult;
  slot?: WeeklySlot;
  verdict?: RowVerdict;
  sectionId?: string;
  presetId?: string;
}

type EdgeTone =
  | "stage"
  | "contact"
  | "consider"
  | "skip"
  | "today"
  | "thursday"
  | "skipSlot";

interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  tone: EdgeTone;
  orientation: "h" | "v";
  pulse?: boolean;
}

const TONE_COLORS: Record<EdgeTone, string> = {
  stage: "#111110",
  contact: "#059669",
  consider: "#D97706",
  skip: "#A8A29E",
  today: "#E54D1F",
  thursday: "#5C5B57",
  skipSlot: "#A8A29E",
};

const NODE_DOT_COLORS: Record<string, string> = {
  stage: "#111110",
  verdict: "#E54D1F",
  contact: "#059669",
  consider: "#D97706",
  skip: "#A8A29E",
  lane: "#5C5B57",
  settings: "#75736D",
  start: "#E54D1F",
};

function buildLayout(
  batch: SavedWeeklyBatch | null,
  memoryStore: AngleMemoryStore,
  progress: WorkspaceProgress,
  compact: boolean,
): { nodes: CanvasNode[]; edges: CanvasEdge[]; worldW: number; worldH: number } {
  const rows = batch?.rows ?? [];
  const hasBatch = rows.length > 0;

  const stageX = [80, 340, 600, 860, 1120];
  const stageY = compact ? 40 : 36;
  const stageW = 120;
  const stageH = 112;

  if (!hasBatch) {
    const nodes: CanvasNode[] = compact
      ? [
          {
            id: "start",
            kind: "start",
            x: 30,
            y: 80,
            w: 300,
            h: 270,
            title: "Start a batch",
            stat: "10 accounts · ~5s",
            caption: "Pick a preset — offer and buyer are pre-filled",
            icon: Sparkles,
          },
          {
            id: "settings",
            kind: "settings",
            x: 70,
            y: 400,
            w: 220,
            h: 104,
            title: "Workspace",
            stat: "Nexus",
            caption: "Profile & settings",
            icon: Settings,
            sectionId: "settings",
          },
        ]
      : [
          {
            id: "start",
            kind: "start",
            x: 500,
            y: 150,
            w: 360,
            h: 250,
            title: "Start a batch",
            stat: "10 accounts · ~5s",
            caption: "Pick a preset — offer and buyer are pre-filled",
            icon: Sparkles,
          },
          {
            id: "settings",
            kind: "settings",
            x: 1110,
            y: 170,
            w: 180,
            h: 104,
            title: "Workspace",
            stat: "Nexus",
            caption: "Profile & settings",
            icon: Settings,
            sectionId: "settings",
          },
        ];
    return compact
      ? { nodes, edges: [], worldW: 360, worldH: 560 }
      : { nodes, edges: [], worldW: 1360, worldH: 640 };
  }

  const doneRows = rows.filter((r) => r.status === "done");
  const contact = doneRows.filter((r) => r.verdict === "contact").length;
  const consider = doneRows.filter((r) => r.verdict === "consider").length;
  const skip = doneRows.filter((r) => r.verdict === "skip").length;

  const slots = assignWeeklySlots(rows);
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
    if (!batchDomains.has(entry.domain.toLowerCase())) continue;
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
  const running = progress.running;

  const nodes: CanvasNode[] = [
    {
      id: "stage-input",
      kind: "stage",
      x: stageX[0],
      y: stageY,
      w: stageW,
      h: stageH,
      title: "Input",
      stat: `${rows.length}`,
      caption: "accounts",
      state: "done",
      icon: Sparkles,
      sectionId: "flow",
    },
    {
      id: "stage-crawl",
      kind: "stage",
      x: stageX[1],
      y: stageY,
      w: stageW,
      h: stageH,
      title: "Crawl",
      stat: running ? `${crawled}/${totalRows}` : `${crawled}`,
      caption: running ? "crawling" : "sites",
      state: running ? "running" : "done",
      icon: Globe,
      sectionId: "flow",
    },
    {
      id: "stage-judge",
      kind: "stage",
      x: stageX[2],
      y: stageY,
      w: stageW,
      h: stageH,
      title: "Judge",
      stat: `${contact}·${consider}·${skip}`,
      caption: "tue·con·skip",
      state: running ? "running" : "done",
      icon: Scale,
      sectionId: "verdict",
    },
    {
      id: "stage-outreach",
      kind: "stage",
      x: stageX[3],
      y: stageY,
      w: stageW,
      h: stageH,
      title: "Outreach",
      stat: `${contacted}·${replied}`,
      caption: "sent·replied",
      state: contacted > 0 ? "done" : "idle",
      icon: Mail,
      sectionId: "results",
    },
    {
      id: "stage-week",
      kind: "stage",
      x: stageX[4],
      y: stageY,
      w: stageW,
      h: stageH,
      title: "Week",
      stat: `${today}·${thursday}·${skipSlot}`,
      caption: "tue·thu·skip",
      state: "done",
      icon: CalendarDays,
      sectionId: "this-week",
    },
    {
      id: "verdict",
      kind: "verdict",
      x: 560,
      y: 190,
      w: 200,
      h: 96,
      title: "The Verdict",
      stat: `${contact} Tue · ${consider} con · ${skip} skip`,
      caption: "click to open verdict",
      state: "done",
      sectionId: "verdict",
    },
    {
      id: "settings",
      kind: "settings",
      x: 1110,
      y: 190,
      w: 170,
      h: 96,
      title: "Workspace",
      stat: "Nexus",
      caption: "Profile & settings",
      icon: Settings,
      sectionId: "settings",
    },
  ];

  const edges: CanvasEdge[] = [
    { id: "e-in-cr", from: "stage-input", to: "stage-crawl", tone: "stage", orientation: "h", pulse: true },
    { id: "e-cr-ju", from: "stage-crawl", to: "stage-judge", tone: "stage", orientation: "h", pulse: true },
    { id: "e-ju-ou", from: "stage-judge", to: "stage-outreach", tone: "stage", orientation: "h", pulse: true },
    { id: "e-ou-we", from: "stage-outreach", to: "stage-week", tone: "stage", orientation: "h", pulse: true },
    { id: "e-ju-ve", from: "stage-judge", to: "verdict", tone: "stage", orientation: "v" },
  ];

  // Accounts reflow into verdict bands, max 3 per row, so 10 accounts stay short.
  const accountW = 300;
  const accountH = 120;
  const accountY = 330;
  const accountGap = 132;
  const bandX = [60, 480, 900];
  const verdictOrder: RowVerdict[] = ["contact", "consider", "skip"];

  let globalRow = 0;
  for (const verdict of verdictOrder) {
    const groupRows = rows.filter((r) => r.verdict === verdict && r.status === "done");
    if (groupRows.length === 0) continue;
    groupRows.forEach((row, idx) => {
      const col = idx % 3;
      const rowOffset = Math.floor(idx / 3);
      const id = `account-${row.id}`;
      nodes.push({
        id,
        kind: "account",
        x: bandX[col],
        y: accountY + (globalRow + rowOffset) * accountGap,
        w: accountW,
        h: accountH,
        title: row.companyName,
        stat: row.domain,
        row,
        verdict: row.verdict,
        slot: slots[row.id] ?? "skip",
      });
      edges.push({
        id: `e-ve-${row.id}`,
        from: "verdict",
        to: id,
        tone: row.verdict === "contact" ? "contact" : row.verdict === "consider" ? "consider" : "skip",
        orientation: "v",
      });
    });
    globalRow += Math.ceil(groupRows.length / 3);
  }
  const totalAccountRows = Math.max(1, globalRow);

  const lanesY = accountY + totalAccountRows * accountGap + 26;
  const laneDefs: Array<{
    slot: WeeklySlot;
    id: string;
    title: string;
    count: number;
    x: number;
    tone: EdgeTone;
  }> = [
    { slot: "today", id: "lane-today", title: "Tuesday wave", count: today, x: 90, tone: "today" },
    { slot: "thursday", id: "lane-thursday", title: "Thursday wave", count: thursday, x: 590, tone: "thursday" },
    { slot: "skip", id: "lane-skip", title: "Skip entirely", count: skipSlot, x: 1090, tone: "skipSlot" },
  ];
  for (const lane of laneDefs) {
    nodes.push({
      id: lane.id,
      kind: "lane",
      x: lane.x,
      y: lanesY,
      w: 240,
      h: 104,
      title: lane.title,
      stat: `${lane.count}`,
      caption: lane.slot === "today" ? "contact first" : lane.slot === "thursday" ? "second wave" : "no follow-ups",
      slot: lane.slot,
      sectionId: "this-week",
    });
  }
  for (const row of doneRows) {
    const slot = slots[row.id] ?? "skip";
    const laneId = slot === "today" ? "lane-today" : slot === "thursday" ? "lane-thursday" : "lane-skip";
    edges.push({
      id: `e-lane-${row.id}`,
      from: `account-${row.id}`,
      to: laneId,
      tone: slot === "today" ? "today" : slot === "thursday" ? "thursday" : "skipSlot",
      orientation: "v",
    });
  }

  if (!compact) {
    return {
      nodes,
      edges,
      worldW: 1360,
      worldH: lanesY + 104 + 60,
    };
  }

  // ---- Compact (mobile) layout: single vertical spine, readable at width-fit ----
  const compactNodes: CanvasNode[] = [];
  const stageOrder = ["stage-input", "stage-crawl", "stage-judge", "stage-outreach", "stage-week"];
  for (const node of nodes) {
    if (node.kind === "stage") {
      const idx = stageOrder.indexOf(node.id);
      compactNodes.push({ ...node, x: 120, y: 30 + idx * 146, w: 120, h: 112 });
    } else if (node.kind === "verdict") {
      compactNodes.push({ ...node, x: 80, y: 30 + 5 * 146 + 10, w: 200, h: 104 });
    } else if (node.kind === "settings") {
      compactNodes.push({ ...node, x: 70, y: 30 + 5 * 146 + 130, w: 220, h: 96 });
    } else if (node.kind === "account") {
      compactNodes.push({ ...node, x: 30, y: 1120 + doneRows.indexOf(node.row!) * 136, w: 300, h: 124 });
    } else if (node.kind === "lane") {
      const laneIdx = ["lane-today", "lane-thursday", "lane-skip"].indexOf(node.id);
      compactNodes.push({ ...node, x: 60, y: 1120 + doneRows.length * 136 + 30 + laneIdx * 112, w: 240, h: 100 });
    } else {
      compactNodes.push(node);
    }
  }
  const compactEdges = edges.map((e) => ({ ...e, orientation: "v" as const }));
  return {
    nodes: compactNodes,
    edges: compactEdges,
    worldW: 360,
    worldH: 1120 + doneRows.length * 136 + 30 + 3 * 112 + 40,
  };
}

function edgePath(
  from: { x: number; y: number; w: number; h: number },
  to: { x: number; y: number; w: number; h: number },
  orientation: "h" | "v",
): string {
  if (orientation === "h") {
    const sx = from.x + from.w;
    const sy = from.y + from.h / 2;
    const tx = to.x;
    const ty = to.y + to.h / 2;
    const dx = Math.max(28, (tx - sx) * 0.5);
    return `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
  }
  const sx = from.x + from.w / 2;
  const sy = from.y + from.h;
  const tx = to.x + to.w / 2;
  const ty = to.y;
  const dy = Math.max(24, (ty - sy) * 0.55);
  return `M ${sx} ${sy} C ${sx} ${sy + dy}, ${tx} ${ty - dy}, ${tx} ${ty}`;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function NodeCanvas({
  batch,
  profileName,
  profileRole,
  memoryStore,
  progress,
  nexusStatus,
  onSetOutcome,
  onQuickLaunch,
  onOpenSections,
}: NodeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const vpRef = useRef({ x: 0, y: 0, scale: 1 });
  const [vp, setVp] = useState({ x: 0, y: 0, scale: 1 });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [selectedRow, setSelectedRow] = useState<BatchRowResult | null>(null);
  const [compact, setCompact] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    type: "pan" | "node";
    id?: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    vpRef.current = vp;
  }, [vp]);

  const layout = useMemo(
    () => buildLayout(batch, memoryStore, progress, compact),
    [batch, memoryStore, progress, compact],
  );
  const { nodes, edges, worldW, worldH } = layout;

  // Reset custom positions when the batch identity changes.
  useEffect(() => {
    setPositions({});
  }, [batch?.id]);

  const nodeRect = useCallback(
    (id: string) => {
      const base = nodes.find((n) => n.id === id);
      if (!base) return { x: 0, y: 0, w: 0, h: 0 };
      const pos = positions[id];
      return { x: pos?.x ?? base.x, y: pos?.y ?? base.y, w: base.w, h: base.h };
    },
    [nodes, positions],
  );

  const fit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw === 0 || ch === 0) return;
    if (compact) {
      // Mobile: fit width so nodes stay readable; pan vertically to explore.
      const scale = clamp((cw / worldW) * 0.96, 0.5, 1.1);
      setVp({ x: (cw - worldW * scale) / 2, y: 10, scale });
      return;
    }
    const scale = clamp(Math.min(cw / worldW, ch / worldH) * 0.985, 0.3, 1.15);
    setVp({
      x: (cw - worldW * scale) / 2,
      y: (ch - worldH * scale) / 2,
      scale,
    });
  }, [worldW, worldH, compact]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => fit());
    const t = setTimeout(() => fit(), 120);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [fit, batch?.id, nodes.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const isCompact = el.clientWidth < 640;
      setCompact((prev) => (prev === isCompact ? prev : isCompact));
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);

  // Native wheel zoom (non-passive so we can preventDefault).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setVp((prev) => {
        const nextScale = clamp(prev.scale * (1 - e.deltaY * 0.0015), 0.3, 1.8);
        const worldX = (cx - prev.x) / prev.scale;
        const worldY = (cy - prev.y) / prev.scale;
        return { scale: nextScale, x: cx - worldX * nextScale, y: cy - worldY * nextScale };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const handleNodeActivate = useCallback(
    (node: CanvasNode) => {
      if (node.kind === "account" && node.row) {
        setSelectedRow(node.row);
        return;
      }
      if (node.kind === "start") return;
      if (node.sectionId) onOpenSections(node.sectionId);
    },
    [onOpenSections],
  );

  const handleNodeClick = useCallback(
    (node: CanvasNode) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      handleNodeActivate(node);
    },
    [handleNodeActivate],
  );

  // Pointer handlers for panning + node dragging.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.hypot(dx, dy) > 4) d.moved = true;
      if (d.type === "pan") {
        setVp((prev) => ({ ...prev, x: d.originX + dx, y: d.originY + dy }));
      } else if (d.id) {
        const scale = vpRef.current.scale;
        setPositions((prev) => ({
          ...prev,
          [d.id as string]: { x: d.originX + dx / scale, y: d.originY + dy / scale },
        }));
      }
    };
    const onUp = () => {
      if (dragRef.current?.moved) suppressClickRef.current = true;
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const startPan = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = {
      type: "pan",
      startX: e.clientX,
      startY: e.clientY,
      originX: vpRef.current.x,
      originY: vpRef.current.y,
      moved: false,
    };
    setDragging(true);
  };

  const startNodeDrag = (e: React.PointerEvent, node: CanvasNode) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button[aria-pressed], a")) return;
    const rect = nodeRect(node.id);
    dragRef.current = {
      type: "node",
      id: node.id,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.x,
      originY: rect.y,
      moved: false,
    };
    setDragging(true);
  };

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    setVp((prev) => {
      const nextScale = clamp(prev.scale * factor, 0.3, 1.8);
      const worldX = (cx - prev.x) / prev.scale;
      const worldY = (cy - prev.y) / prev.scale;
      return { scale: nextScale, x: cx - worldX * nextScale, y: cy - worldY * nextScale };
    });
  };

  const selectedOutcome: FounderOutcomeStatus = selectedRow
    ? memoryStore.outcomes[selectedRow.domain.toLowerCase()]?.status ?? "none"
    : "none";

  const running = progress.running;

  return (
    <section
      aria-label="Full node canvas"
      className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface"
    >
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (target !== e.currentTarget && !target.dataset.canvasBg) return;
          startPan(e);
        }}
        className={`relative min-h-0 w-full flex-1 touch-none select-none overflow-hidden ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Dot-grid background */}
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <defs>
            <pattern id="salvo-canvas-dots" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="#E6E4DE" />
            </pattern>
          </defs>
          <rect data-canvas-bg="true" width="100%" height="100%" fill="url(#salvo-canvas-dots)" />
        </svg>

        {/* World layer */}
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            width: worldW,
            height: worldH,
            transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.scale})`,
          }}
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={worldW}
            height={worldH}
          >
            {edges.map((edge) => {
              const from = nodeRect(edge.from);
              const to = nodeRect(edge.to);
              const d = edgePath(from, to, edge.orientation);
              const lit = running || batch !== null;
              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={TONE_COLORS[edge.tone]}
                    strokeOpacity={lit ? 0.32 : 0.6}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {running && edge.tone === "stage" && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#E54D1F"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="4 6"
                      className="flow-dash"
                    />
                  )}
                  {edge.pulse && batch && (
                    <circle r="4" fill="#E54D1F" className="flow-pulse" opacity={running ? 0.95 : 0.55}>
                      <animateMotion
                        dur={running ? "1.3s" : "3.2s"}
                        begin={`${edges.indexOf(edge) * 0.25}s`}
                        repeatCount="indefinite"
                        path={d}
                      />
                    </circle>
                  )}
                </g>
              );
            })}
          </svg>

          {nodes.map((node) => {
            const rect = nodeRect(node.id);
            const Icon = node.icon;
            const isAccount = node.kind === "account";
            const row = node.row;
            const outcome: FounderOutcomeStatus = row
              ? memoryStore.outcomes[row.domain.toLowerCase()]?.status ?? "none"
              : "none";
            return (
              <div
                key={node.id}
                data-canvas-node={node.kind}
                data-account-node={isAccount && row ? row.domain : undefined}
                onPointerDown={(e) => startNodeDrag(e, node)}
                style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
                className={`absolute rounded-xl ${isAccount ? "rounded-xl" : ""} ${
                  node.kind === "stage" ? "rounded-2xl" : ""
                }`}
              >
                {isAccount && row ? (
                  <div
                    className={`flex h-full flex-col justify-between rounded-xl border bg-surface p-3 shadow-[0_1px_2px_rgba(17,17,16,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_6px_16px_rgba(17,17,16,0.08)] ${
                      node.verdict === "contact"
                        ? "border-emerald-200"
                        : node.verdict === "consider"
                          ? "border-amber-200"
                          : "border-stone-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleNodeClick(node)}
                      className="flex w-full cursor-pointer items-start justify-between gap-2 text-left"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              node.verdict === "contact"
                                ? "bg-emerald-600"
                                : node.verdict === "consider"
                                  ? "bg-amber-500"
                                  : "bg-stone-400"
                            }`}
                          />
                          <span className="truncate text-[13px] font-bold text-ink">
                            {row.companyName}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[10px] text-ink-subtle">
                          {row.domain}
                        </span>
                        <span className="mt-1 inline-flex items-center gap-1">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${
                              node.verdict === "contact"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : node.verdict === "consider"
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : "border-stone-300 bg-stone-100 text-stone-700"
                            }`}
                          >
                            {node.verdict}
                          </span>
                          <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-ink-muted">
                            {node.slot === "today" ? "Tue" : node.slot === "thursday" ? "Thu" : "Skip"}
                          </span>
                        </span>
                      </span>
                      <ScoreRing score={row.icpScore} verdict={row.verdict} size={42} />
                    </button>
                    <div className="mt-1.5 border-t border-border pt-1.5">
                      {node.verdict !== "skip" ? (
                        <StatusChain
                          compact
                          subject={row.companyName}
                          status={outcome}
                          onChange={(next) => onSetOutcome(row, next)}
                          stopPropagation
                        />
                      ) : (
                        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-subtle">
                          Skip — no follow-ups
                        </span>
                      )}
                    </div>
                  </div>
                ) : node.kind === "start" ? (
                  <div className="flex h-full flex-col justify-between rounded-xl border-2 border-dashed border-border-strong bg-surface p-4">
                    <div>
                      <span className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                        <Sparkles className="h-3.5 w-3.5" />
                        Start a batch
                      </span>
                      <p className="mt-1.5 text-sm font-bold text-ink">
                        Pick a founder preset — 10 accounts, ~5s.
                      </p>
                    </div>
                    <div className="mt-3 flex flex-col gap-2">
                      {FOUNDER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onQuickLaunch(preset.id)}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-canvas px-2.5 py-2 text-left text-[11px] font-bold text-ink transition hover:border-ink hover:bg-surface"
                        >
                          <span className="flex items-center gap-1.5">
                            <Play className="h-2.5 w-2.5 fill-current text-accent" />
                            {preset.name}
                          </span>
                          <span className="font-mono text-[10px] font-normal text-ink-subtle">
                            10 domains
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSections("flow")}
                      className="mt-3 cursor-pointer text-left font-mono text-[10px] text-ink-subtle underline-offset-2 hover:text-ink hover:underline"
                    >
                      or paste your own 10 domains →
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNodeClick(node)}
                    title={node.caption}
                    aria-label={`${node.title}: ${node.stat ?? ""} ${node.caption ?? ""}`}
                    className={`flex h-full w-full cursor-pointer flex-col items-start justify-between rounded-xl border bg-surface p-3 text-left shadow-[0_1px_2px_rgba(17,17,16,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_6px_16px_rgba(17,17,16,0.08)] ${
                      node.state === "running"
                        ? "border-accent"
                        : node.kind === "stage" && node.state === "done"
                          ? "border-ink/30"
                          : "border-border"
                    } ${node.kind === "stage" ? "items-center rounded-2xl text-center" : ""}`}
                  >
                    {node.kind === "stage" ? (
                      <>
                        <span className="relative flex items-center justify-center">
                          <span
                            className={`flex h-11 w-11 items-center justify-center rounded-full border-2 ${
                              node.state === "running"
                                ? "border-accent text-accent"
                                : node.state === "done"
                                  ? "border-ink bg-ink text-canvas"
                                  : "border-border-strong text-ink-subtle"
                            }`}
                          >
                            {node.state === "running" ? (
                              <Loader2 className="h-4.5 w-4.5 animate-spin" />
                            ) : Icon ? (
                              <Icon className={`h-4.5 w-4.5 ${node.state === "done" ? "text-accent" : ""}`} />
                            ) : null}
                          </span>
                          {node.state === "done" && (
                            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-surface bg-emerald-600 text-white">
                              <Check className="h-2 w-2" />
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-ink">
                          {node.title}
                        </span>
                        <span className="block font-mono text-xs font-bold tabular-nums text-ink">
                          {node.stat}
                        </span>
                        <span className="block font-mono text-[8px] uppercase tracking-wider text-ink-subtle">
                          {node.caption}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                            {node.title}
                          </span>
                          {Icon && <Icon className="h-3.5 w-3.5 text-ink-muted" />}
                        </span>
                        <span className="mt-1 block text-sm font-bold tabular-nums text-ink">
                          {node.stat}
                        </span>
                        <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-subtle">
                          {node.caption}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Floating controls */}
        <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-lg border border-border bg-surface/95 p-1 shadow-[0_2px_8px_rgba(17,17,16,0.06)]">
          <button
            type="button"
            onClick={() => zoomBy(0.85)}
            aria-label="Zoom out"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition hover:bg-canvas hover:text-ink"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center font-mono text-[10px] font-bold tabular-nums text-ink">
            {Math.round(vp.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(1.18)}
            aria-label="Zoom in"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition hover:bg-canvas hover:text-ink"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={fit}
            aria-label="Fit to view"
            title="Fit to view"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition hover:bg-canvas hover:text-ink"
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 rounded-md border border-border bg-surface/95 px-2.5 py-1 font-mono text-[10px] text-ink-subtle shadow-[0_2px_8px_rgba(17,17,16,0.05)] md:block">
          Drag canvas to pan · Scroll to zoom · Drag nodes to arrange
        </div>

        {/* Minimap */}
        <div className="absolute bottom-3 right-3 z-20 hidden h-[104px] w-[168px] overflow-hidden rounded-lg border border-border bg-surface/95 p-1.5 shadow-[0_2px_8px_rgba(17,17,16,0.06)] sm:block">
          <svg viewBox={`0 0 ${worldW} ${worldH}`} className="h-full w-full" aria-hidden="true">
            {nodes.map((node) => {
              const rect = nodeRect(node.id);
              return (
                <rect
                  key={node.id}
                  x={rect.x}
                  y={rect.y}
                  width={rect.w}
                  height={rect.h}
                  rx="10"
                  fill={NODE_DOT_COLORS[node.verdict ?? node.kind] ?? "#111110"}
                  opacity="0.55"
                />
              );
            })}
            <rect
              x={-vp.x / vp.scale}
              y={-vp.y / vp.scale}
              width={(containerRef.current?.clientWidth ?? 1200) / vp.scale}
              height={(containerRef.current?.clientHeight ?? 600) / vp.scale}
              fill="none"
              stroke="#E54D1F"
              strokeWidth={4}
              rx="8"
            />
          </svg>
        </div>

        {/* Status chip */}
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-md border border-border bg-surface/95 px-2 py-1 font-mono text-[10px] text-ink-muted shadow-[0_2px_8px_rgba(17,17,16,0.05)]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              running ? "animate-pulse-dot bg-accent" : "bg-ink"
            }`}
          />
          {profileName} · {profileRole.split(" ").slice(0, 2).join(" ")} · Nexus {nexusStatus}
        </div>
      </div>

      <AccountNodeDrawer
        row={selectedRow}
        outcome={selectedOutcome}
        onSetOutcome={onSetOutcome}
        onClose={() => setSelectedRow(null)}
      />
    </section>
  );
}
