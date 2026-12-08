import type { AuditResult } from "@/lib/types";
import type { Followup } from "@/lib/ics";

export interface GhostRisk {
  score: number;
  label: string;
}

// Scores how likely the client is to go quiet, from open client blockers,
// unclear items, and contradictions.
export function ghostingRisk(result: AuditResult): GhostRisk {
  const clientBlockers = result.missing.filter(
    (m) => m.owner === "Client" && m.blocker
  ).length;
  const unclear = result.items.filter((i) => i.status === "Unclear").length;
  const contradictions = result.contradictions.length;
  const p1ClientGap = result.missing.some(
    (m) => m.owner === "Client" && m.priority === "P1"
  )
    ? 10
    : 0;

  const score = Math.min(
    100,
    clientBlockers * 15 + unclear * 8 + contradictions * 15 + p1ClientGap
  );

  return {
    score,
    label:
      score > 70
        ? "High ghosting risk"
        : score > 40
          ? "Moderate ghosting risk"
          : "Low ghosting risk",
  };
}

// Staggered reminders for YOUR calendar. Nothing is sent to the client.
export function staggeredFollowups(result: AuditResult): Followup[] {
  const hasClientGaps = result.missing.some((m) => m.owner === "Client");
  return [
    {
      title: hasClientGaps
        ? "Gentle check-in: ask for the open client items"
        : "Gentle check-in: confirm the scope summary",
      hours: 24,
    },
    {
      title: "Follow-up: share the brief and ask for missing details",
      hours: 72,
    },
    {
      title: "Final nudge: confirm go, or pause the work",
      hours: 168,
    },
  ];
}
