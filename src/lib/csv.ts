import { stripSignalMarkers } from "./evidence-markup";
import type { BatchRowResult } from "./types";

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? "" : String(value);
  // Protect against spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildOutboundCsv(rows: BatchRowResult[]): string {
  const headers = [
    "domain",
    "company_name",
    "verdict",
    "icp_score",
    "verdict_reason",
    "top_signal_source",
    "top_signal_quote",
    "email_subject",
    "email_body",
    "linkedin_dm",
    "angle",
  ];

  const lines = [headers.join(",")];

  for (const row of rows) {
    if (row.status !== "done") continue;
    const topSignal = row.signals[0];
    const cleanEmailBody = stripSignalMarkers(row.emailBody);

    lines.push(
      [
        escapeCsvCell(row.domain),
        escapeCsvCell(row.companyName),
        escapeCsvCell(row.verdict.toUpperCase()),
        escapeCsvCell(row.icpScore),
        escapeCsvCell(row.verdictReason),
        escapeCsvCell(topSignal?.source || ""),
        escapeCsvCell(topSignal?.quote || ""),
        escapeCsvCell(row.emailSubject),
        escapeCsvCell(cleanEmailBody),
        escapeCsvCell(row.linkedinDm),
        escapeCsvCell(row.angle),
      ].join(","),
    );
  }

  return lines.join("\r\n");
}

export function triggerCsvDownload(csvContent: string, filename = "salvo-outbound-batch.csv") {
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
