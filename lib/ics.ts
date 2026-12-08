export type { Followup } from "./types";
import type { Followup } from "./types";

export function buildIcs(followups: Followup[]): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const now = Date.now();
  const events = followups.map((f, idx) => {
    const start = new Date(now + f.hours * 3600_000);
    const end = new Date(start.getTime() + 30 * 60_000);
    return [
      "BEGIN:VEVENT",
      `UID:briefready-${now}-${idx}@local`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:BriefReady: ${f.title}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BriefReady//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadIcs(followups: Followup[]) {
  downloadFile("briefready-followups.ics", buildIcs(followups), "text/calendar;charset=utf-8");
}
