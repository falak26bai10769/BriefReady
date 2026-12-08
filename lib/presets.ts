import type { AuditResult, MissingItem, Owner, Priority } from "./types";

export const PRESET_NAMES = ["WhatsApp Client", "LinkedIn B2B", "Hiring / Contractor"] as const;
export type PresetName = (typeof PRESET_NAMES)[number];

export const isPreset = (v: unknown): v is PresetName =>
  typeof v === "string" && (PRESET_NAMES as readonly string[]).includes(v);

/** Extra instructions appended to the Gemini prompt for each channel. */
export const PRESET_GUIDE: Record<PresetName, string> = {
  "WhatsApp Client":
    "Channel: WhatsApp client chat. Expect typos, Hinglish and voice-note self-corrections. Prefer short, friendly questions. Always check for payment terms (advance or milestones) and who supplies content.",
  "LinkedIn B2B":
    "Channel: LinkedIn B2B lead. Expect polished but vague wording. Check for company name, the sender's role, decision-maker and approval process, budget authority, success metrics, and a preferred call slot. Questions must be professional and concise.",
  "Hiring / Contractor":
    "Channel: hiring or contractor inquiry. Check for role title and seniority, contract type, hours per week, rate or budget, start date and duration, required skills and tools, portfolio to review, time zone, and NDA or IP expectations. Questions should screen the candidate or role clearly.",
};

type Base = Omit<AuditResult, "contradictions" | "injectionFlags" | "zeroWidthRemoved" | "mock">;

interface Extra {
  item: string;
  owner: Owner;
  priority: Priority;
  blocker: boolean;
  /** Only add when this does NOT match the message (info is not already given). */
  unless?: RegExp;
}

const EXTRAS: Record<PresetName, Extra[]> = {
  "WhatsApp Client": [
    { item: "Payment terms (advance and milestones)", owner: "Client", priority: "P1", blocker: false, unless: /advance|milestone|50\s*%|upfront/i },
    { item: "Best time to reach you (weekdays and weekends)", owner: "Client", priority: "P3", blocker: false },
  ],
  "LinkedIn B2B": [
    { item: "Company name and your role", owner: "Client", priority: "P2", blocker: false },
    { item: "Decision-maker and approval process", owner: "Client", priority: "P1", blocker: true },
    { item: "Budget authority and procurement steps", owner: "Client", priority: "P1", blocker: true },
    { item: "Success metrics (how will you measure this?)", owner: "Client", priority: "P2", blocker: false },
    { item: "Preferred call slot", owner: "Client", priority: "P3", blocker: false },
  ],
  "Hiring / Contractor": [
    { item: "Role title and seniority", owner: "Client", priority: "P1", blocker: true },
    { item: "Contract type (fixed price, hourly or retainer)", owner: "Client", priority: "P1", blocker: true, unless: /fixed|hourly|retainer|per hour/i },
    { item: "Expected hours per week", owner: "Client", priority: "P2", blocker: false, unless: /\d+\s*(hours?|hrs?)/i },
    { item: "Rate or budget per hour or project", owner: "Client", priority: "P1", blocker: true },
    { item: "Start date and duration", owner: "Client", priority: "P1", blocker: true },
    { item: "Required skills and tools", owner: "Client", priority: "P2", blocker: false },
    { item: "Portfolio or past work to review", owner: "Builder", priority: "P2", blocker: false },
    { item: "Time zone and working hours", owner: "Client", priority: "P3", blocker: false },
    { item: "NDA and IP ownership expectations", owner: "Client", priority: "P3", blocker: false },
  ],
};

const QUESTIONS: Record<PresetName, string[]> = {
  "WhatsApp Client": [
    "Can we confirm the scope here on WhatsApp before I send a quote?",
    "Do you want to pay an advance, or split the payment into milestones?",
  ],
  "LinkedIn B2B": [
    "Who else needs to approve this on your side, and what is the process?",
    "What result would make this project a success for your team?",
    "Would a short call this week work? Which slot suits you?",
  ],
  "Hiring / Contractor": [
    "What is the exact role and level you are hiring for?",
    "Is this fixed price, hourly or a retainer, and what rate or budget do you have in mind?",
    "What are the start date, duration and weekly hours?",
    "Can you share a portfolio or past work that matches this role?",
  ],
};

const FOLLOWUPS: Record<PresetName, { title: string; hours: number }[]> = {
  "WhatsApp Client": [
    { title: "Gentle nudge: waiting for answers to the scope questions", hours: 24 },
    { title: "Follow-up: confirm scope and share a summary", hours: 72 },
    { title: "Final check-in before closing the lead", hours: 168 },
  ],
  "LinkedIn B2B": [
    { title: "Polite follow-up with the scope summary attached", hours: 48 },
    { title: "Second touch: offer a short call", hours: 120 },
    { title: "Closing note: keep the door open", hours: 240 },
  ],
  "Hiring / Contractor": [
    { title: "Quick reminder: share role details", hours: 12 },
    { title: "Follow-up: confirm rate and start date", hours: 48 },
    { title: "Final check-in before moving on", hours: 120 },
  ],
};

/** Post-processes the rule-based (demo mode) result so each channel behaves differently. */
export function applyPreset(preset: unknown, clean: string, base: Base): Base {
  if (!isPreset(preset)) return base;

  const missing: MissingItem[] = [...base.missing];
  for (const e of EXTRAS[preset]) {
    if (e.unless && e.unless.test(clean)) continue;
    const existing = missing.find((m) => m.item.toLowerCase() === e.item.toLowerCase());
    if (existing) continue;
    missing.push({
      id: `x${missing.length + 1}`,
      item: e.item,
      owner: e.owner,
      priority: e.priority,
      blocker: e.blocker,
      value: "To be confirmed",
    });
  }

  const seen = new Set<string>();
  const questions = [...QUESTIONS[preset], ...base.questions]
    .filter((q) => {
      const k = q.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 5);

  return { ...base, missing, questions, followups: FOLLOWUPS[preset] };
}