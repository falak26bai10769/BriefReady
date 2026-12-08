export type Status = "Confirmed" | "Unclear";
export type Priority = "P1" | "P2" | "P3";
export type Owner = "Builder" | "Client";

export interface AuditItem {
  id: string;
  status: Status;
  requirement: string;
  owner: Owner;
  priority: Priority;
  source_quote: string;
  note?: string;
}
export interface MissingItem {
  id: string;
  item: string;
  owner: Owner;
  priority: Priority;
  blocker: boolean;
  value: "To be confirmed";
}
export interface Brief {
  goal: string;
  deliverables: string;
  timeline: string;
  budget: string;
  tech: string;
  dod: string;
}
export interface Followup { title: string; hours: number }
export interface AuditResult {
  items: AuditItem[];
  missing: MissingItem[];
  brief: Brief;
  questions: string[];
  followups: Followup[];
  contradictions: string[];
  injectionFlags: string[];
  zeroWidthRemoved: number;
  mock: boolean;
}
