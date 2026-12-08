"use client";
import { useState, type ReactNode } from "react";
import type { AuditItem, AuditResult, Brief, Priority } from "@/lib/types";

/* ---------- Sound (Web Audio, no files needed) ---------- */
let audioCtx: AudioContext | null = null;

export function beep(freq: number, dur = 0.15, type: OscillatorType = "sine", vol = 0.2) {
  if (typeof window === "undefined") return;
  const w = window as unknown as { webkitAudioContext?: typeof AudioContext };
  const AC = window.AudioContext || w.webkitAudioContext;
  if (!AC) return;

  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") void audioCtx.resume();

  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const now = audioCtx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(now);
  o.stop(now + dur + 0.02);
}

/* ---------- Text helpers and handoff builders ---------- */
export const TONES = ["Warm & Friendly", "Direct & Concise", "Formal Agency"] as const;
export type Tone = (typeof TONES)[number];
export type Seg = { t: string; id?: string; status?: AuditItem["status"] };

export const BRIEF_FIELDS: { key: keyof Brief; label: string }[] = [
  { key: "goal", label: "Goal" },
  { key: "deliverables", label: "Deliverables" },
  { key: "timeline", label: "Timeline" },
  { key: "budget", label: "Budget" },
  { key: "tech", label: "Tech" },
  { key: "dod", label: "Definition of done" },
];

export const uid = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const toneify = (q: string, t: Tone) =>
  t === "Warm & Friendly"
    ? `Hey! Quick question — ${q} Thanks a ton 🙂`
    : t === "Formal Agency"
      ? `Dear Client, kindly confirm the following: ${q} Thank you, and best regards.`
      : q;

export const briefText = (b: Brief) =>
  BRIEF_FIELDS.map((f) => `${f.label}: ${b[f.key]}`).join("\n");

export const answerOf = (answers: Record<string, string>, id: string) =>
  answers[id]?.trim() ?? "";

export function founderPack(
  result: AuditResult,
  brief: Brief,
  answers: Record<string, string>,
  channel: string
) {
  const confirmed = result.items.filter((i) => i.status === "Confirmed");
  const unclear = result.items.filter((i) => i.status !== "Confirmed");
  return [
    `HANDOFF (${channel})`,
    `Goal: ${brief.goal}`,
    "",
    "Confirmed:",
    ...confirmed.map((i) => `- ${i.requirement}`),
    "",
    "Unclear:",
    ...unclear.map((i) => `- ${i.requirement}${i.note ? ` (${i.note})` : ""}`),
    "",
    "Missing:",
    ...result.missing.map((m) => {
      const a = answerOf(answers, m.id);
      return `- ${m.item} (${m.owner}, ${m.priority})${a ? ` => ${a}` : " => OPEN"}`;
    }),
    ...(result.contradictions.length
      ? ["", "Contradictions:", ...result.contradictions.map((c) => `- ${c}`)]
      : []),
  ].join("\n");
}

export function developerPack(
  result: AuditResult,
  brief: Brief,
  answers: Record<string, string>
) {
  const builderItems = result.items.filter((i) => i.owner === "Builder");
  const builderGaps = result.missing.filter((m) => m.owner === "Builder");
  return [
    "BUILD CHECKLIST",
    ...builderItems.map((i) => `[ ] ${i.requirement} (${i.priority})`),
    ...builderGaps.map((m) => {
      const a = answerOf(answers, m.id);
      return `[ ] Resolve: ${m.item}${a ? ` = ${a}` : " (open)"}`;
    }),
    "",
    `Timeline: ${brief.timeline}`,
    `Budget: ${brief.budget}`,
    `Tech: ${brief.tech}`,
    `Definition of done: ${brief.dod}`,
  ].join("\n");
}

export function clientPack(
  result: AuditResult,
  answers: Record<string, string>,
  channel: string
) {
  const confirmed = result.items.filter((i) => i.status === "Confirmed");
  const answered = result.missing.filter((m) => answerOf(answers, m.id));
  return [
    `Hi! Here is the scope I understood from your ${channel} message.`,
    "",
    "Confirmed so far:",
    ...confirmed.map((i) => `- ${i.requirement}`),
    ...(answered.length
      ? ["", "Answered:", ...answered.map((m) => `- ${m.item}: ${answerOf(answers, m.id)}`)]
      : []),
    "",
    "Reply CONFIRM if this is right. Thanks!",
  ].join("\n");
}

export function segment(source: string, items: AuditItem[]): Seg[] {
  const hits = items
    .map((i) => ({
      id: i.id,
      status: i.status,
      start: source.indexOf(i.source_quote),
      len: i.source_quote.length,
    }))
    .filter((h) => h.start >= 0 && h.len > 0)
    .sort((a, b) => a.start - b.start);

  const out: Seg[] = [];
  let pos = 0;
  for (const h of hits) {
    if (h.start < pos) continue;
    if (h.start > pos) out.push({ t: source.slice(pos, h.start) });
    out.push({ t: source.slice(h.start, h.start + h.len), id: h.id, status: h.status });
    pos = h.start + h.len;
  }
  if (pos < source.length) out.push({ t: source.slice(pos) });
  return out;
}

/* ---------- Visual styles and small pieces ---------- */
export const panel =
  "rounded-2xl border border-white/[0.06] bg-slate-900/60 p-5 backdrop-blur-sm shadow-[0_20px_40px_-24px_rgba(0,0,0,0.8)]";
export const label = "text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500";
export const btn =
  "rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200 active:scale-[0.98] disabled:opacity-40";
export const primary =
  "rounded-lg bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_-8px_rgba(34,211,238,0.6)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40";
export const field =
  "w-full rounded-xl border border-white/[0.08] bg-slate-950/70 p-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/10";

export const tabBtn = (active: boolean) =>
  `relative px-4 py-2.5 text-sm transition ${
    active ? "text-cyan-300" : "text-slate-500 hover:text-slate-200"
  }`;

export const priorityCls: Record<Priority, string> = {
  P1: "border-cyan-400/60 bg-cyan-400/10 text-cyan-300",
  P2: "border-violet-400/40 bg-violet-400/10 text-violet-300",
  P3: "border-white/10 text-slate-500",
};

export const scoreColor = (score: number) =>
  score > 70 ? "#fb7185" : score > 40 ? "#fbbf24" : "#22d3ee";

export function Gauge({ value, color }: { value: number; color: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#1e293b" strokeWidth="7" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
          style={{
            transition: "stroke-dashoffset 0.8s ease",
            filter: `drop-shadow(0 0 6px ${color})`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-100">
        {value}%
      </div>
    </div>
  );
}

export function Kpi({
  title,
  value,
  hint,
  accent,
  children,
}: {
  title: string;
  value: string;
  hint: string;
  accent: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${panel} flex items-center justify-between gap-4`}>
      <div className="min-w-0">
        <p className={label}>{title}</p>
        <p className={`mt-2 text-3xl font-semibold tracking-tight ${accent}`}>{value}</p>
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      </div>
      {children}
    </div>
  );
}

export function HandoffCard({
  title,
  hint,
  text,
  onCopy,
}: {
  title: string;
  hint: string;
  text: string;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-xl bg-slate-950/50 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-100">{title}</p>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
        <button onClick={onCopy} className={btn}>
          Copy
        </button>
      </div>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-white/[0.05] bg-slate-950 p-3 font-mono text-xs text-slate-300">
        {text}
      </pre>
    </div>
  );
}
export function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text);
        beep(880, 0.08, "sine", 0.12);
        setOk(true);
        setTimeout(() => setOk(false), 1600);
      }}
      className={btn}
    >
      {ok ? "Copied ✓" : "Copy"}
    </button>
  );
}
