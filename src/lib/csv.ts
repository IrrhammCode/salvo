import { stripSignalMarkers } from "./evidence-markup.ts";
import type { BatchRowResult, WeeklySlot } from "./types";

export function assignWeeklySlots(rows: BatchRowResult[]): Record<string, WeeklySlot> {
  const map: Record<string, WeeklySlot> = {};
  const qualified = rows
    .filter((r) => r.status === "done" && r.verdict !== "skip")
    .sort((a, b) => b.icpScore - a.icpScore);

  const todayIds = new Set(
    qualified
      .filter((r) => r.verdict === "contact")
      .slice(0, 3)
      .map((r) => r.id),
  );

  // If fewer than 3 scored "contact", promote top remaining "consider" up to 3 only if score >= 58
  if (todayIds.size < 3) {
    for (const r of qualified) {
      if (todayIds.size >= 3) break;
      if (!todayIds.has(r.id) && r.icpScore >= 58) {
        todayIds.add(r.id);
      }
    }
  }

  for (const row of rows) {
    if (row.status !== "done" || row.verdict === "skip") {
      map[row.id] = "skip";
    } else if (todayIds.has(row.id)) {
      map[row.id] = "today";
    } else {
      map[row.id] = "thursday";
    }
  }

  return map;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? "" : String(value);
  // Protect against spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildOutboundCsv(
  rows: BatchRowResult[],
  weeklySlots?: Record<string, WeeklySlot>,
): string {
  const slots = weeklySlots ?? assignWeeklySlots(rows);
  const headers = [
    "domain",
    "company_name",
    "weekly_slot",
    "verdict",
    "icp_score",
    "verdict_reason",
    "top_signal_source",
    "top_signal_quote",
    "email_subject",
    "email_body",
    "followup_day3",
    "followup_day7",
    "linkedin_dm",
    "angle",
  ];

  const lines = [headers.join(",")];

  for (const row of rows) {
    if (row.status !== "done") continue;
    const topSignal = row.signals[0];
    const slotLabel =
      slots[row.id] === "today"
        ? "Today (Tuesday)"
        : slots[row.id] === "thursday"
          ? "Thursday"
          : "Skip";

    lines.push(
      [
        escapeCsvCell(row.domain),
        escapeCsvCell(row.companyName),
        escapeCsvCell(slotLabel),
        escapeCsvCell(row.verdict.toUpperCase()),
        escapeCsvCell(row.icpScore),
        escapeCsvCell(row.verdictReason),
        escapeCsvCell(topSignal?.source || ""),
        escapeCsvCell(topSignal?.quote || ""),
        escapeCsvCell(row.emailSubject),
        escapeCsvCell(stripSignalMarkers(row.emailBody)),
        escapeCsvCell(stripSignalMarkers(row.followupDay3)),
        escapeCsvCell(stripSignalMarkers(row.followupDay7)),
        escapeCsvCell(row.linkedinDm),
        escapeCsvCell(row.angle),
      ].join(","),
    );
  }

  return lines.join("\r\n");
}

export function triggerCsvDownload(csvContent: string, filename = "salvo-this-weeks-10.csv") {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
