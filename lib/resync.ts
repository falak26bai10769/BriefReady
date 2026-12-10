import type { AuditItem, AuditResult, Brief, MissingItem } from "./types";

export interface ResyncChange {
  type: "resolved" | "confirmed" | "brief";
  label: string;
  detail: string;
}

export interface ResyncOutput {
  result: AuditResult;
  answers: Record<string, string>;
  changes: ResyncChange[];
  mergedText: string;
}

/** Deterministic fallback matcher when GEMINI_API_KEY is not configured. */
export function mockResync(
  current: AuditResult,
  currentAnswers: Record<string, string>,
  replyRaw: string,
  originalText: string
): ResyncOutput {
  const reply = replyRaw.trim();
  const nextAnswers = { ...currentAnswers };
  const nextBrief: Brief = { ...current.brief };
  const nextItems: AuditItem[] = [...current.items];
  const changes: ResyncChange[] = [];

  const budgetMatch = reply.match(
    /(₹|rs\.?|inr|\$|usd|eur|€)\s*\d[\d,]*(\.\d+)?|\b\d[\d,]*(\.\d+)?\s*(k|lakh|lac|rupees|dollars|usd|inr|rs)\b|(\bbudget\b|बजट)[^.!?\n]{0,25}?\b\d[\d,]{2,}\b|\b\d[\d,]{2,}\b[^.!?\n]{0,15}(\bbudget\b|बजट)|\b\d[\d,]{2,}\b/i
  );
  const dateMatch = reply.match(
    /\b(\d{1,2}[\/-]\d{1,2}([\/-]\d{2,4})?|\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|by\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i
  );
  const gatewayMatch = reply.match(/\b(razorpay|stripe|paypal|upi|cashfree|paytm|phonepe)\b/i);
  const techMatch = reply.match(
    /\b(next\.?js|react|wordpress|shopify|woocommerce|flutter|node\.?js|python|php|laravel|webflow|figma)\b/gi
  );
  const pagesMatch = reply.match(/\b(\d+\s*pages?|home|about|contact|services|pricing|blog|shop|cart|checkout)\b/gi);
  const contentOwnerMatch = reply.match(
    /\b(i will (send|provide|share)|we will (send|provide)|hum bhej|main bhej|copy ready|logo ready|client will)\b/i
  );

  for (const m of current.missing) {
    if (nextAnswers[m.id]?.trim()) continue;
    const lower = m.item.toLowerCase();
    let matchedVal = "";

    if (lower.includes("budget") && budgetMatch) {
      matchedVal = budgetMatch[0].trim();
      nextBrief.budget = matchedVal;
      changes.push({ type: "brief", label: "Budget updated", detail: matchedVal });
    } else if ((lower.includes("deadline") || lower.includes("date")) && dateMatch) {
      matchedVal = dateMatch[0].trim();
      nextBrief.timeline = matchedVal;
      changes.push({ type: "brief", label: "Timeline updated", detail: matchedVal });
    } else if (lower.includes("payment") && gatewayMatch) {
      matchedVal = gatewayMatch[0].trim();
    } else if ((lower.includes("page") || lower.includes("sitemap")) && pagesMatch) {
      matchedVal = Array.from(new Set(pagesMatch.map((p) => p.trim()))).join(", ");
    } else if ((lower.includes("text") || lower.includes("logo") || lower.includes("content") || lower.includes("product")) && contentOwnerMatch) {
      matchedVal = contentOwnerMatch[0].trim();
    } else if (lower.includes("tech") && techMatch) {
      matchedVal = Array.from(new Set(techMatch.map((t) => t.trim()))).join(", ");
      nextBrief.tech = matchedVal;
      changes.push({ type: "brief", label: "Tech stack updated", detail: matchedVal });
    }

    if (matchedVal) {
      nextAnswers[m.id] = matchedVal;
      changes.push({
        type: "resolved",
        label: `Resolved gap: ${m.item}`,
        detail: matchedVal,
      });

      for (let idx = 0; idx < nextItems.length; idx++) {
        const it = nextItems[idx];
        if (it.status === "Unclear") {
          const isBudgetItem = lower.includes("budget") && /budget/i.test(it.requirement);
          const isDateItem = (lower.includes("deadline") || lower.includes("date")) && /deadline|timing|date/i.test(it.requirement);
          if (isBudgetItem || isDateItem) {
            nextItems[idx] = {
              ...it,
              status: "Confirmed",
              source_quote: matchedVal,
              note: `Confirmed via follow-up reply: "${matchedVal}"`,
            };
            changes.push({
              type: "confirmed",
              label: `Upgraded to Confirmed: ${it.requirement}`,
              detail: `"${matchedVal}"`,
            });
          }
        }
      }
    }
  }

  if (changes.length === 0 && reply.length > 0) {
    const firstOpen =
      current.missing.find((m: MissingItem) => m.blocker && !nextAnswers[m.id]?.trim()) ??
      current.missing.find((m: MissingItem) => !nextAnswers[m.id]?.trim());
    if (firstOpen) {
      nextAnswers[firstOpen.id] = reply.slice(0, 140);
      changes.push({
        type: "resolved",
        label: `Mapped reply to: ${firstOpen.item}`,
        detail: reply.slice(0, 140),
      });
    }
  }

  const mergedText = `${originalText}\n\n[Client Follow-Up Reply]\n${reply}`;

  return {
    result: {
      ...current,
      items: nextItems,
      brief: nextBrief,
    },
    answers: nextAnswers,
    changes,
    mergedText,
  };
}
