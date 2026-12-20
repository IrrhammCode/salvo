import { loadWorkspace } from "./workspace.ts";

export interface ComplianceSettings {
  senderName: string;
  companyAddress: string;
  optOutLine: string;
  appendToDrafts: boolean;
}

export const DEFAULT_OPTOUT_LINE =
  "If you'd rather not hear from me again, reply \"stop\" and I won't follow up.";

export const DEFAULT_COMPLIANCE: ComplianceSettings = {
  senderName: "",
  companyAddress: "",
  optOutLine: DEFAULT_OPTOUT_LINE,
  appendToDrafts: false,
};

export function loadCompliance(): ComplianceSettings {
  return { ...DEFAULT_COMPLIANCE, ...loadWorkspace().compliance };
}

/**
 * Build the CAN-SPAM-ready footer that is appended at copy/export time when
 * enabled: sender identity, physical address, and a clear opt-out line.
 */
export function buildComplianceFooter(settings: ComplianceSettings): string {
  if (!settings.appendToDrafts) return "";
  if (!settings.companyAddress.trim() || !settings.optOutLine.trim()) return "";
  const lines: string[] = [];
  if (settings.senderName.trim()) lines.push(`— ${settings.senderName.trim()}`);
  lines.push(settings.companyAddress.trim());
  lines.push(settings.optOutLine.trim());
  return `\n\n---\n${lines.join("\n")}`;
}

export function appendComplianceFooter(text: string): string {
  const footer = buildComplianceFooter(loadCompliance());
  if (!footer || !text.trim()) return text;
  if (text.includes(loadCompliance().optOutLine.trim())) return text;
  return `${text.trimEnd()}${footer}`;
}

/** Whether the compliance footer is configured and enabled. */
export function complianceActive(): boolean {
  const s = loadCompliance();
  return Boolean(s.appendToDrafts && s.companyAddress.trim() && s.optOutLine.trim());
}
