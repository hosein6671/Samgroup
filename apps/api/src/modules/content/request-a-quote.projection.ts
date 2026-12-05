import type { RequestAQuoteContent } from "@sam-group/types";

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * Allow-listed projection: Payload metadata and the Global's own (unexposed) image fields cannot
 * cross the API boundary. `null` when any of the three required fields is missing — the same
 * "unconfigured" signal every other Global's projection gives, even though Payload's own field
 * validation already requires all three before a draft can be saved; an unpublished Global still
 * answers `{}` here, which none of the three text() calls below will produce a value for.
 */
export function toRequestAQuoteContent(doc: Record<string, unknown>): RequestAQuoteContent | null {
  const eyebrow = text(doc.eyebrow);
  const heading = text(doc.heading);
  const lead = text(doc.lead);

  return eyebrow !== null && heading !== null && lead !== null ? { eyebrow, heading, lead } : null;
}
