/**
 * Safely extracts partially-streamed string fields from an incomplete JSON object
 * so all 10 table rows visibly populate live as Fireworks tokens arrive.
 */
function extractPartialStringField(raw: string, key: string): string | undefined {
  const keyPattern = new RegExp(`"${key}"\\s*:\\s*"`);
  const match = keyPattern.exec(raw);
  if (!match) return undefined;

  let i = match.index + match[0].length;
  let out = "";
  let escaped = false;

  while (i < raw.length) {
    const ch = raw[i];
    if (escaped) {
      if (ch === "n") out += "\n";
      else if (ch === "t") out += "\t";
      else if (ch === '"') out += '"';
      else if (ch === "\\") out += "\\";
      else out += ch;
      escaped = false;
    } else if (ch === "\\") {
      escaped = true;
    } else if (ch === '"') {
      break;
    } else {
      out += ch;
    }
    i++;
  }

  return out;
}

export interface PartialRowFields {
  companyName?: string;
  verdict?: "contact" | "consider" | "skip";
  verdictReason?: string;
  firstQuote?: string;
  emailSubject?: string;
  emailBody?: string;
  followupDay3?: string;
  followupDay7?: string;
  linkedinDm?: string;
}

export function extractPartialRowFields(raw: string): PartialRowFields {
  const companyName = extractPartialStringField(raw, "companyName");
  const verdictRaw = extractPartialStringField(raw, "verdict");
  const verdict =
    verdictRaw === "contact" ||
    verdictRaw === "consider" ||
    verdictRaw === "skip"
      ? verdictRaw
      : undefined;
  const verdictReason = extractPartialStringField(raw, "verdictReason");
  const firstQuote = extractPartialStringField(raw, "quote");
  const emailSubject = extractPartialStringField(raw, "emailSubject");
  const emailBody = extractPartialStringField(raw, "emailBody");
  const followupDay3 = extractPartialStringField(raw, "followupDay3");
  const followupDay7 = extractPartialStringField(raw, "followupDay7");
  const linkedinDm = extractPartialStringField(raw, "linkedinDm");

  return {
    companyName,
    verdict,
    verdictReason,
    firstQuote,
    emailSubject,
    emailBody,
    followupDay3,
    followupDay7,
    linkedinDm,
  };
}
