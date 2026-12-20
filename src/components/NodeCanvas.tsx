"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  CircleHelp,
  Copy,
  Download,
  Globe,
  Loader2,
  Mail,
  Maximize,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Settings,
  Sparkles,
  Square,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AccountNodeDrawer } from "@/components/AccountNodeDrawer";
import { ScoreRing } from "@/components/ScoreRing";
import { DomainIcon } from "@/components/DomainIcon";
import { StatusChain } from "@/components/StatusChain";
import type { WorkspaceProgress } from "@/components/NodePipeline";
import { assignWeeklySlots, buildOutboundCsv, triggerCsvDownload } from "@/lib/csv";
import { stripSignalMarkers } from "@/lib/evidence-markup";
import { appendComplianceFooter } from "@/lib/compliance";
import { ANGLE_OPTIONS } from "@/lib/types";
import { formatShortDate, followupDue, nextWeekday } from "@/lib/dates";
import type { AngleId } from "@/lib/types";
import type { WorkspaceApi } from "@/components/SalvoWorkspace";
import type { AngleMemoryStore } from "@/lib/angle-memory";
import type {
  BatchRowResult,
  FounderOutcomeStatus,
  RowVerdict,
  WeeklySlot,
} from "@/lib/types";
import type { SavedWeeklyBatch } from "@/lib/workspace";

interface NodeCanvasProps {
  batch: SavedWeeklyBatch | null;
  profileName: string;
  profileRole: string;
  memoryStore: AngleMemoryStore;
  progress: WorkspaceProgress;
  nexusStatus: string;
  onSetOutcome: (row: BatchRowResult, status: FounderOutcomeStatus) => void;
  onOpenSetup: () => void;
  onOpenSections: (sectionId?: string) => void;
  apiRef: React.MutableRefObject<WorkspaceApi | null>;
  savedBatches: SavedWeeklyBatch[];
  onOpenBatch: (batch: SavedWeeklyBatch) => void;
  onClearAllData: () => void;
  workspaceName?: string;
  followUpsDue?: number;
  suppressedDomains: string[];
  onToggleSuppressed: (domain: string, on: boolean, label?: string) => void;
  onUpdateRowDraft: (
    rowId: string,
    patch: Partial<{
      emailSubject: string;
      emailSubjectAlt: string;
      emailBody: string;
      followupDay3: string;
      followupDay7: string;
      linkedinDm: string;
    }>,
  ) => void;
  /** Request from another section (e.g. Today → Replies) to open an account's drawer. */
  openAccountRequest?: { domain: string; nonce: number } | null;
}

type NodeState = "idle" | "running" | "done";

interface CanvasNode {
  id: string;
  kind: "stage" | "verdict" | "account" | "lane" | "settings" | "start" | "reangle" | "batches";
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
  savedBatches: SavedWeeklyBatch[],
  sortMode: "input" | "ranked",
  workspaceName: string,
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
            caption: "Fill the form — offer, buyer, 10 domains",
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
            stat: workspaceName || "Your workspace",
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
            caption: "Fill the form — offer, buyer, 10 domains",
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
            stat: workspaceName || "Your workspace",
            caption: "Profile & settings",
            icon: Settings,
            sectionId: "settings",
          },
        ];
    return compact
      ? { nodes, edges: [], worldW: 360, worldH: 560 }
      : { nodes, edges: [], worldW: 1460, worldH: 640 };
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
      x: 1230,
      y: 190,
      w: 190,
      h: 90,
      title: "Workspace",
      stat: workspaceName || "Your workspace",
      caption: "Profile & settings",
      icon: Settings,
      sectionId: "settings",
    },
  ];

  if (doneRows.length > 0) {
    nodes.push({
      id: "reangle",
      kind: "reangle",
      x: 1230,
      y: 300,
      w: 190,
      h: 220,
      title: "Re-angle",
      stat: "5 angles",
      caption: "rewrite all drafts, zero re-crawl",
      sectionId: "flow",
    });
  }
  if (savedBatches.length > 0) {
    nodes.push({
      id: "batches",
      kind: "batches",
      x: 1230,
      y: 540,
      w: 190,
      h: 190,
      title: "Batches",
      stat: `${savedBatches.length} saved`,
      caption: "click to reopen",
      sectionId: "batches",
    });
  }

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
  const bandX = [40, 430, 820];
  const verdictOrder: RowVerdict[] = ["contact", "consider", "skip"];

  let globalRow = 0;
  for (const verdict of verdictOrder) {
    const groupRows = rows.filter((r) => r.verdict === verdict && r.status === "done");
    if (sortMode === "ranked") groupRows.sort((a, b) => b.icpScore - a.icpScore);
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
      caption:
        lane.slot === "today"
          ? `contact first · ${formatShortDate(nextWeekday(2))}`
          : lane.slot === "thursday"
            ? `second wave · ${formatShortDate(nextWeekday(4))}`
            : "no follow-ups",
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
      worldW: 1460,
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
      compactNodes.push({ ...node, x: 30, y: 1420 + doneRows.indexOf(node.row!) * 136, w: 300, h: 124 });
    } else if (node.kind === "lane") {
      const laneIdx = ["lane-today", "lane-thursday", "lane-skip"].indexOf(node.id);
      compactNodes.push({ ...node, x: 60, y: 1420 + doneRows.length * 136 + 30 + laneIdx * 112, w: 240, h: 100 });
    } else if (node.kind === "reangle") {
      compactNodes.push({ ...node, x: 30, y: 30 + 5 * 146 + 250, w: 300, h: 200 });
    } else if (node.kind === "batches") {
      compactNodes.push({ ...node, x: 30, y: 30 + 5 * 146 + 470, w: 300, h: 190 });
    } else {
      compactNodes.push(node);
    }
  }
  const compactEdges = edges.map((e) => ({ ...e, orientation: "v" as const }));
  return {
    nodes: compactNodes,
    edges: compactEdges,
    worldW: 360,
    worldH: 1420 + doneRows.length * 136 + 30 + 3 * 112 + 40,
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
  onOpenSetup,
  onOpenSections,
  apiRef,
  savedBatches,
  onOpenBatch,
  onClearAllData,
  workspaceName = "",
  followUpsDue = 0,
  suppressedDomains,
  onToggleSuppressed,
  onUpdateRowDraft,
  openAccountRequest,
}: NodeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const vpRef = useRef({ x: 0, y: 0, scale: 1 });
  const [vp, setVp] = useState({ x: 0, y: 0, scale: 1 });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [selectedRow, setSelectedRow] = useState<BatchRowResult | null>(null);
  const [compact, setCompact] = useState(false);
  const [canvasFilter, setCanvasFilter] = useState<
    "all" | "contact" | "consider" | "skip" | "none" | "contacted" | "replied"
  >("all");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<"input" | "ranked">("input");
  const [copiedQualified, setCopiedQualified] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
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
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    dist: number;
    scale: number;
    vp: { x: number; y: number; scale: number };
    cx: number;
    cy: number;
  } | null>(null);

  useEffect(() => {
    vpRef.current = vp;
  }, [vp]);

  const layout = useMemo(
    () => buildLayout(batch, memoryStore, progress, compact, savedBatches, sortMode, workspaceName),
    [batch, memoryStore, progress, compact, savedBatches, sortMode, workspaceName],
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

  const panNodeIntoView = useCallback((id: string) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = nodeRect(id);
    const { x, y, scale } = vpRef.current;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const sx = rect.x * scale + x;
    const sy = rect.y * scale + y;
    const sw = rect.w * scale;
    const sh = rect.h * scale;
    const margin = 60;
    let nx = x;
    let ny = y;
    if (sx < margin) nx = x + (margin - sx);
    else if (sx + sw > cw - margin) nx = x - (sx + sw - (cw - margin));
    if (sy < margin) ny = y + (margin - sy);
    else if (sy + sh > ch - margin) ny = y - (sy + sh - (ch - margin));
    if (nx !== x || ny !== y) setVp((prev) => ({ ...prev, x: nx, y: ny }));
  }, [nodeRect]);

  // Keyboard shortcuts: F = fit, +/- = zoom, arrows = pan, ? = help (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        setShowHelp(false);
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        fit();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomBy(1.18);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomBy(0.85);
      } else if (e.key === "?") {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = 70;
        setVp((prev) => ({
          ...prev,
          x: prev.x + (e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0),
          y: prev.y + (e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0),
        }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fit]);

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
      if (pointersRef.current.has(e.pointerId)) {
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (pointersRef.current.size === 2 && pinchRef.current) {
        const pts = [...pointersRef.current.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const p = pinchRef.current;
        const nextScale = clamp(p.scale * (dist / Math.max(1, p.dist)), 0.3, 1.8);
        const worldX = (p.cx - p.vp.x) / p.vp.scale;
        const worldY = (p.cy - p.vp.y) / p.vp.scale;
        setVp({ scale: nextScale, x: p.cx - worldX * nextScale, y: p.cy - worldY * nextScale });
        return;
      }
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
    const onUp = (e: PointerEvent) => {
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;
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

  // Open a specific account's drawer when another section requests it (e.g. Today → Replies).
  useEffect(() => {
    if (!openAccountRequest) return;
    const target = (batch?.rows ?? []).find(
      (r) => r.domain.toLowerCase() === openAccountRequest.domain.toLowerCase(),
    );
    if (target) setSelectedRow(target);
  }, [openAccountRequest, batch]);

  const rows = batch?.rows ?? [];
  const doneRows = rows.filter((r) => r.status === "done");
  const qualifiedRows = doneRows
    .filter((r) => r.verdict !== "skip")
    .sort((a, b) => b.icpScore - a.icpScore);
  const slotsMap = useMemo(() => (batch ? assignWeeklySlots(rows) : {}), [batch, rows]);
  const contactCount = doneRows.filter((r) => r.verdict === "contact").length;
  const considerCount = doneRows.filter((r) => r.verdict === "consider").length;
  const skipCount = doneRows.filter((r) => r.verdict === "skip").length;
  const outcomeCounts = useMemo(() => {
    let none = 0;
    let contacted = 0;
    let replied = 0;
    for (const r of doneRows) {
      if (r.verdict === "skip") continue;
      const st = memoryStore.outcomes[r.domain.toLowerCase()]?.status;
      if (st === "replied") replied += 1;
      else if (st === "contacted") contacted += 1;
      else none += 1;
    }
    return { none, contacted, replied };
  }, [doneRows, memoryStore.outcomes]);

  const elapsedDisplay = progress.running
    ? progress.elapsedMs / 1000
    : batch
      ? batch.elapsedMs / 1000
      : 0;

  const matchesFilter = useCallback(
    (row: BatchRowResult) => {
      const q = search.trim().toLowerCase();
      if (q && !row.companyName.toLowerCase().includes(q) && !row.domain.toLowerCase().includes(q)) {
        return false;
      }
      if (canvasFilter === "all") return true;
      const entry = memoryStore.outcomes[row.domain.toLowerCase()];
      const st: FounderOutcomeStatus = entry ? entry.status : "none";
      if (canvasFilter === "contact" || canvasFilter === "consider" || canvasFilter === "skip") {
        return row.verdict === canvasFilter;
      }
      if (canvasFilter === "none") return row.verdict !== "skip" && st === "none";
      return st === canvasFilter;
    },
    [canvasFilter, search, memoryStore.outcomes],
  );

  const handleCopyQualified = useCallback(() => {
    if (qualifiedRows.length === 0) return;
    const text = qualifiedRows
      .map((r) => {
        const slot = slotsMap[r.id] === "today" ? "TODAY (TUE)" : "THURSDAY";
        return [
          `=== ${r.companyName} (${r.domain}) · ${r.icpScore}/100 · ${slot} ===`,
          `Subject: ${r.emailSubject}`,
          appendComplianceFooter(stripSignalMarkers(r.emailBody)),
          r.followupDay3 ? `\n[Day 3 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay3))}` : "",
          r.followupDay7 ? `\n[Day 7 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay7))}` : "",
          r.linkedinDm ? `\n[LinkedIn DM]\n${r.linkedinDm}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedQualified(true);
    setTimeout(() => setCopiedQualified(false), 1600);
  }, [qualifiedRows, slotsMap]);

  const handleExportCsv = useCallback(() => {
    if (qualifiedRows.length === 0) return;
    const compliantRows = qualifiedRows.map((r) => ({
      ...r,
      emailBody: r.emailBody ? appendComplianceFooter(r.emailBody) : r.emailBody,
      followupDay3: r.followupDay3 ? appendComplianceFooter(r.followupDay3) : r.followupDay3,
      followupDay7: r.followupDay7 ? appendComplianceFooter(r.followupDay7) : r.followupDay7,
    }));
    const csv = buildOutboundCsv(compliantRows, slotsMap);
    triggerCsvDownload(
      csv,
      `salvo-this-weeks-10-qualified-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  }, [qualifiedRows, slotsMap]);

  const selectedOutcome: FounderOutcomeStatus = selectedRow
    ? memoryStore.outcomes[selectedRow.domain.toLowerCase()]?.status ?? "none"
    : "none";

  const running = progress.running;

  return (
    <section
      aria-label="Full node canvas"
      className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface"
    >
      {/* Toolbar: live telemetry + run controls + outreach actions + filters */}
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-border bg-canvas px-3 py-2">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
              running
                ? "border-accent bg-accent-soft text-accent"
                : "border-border bg-surface text-ink-muted"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                running ? "animate-pulse-dot bg-accent" : "bg-ink"
              }`}
            />
            {running ? "Live" : "Ready"}
          </span>
          <span className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] tabular-nums text-ink-muted">
            Elapsed <b className="text-ink">{elapsedDisplay.toFixed(2)}s</b>
          </span>
          <span className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] tabular-nums text-ink-muted">
            Tokens <b className="text-ink">{(batch?.totalTokens ?? 0).toLocaleString()}</b>
          </span>
          <span className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] tabular-nums text-ink-muted">
            Judged <b className="text-ink">{doneRows.length}/{rows.length}</b>
          </span>
          {followUpsDue > 0 && (
            <button
              type="button"
              onClick={() => onOpenSections("today")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-accent-border bg-accent-soft px-2 py-1 font-mono text-[10px] font-bold text-accent transition hover:border-accent"
            >
              Follow-ups due <b className="tabular-nums">{followUpsDue}</b>
            </button>
          )}
          {((progress.retries ?? 0) > 0 || (progress.hedges ?? 0) > 0) && (
            <span
              title="Provider retries and tail-latency hedges used in this batch"
              className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 font-mono text-[10px] tabular-nums text-amber-800"
            >
              Retries <b>{progress.retries ?? 0}</b> · Hedge <b>{progress.hedges ?? 0}</b>
            </span>
          )}
          <span className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] tabular-nums text-ink-muted">
            Cut <b className="text-emerald-700">{contactCount}</b>·
            <b className="text-amber-700">{considerCount}</b>·
            <b className="text-stone-600">{skipCount}</b>
          </span>
          <span className="ml-auto inline-flex shrink-0 items-center gap-1.5">
            {running ? (
              <button
                type="button"
                onClick={() => apiRef.current?.stop()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => apiRef.current?.runBatch()}
                disabled={rows.length === 0}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-accent px-2 py-1 text-[11px] font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                Re-run
              </button>
            )}
            <button
              type="button"
              onClick={() => apiRef.current?.newWeek()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Plus className="h-3 w-3" />
              New week
            </button>
            <button
              type="button"
              onClick={onOpenSetup}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Pencil className="h-3 w-3" />
              Edit inputs
            </button>
          </span>
        </div>

        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible">
          <button
            type="button"
            onClick={handleCopyQualified}
            disabled={qualifiedRows.length === 0}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copiedQualified ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                Copied {qualifiedRows.length}
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy Qualified
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={qualifiedRows.length === 0}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-ink bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-3 w-3" />
            Export CSV (No Skips)
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          {(
            [
              { id: "all", label: "All", count: rows.length },
              { id: "contact", label: "Worth Tue", count: contactCount },
              { id: "consider", label: "Consider", count: considerCount },
              { id: "skip", label: "Skip", count: skipCount },
              { id: "none", label: "Not contacted", count: outcomeCounts.none },
              { id: "contacted", label: "Contacted", count: outcomeCounts.contacted },
              { id: "replied", label: "Replied", count: outcomeCounts.replied },
            ] as const
          ).map((chip) => {
            const active = canvasFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                data-canvas-filter={chip.id}
                aria-pressed={active}
                onClick={() => setCanvasFilter(chip.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-border bg-surface text-ink-muted hover:border-ink hover:text-ink"
                }`}
              >
                {chip.label}
                <span className={active ? "text-canvas/70" : "text-ink-subtle"}>
                  {chip.count}
                </span>
              </button>
            );
          })}
          <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          <input
            type="search"
            aria-label="Search accounts"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts…"
            className="w-36 shrink-0 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
          />
          <button
            type="button"
            onClick={() => setSortMode((m) => (m === "ranked" ? "input" : "ranked"))}
            aria-pressed={sortMode === "ranked"}
            className="inline-flex shrink-0 cursor-pointer items-center rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
          >
            {sortMode === "ranked" ? "By Fit" : "Input order"}
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          {Object.keys(memoryStore.outcomes).length > 0 && (
            <button
              type="button"
              onClick={() => apiRef.current?.clearMemory()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Trash2 className="h-3 w-3" />
              Clear memory
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-800 transition hover:border-red-300 hover:bg-red-100"
          >
            <Trash2 className="h-3 w-3" />
            Reset data
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        onPointerDown={(e) => {
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointersRef.current.size === 2) {
            const pts = [...pointersRef.current.values()];
            const rect = e.currentTarget.getBoundingClientRect();
            pinchRef.current = {
              dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
              scale: vpRef.current.scale,
              vp: { ...vpRef.current },
              cx: (pts[0].x + pts[1].x) / 2 - rect.left,
              cy: (pts[0].y + pts[1].y) / 2 - rect.top,
            };
            dragRef.current = null;
            setDragging(false);
            return;
          }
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
            const dimmed = isAccount && row ? !matchesFilter(row) : false;
            return (
              <div
                key={node.id}
                data-canvas-node={node.kind}
                data-account-node={isAccount && row ? row.domain : undefined}
                onPointerDown={(e) => startNodeDrag(e, node)}
                onFocusCapture={() => panNodeIntoView(node.id)}
                onKeyDown={(e) => {
                  if (!e.key.startsWith("Arrow")) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const step = e.shiftKey ? 40 : 12;
                  const current = nodeRect(node.id);
                  setPositions((prev) => ({
                    ...prev,
                    [node.id]: {
                      x: current.x + (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0),
                      y: current.y + (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0),
                    },
                  }));
                }}
                style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
                className={`absolute rounded-xl transition-opacity duration-300 ${
                  isAccount ? "rounded-xl" : ""
                } ${node.kind === "stage" ? "rounded-2xl" : ""} ${
                  dimmed ? "pointer-events-none opacity-20" : ""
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
                          <DomainIcon domain={row.domain} size={18} />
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
                          {(() => {
                            const entry = memoryStore.outcomes[row.domain.toLowerCase()];
                            if (!entry) return null;
                            const due = followupDue(entry.updatedAt).label;
                            if (!due) return null;
                            return (
                              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-amber-800">
                                {due}
                              </span>
                            );
                          })()}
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
                        Fill the form — offer, buyer, 10 domains, angle — and run.
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                        Your workspace is empty and local: no presets, no sample
                        accounts, only the accounts you add.
                      </p>
                      <ol className="mt-2 space-y-0.5 font-mono text-[10px] text-ink-muted">
                        <li>1 · Fill the form (offer, buyer, 10 domains, angle)</li>
                        <li>2 · Run live — crawl + judge + drafts in ~5s</li>
                        <li>3 · Mark Contacted / Replied and work the week</li>
                      </ol>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenSetup}
                      className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2.5 text-xs font-bold text-white transition hover:bg-accent-hover"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Fill the setup form
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSections("flow")}
                      className="mt-2 cursor-pointer text-left font-mono text-[10px] text-ink-subtle underline-offset-2 hover:text-ink hover:underline"
                    >
                      or open the full sections form →
                    </button>
                  </div>
                ) : node.kind === "reangle" ? (
                  <div className="flex h-full flex-col rounded-xl border border-border bg-surface p-3 shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
                    <span className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                      Re-angle
                      <RefreshCw className="h-3.5 w-3.5 text-ink-muted" />
                    </span>
                    <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-wider text-ink-subtle">
                      rewrite all · ~2s · no re-crawl
                    </span>
                    <div className="mt-2 flex flex-1 flex-col gap-1">
                      {ANGLE_OPTIONS.map((opt) => {
                        const active = batch?.angle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={running}
                            aria-pressed={active}
                            aria-label={`Re-angle all drafts to ${opt.label}`}
                            onClick={() => apiRef.current?.reangle(opt.id as AngleId)}
                            className={`cursor-pointer rounded-md border px-2 py-1 text-left font-mono text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                              active
                                ? "border-ink bg-ink text-canvas"
                                : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : node.kind === "batches" ? (
                  <div className="flex h-full flex-col rounded-xl border border-border bg-surface p-3 shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
                    <span className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
                      Batches
                      <span className="tabular-nums">{savedBatches.length}</span>
                    </span>
                    <div className="mt-2 flex flex-1 flex-col gap-1">
                      {savedBatches.slice(0, 3).map((b) => {
                        const worth = b.rows.filter(
                          (r) => r.status === "done" && r.verdict === "contact",
                        ).length;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => onOpenBatch(b)}
                            className="cursor-pointer rounded-md border border-border bg-canvas px-2 py-1 text-left transition hover:border-ink hover:bg-surface"
                          >
                            <span className="block truncate font-mono text-[10px] font-bold text-ink">
                              {b.presetTag ?? "Custom batch"}
                            </span>
                            <span className="block truncate font-mono text-[9px] text-ink-subtle">
                              {new Date(b.savedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}{" "}
                              · {worth} Tue
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSections("batches")}
                      className="mt-1.5 cursor-pointer text-left font-mono text-[9px] text-ink-subtle underline-offset-2 hover:text-ink hover:underline"
                    >
                      all batches →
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
          <span className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition hover:bg-canvas hover:text-ink"
          >
            <CircleHelp className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 rounded-md border border-border bg-surface/95 px-2.5 py-1 font-mono text-[10px] text-ink-subtle shadow-[0_2px_8px_rgba(17,17,16,0.05)] md:block">
          Drag canvas to pan · Scroll to zoom · Drag nodes · F fit · +/− zoom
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
          {profileName}
          {profileRole ? ` · ${profileRole}` : ""} · Nexus {nexusStatus}
        </div>
      </div>

      {confirmReset && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmReset(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="canvas-reset-title"
            className="animate-scale-in w-full max-w-sm rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <h2 id="canvas-reset-title" className="text-base font-bold text-ink">
              Reset all local data?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Removes every saved weekly batch, resets workspace defaults, and clears
              local Contacted / Replied marks. Nothing leaves this browser.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmReset(false);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-red-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Yes, clear everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-bold text-ink transition hover:border-ink"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showHelp && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowHelp(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="canvas-help-title"
            className="animate-scale-in w-full max-w-sm rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <h2 id="canvas-help-title" className="text-base font-bold text-ink">
              Canvas shortcuts
            </h2>
            <ul className="mt-3 space-y-1.5 font-mono text-[11px] text-ink-muted">
              <li className="flex justify-between gap-3"><span>Fit graph</span><b className="text-ink">F</b></li>
              <li className="flex justify-between gap-3"><span>Zoom in / out</span><b className="text-ink">+ / −</b></li>
              <li className="flex justify-between gap-3"><span>Pan canvas</span><b className="text-ink">Arrow keys · drag</b></li>
              <li className="flex justify-between gap-3"><span>Move focused node</span><b className="text-ink">Arrow keys (Shift = 40px)</b></li>
              <li className="flex justify-between gap-3"><span>Zoom at cursor</span><b className="text-ink">Scroll · pinch</b></li>
              <li className="flex justify-between gap-3"><span>Run batch</span><b className="text-ink">Cmd/Ctrl + Enter</b></li>
              <li className="flex justify-between gap-3"><span>Close dialog</span><b className="text-ink">Esc</b></li>
              <li className="flex justify-between gap-3"><span>This help</span><b className="text-ink">?</b></li>
            </ul>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="mt-4 w-full cursor-pointer rounded-lg bg-ink px-3 py-2 text-xs font-bold text-canvas transition hover:bg-ink/90"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <AccountNodeDrawer
        row={selectedRow}
        outcome={selectedOutcome}
        onSetOutcome={onSetOutcome}
        suppressed={selectedRow ? suppressedDomains.includes(selectedRow.domain.toLowerCase()) : false}
        onToggleSuppressed={onToggleSuppressed}
        onUpdateDraft={(rowId, patch) => {
          onUpdateRowDraft(rowId, patch);
          setSelectedRow((prev) => (prev ? { ...prev, ...patch } : prev));
        }}
        onRunSingleRow={(row, opts) => apiRef.current?.runSingleRow(row, opts)}
        onClose={() => setSelectedRow(null)}
      />
    </section>
  );
}
