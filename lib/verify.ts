import type { AuditItem } from "./types";

/** Deterministic check: every source_quote must exist verbatim in the input. */
export function verifyQuotes(items: AuditItem[], raw: string): AuditItem[] {
  return items.map((it) => {
    const q = it.source_quote ?? "";
    if (q.length > 0 && raw.includes(q)) return it;
    return {
      ...it,
      status: "Unclear",
      note: "Quote unverified — check manually",
    };
  });
}
