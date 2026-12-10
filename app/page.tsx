"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { AuditItem, AuditResult, Brief, MissingItem, Priority } from "@/lib/types";
import { decryptJSON, encryptJSON } from "@/lib/crypto";
import { sha256Hex } from "@/lib/hash";
import { buildIcs, downloadFile } from "@/lib/ics";
import { ghostingRisk, staggeredFollowups } from "@/lib/sequencer";
import Negotiation from "@/components/Negotiation";
import Splash from "@/components/Splash";
import HistoryPanel from "@/components/HistoryPanel";
import {
  clearHistory,
  loadHistory,
  saveToHistory,
  updateHistory,
  type SavedAudit,
} from "@/lib/secureHistory";
import type { DeviceRecord } from "@/lib/registry";
import ReplyResync from "@/components/ReplyResync";
import MediaIngest from "@/components/MediaIngest";
import ProposalSignoff from "@/components/ProposalSignoff";
const PRESETS = ["WhatsApp Client", "LinkedIn B2B", "Hiring / Contractor"] as const;
const TONES = ["Warm & Friendly", "Direct & Concise", "Formal Agency"] as const;
const TABS = ["Audit", "Brief", "Questions", "Handoff"] as const;

const BRIEF_FIELDS: { key: keyof Brief; label: string }[] = [
  { key: "goal", label: "Goal" },
  { key: "deliverables", label: "Deliverables" },
  { key: "timeline", label: "Timeline" },
  { key: "budget", label: "Budget" },
  { key: "tech", label: "Tech" },
  { key: "dod", label: "Definition of done" },
];

const SAMPLES = [
  {
    label: "Hinglish E-Commerce",
    preset: 0,
    text: "Bhai ek modern ecomerce site bnani h next week tk, payment gateway bhi chahiye. Products aur logo baad m bhejunga, budget flexible h.",
  },
  {
    label: "LinkedIn B2B",
    preset: 1,
    text: "Hey, saw your profile. We need a clean dashboard for our logistics team ASAP, maybe some AI analytics too. Let's jump on a call or send a quick quote.",
  },
  {
    label: "Voice-Note Contradiction",
    preset: 0,
    text: "Hi we need a 5 page portfolio website by Friday—actually wait no, make it 8 pages with a blog, client will provide photos later.",
  },
];

type Tone = (typeof TONES)[number];
type Seg = { t: string; id?: string; status?: AuditItem["status"] };
type Saved = { result: AuditResult; text: string; answers: Record<string, string> };
interface Lead {
  id: string;
  at: string;
  text: string;
  result: AuditResult;
  brief: Brief;
  answers?: Record<string, string>;
}

/* ---------- Sound (Web Audio, no files needed) ---------- */
let audioCtx: AudioContext | null = null;

function beep(freq: number, dur = 0.15, type: OscillatorType = "sine", vol = 0.2) {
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

const uid = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

const toneify = (q: string, t: Tone) =>
  t === "Warm & Friendly"
    ? `Hey! Quick question — ${q} Thanks a ton 🙂`
    : t === "Formal Agency"
      ? `Dear Client, kindly confirm the following: ${q} Thank you, and best regards.`
      : q;

const briefText = (b: Brief) => BRIEF_FIELDS.map((f) => `${f.label}: ${b[f.key]}`).join("\n");

/* ---------- Handoff text builders (pure, no network) ---------- */
const answerOf = (answers: Record<string, string>, id: string) => answers[id]?.trim() ?? "";

function founderPack(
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

function developerPack(result: AuditResult, brief: Brief, answers: Record<string, string>) {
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

function clientPack(result: AuditResult, answers: Record<string, string>, channel: string) {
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

function segment(source: string, items: AuditItem[]): Seg[] {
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

/* ---------- Visual styles ---------- */
const panel =
  "rounded-2xl border border-white/[0.06] bg-slate-900/60 p-5 backdrop-blur-sm shadow-[0_20px_40px_-24px_rgba(0,0,0,0.8)]";
const label = "text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500";
const btn =
  "rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200 active:scale-[0.98] disabled:opacity-40";
const primary =
  "rounded-lg bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_-8px_rgba(34,211,238,0.6)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40";
const field =
  "w-full rounded-xl border border-white/[0.08] bg-slate-950/70 p-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/10";

const tabBtn = (active: boolean) =>
  `relative px-4 py-2.5 text-sm transition ${
    active ? "text-cyan-300" : "text-slate-500 hover:text-slate-200"
  }`;

const priorityCls: Record<Priority, string> = {
  P1: "border-cyan-400/60 bg-cyan-400/10 text-cyan-300",
  P2: "border-violet-400/40 bg-violet-400/10 text-violet-300",
  P3: "border-white/10 text-slate-500",
};

const scoreColor = (score: number) =>
  score > 70 ? "#fb7185" : score > 40 ? "#fbbf24" : "#22d3ee";

/* ---------- Small visual pieces ---------- */
function Gauge({ value, color }: { value: number; color: string }) {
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

function Kpi({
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

function HandoffCard({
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

export default function Home() {
  const [entered, setEntered] = useState(false);
  const [trusted, setTrusted] = useState(true);
  const [demoAvailable, setDemoAvailable] = useState(false);
  const [code, setCode] = useState("");
  const [codeErr, setCodeErr] = useState(false);
  const [preset, setPreset] = useState(0);
  const [text, setText] = useState("");
  const [auditedText, setAuditedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AuditResult | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [activeHistId, setActiveHistId] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [pulseId, setPulseId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [tone, setTone] = useState<Tone>("Warm & Friendly");
  const [qs, setQs] = useState<string[]>([]);
  const [receipt, setReceipt] = useState("");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [history, setHistory] = useState<SavedAudit<Saved>[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState("");
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [devOpen, setDevOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [auditedAt, setAuditedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(0);
  useEffect(() => {
    setNowTick(Date.now());
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const formatCountdown = (hours: number) => {
    if (!auditedAt || !nowTick) return `in ${hours}h`;
    const rem = Math.max(0, auditedAt + hours * 3600_000 - nowTick);
    const h = Math.floor(rem / 3600_000);
    const m = Math.floor((rem % 3600_000) / 60_000);
    const s = Math.floor((rem % 60_000) / 1000);
    return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  };
  const sfx = (kind: "ok" | "tap" | "warn") => {
    if (!soundOn) return;
    if (kind === "ok") {
      beep(523, 0.14, "sine", 0.2);
      setTimeout(() => beep(784, 0.2, "sine", 0.2), 120);
    } else if (kind === "tap") {
      beep(1200, 0.06, "triangle", 0.15);
    } else {
      beep(220, 0.3, "triangle", 0.2);
    }
  };

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 2200);
  };

    const refreshDevices = () => {
    fetch("/api/devices")
      .then((r) => (r.ok ? r.json() : { devices: [] }))
      .then((d) =>
        setDevices(
          Array.isArray(d.devices)
            ? d.devices.filter((x: DeviceRecord) => !x.revoked)
            : []
        )
      )
      .catch(() => {});
  };


  useEffect(() => {
    fetch("/api/device")
      .then((r) => r.json())
      .then((d) => {
        const ok = !!d.trusted;
        setTrusted(ok);
        setDemoAvailable(!!d.demoAvailable);
        if (ok && d.id) {
          setCurrentId(d.id);
          refreshDevices();
        }
      })
      .catch(() => setTrusted(false));

    const raw = localStorage.getItem("br_leads");
    if (raw) {
      decryptJSON<Lead[]>(raw).then((list) => {
        if (list) setLeads(list);
        else localStorage.removeItem("br_leads");
      });
    }
    setSoundOn(localStorage.getItem("br_sound") === "1");
    loadHistory<Saved>().then(setHistory);
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem("br_sound", next ? "1" : "0");
    if (next) beep(660, 0.15, "sine", 0.2);
  };

  const approve = async (c: string, demo = false) => {
    try {
      const r = await fetch("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demo ? { demo: true } : { code: c }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        if (d.id) setCurrentId(d.id);
        setTrusted(true);
        setCode("");
        setCodeErr(false);
        refreshDevices();
        sfx("ok");
      } else {
        setCodeErr(true);
        sfx("warn");
      }
    } catch {
      setCodeErr(true);
      sfx("warn");
    }
  };

    const revoke = async (id: string) => {
      try {
        const r = await fetch("/api/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!r.ok) {
        sfx("warn");
        flash("Could not revoke device");
        return;
      }
      const d = await r.json();
      sfx("warn");
      setDevices((prev) => prev.filter((x) => x.id !== id));
      if (d.self || id === currentId) {
        setCurrentId("");
        setTrusted(false);
        setDevOpen(false);
      } else {
        flash("Device revoked");
      }
    } catch {
      sfx("warn");
      flash("Revoke failed");
    }
  };


  const persistLeads = async (l: Lead[]) => {
    setLeads(l);
    localStorage.setItem("br_leads", await encryptJSON(l));
  };

  const audit = async () => {
    setError("");
    setLoading(true);
    setReceipt("");
    try {
      const r = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, preset: PRESETS[preset] }),
      });
      const d = await r.json();
      if (r.status === 401) setTrusted(false);
      if (!r.ok) throw new Error(d.error || "Request failed");
      const res = d as AuditResult;
      setResult(res);
      setBrief(res.brief);
      setAuditedText(text);
      setAuditedAt(Date.now());
      setAnswers({});
      setQs(res.questions.map((q) => toneify(q, tone)));
      setChecked({});
      setTab(0);
            const nextHist = await saveToHistory<Saved>(
        { result: res, text, answers: {} },
        String(res.brief.goal || "Untitled audit")
      );
      setHistory(nextHist);
      setActiveHistId(nextHist[0]?.id ?? null);
      sfx("ok");
    } catch (e) {
      setError((e as Error).message);
      sfx("warn");
    } finally {
      setLoading(false);
    }
  };
    const updateAnswer = async (id: string, val: string) => {
    const nextAnswers = { ...answers, [id]: val };
    setAnswers(nextAnswers);
    if (result && brief && activeHistId) {
      setHistory(
        await updateHistory<Saved>(activeHistId, {
          result: { ...result, brief },
          text: auditedText,
          answers: nextAnswers,
        })
      );
    }
  };


  const changeTone = (t: Tone) => {
    setTone(t);
    if (result) setQs(result.questions.map((q) => toneify(q, t)));
  };

  const jump = (id: string) => {
    sfx("tap");
    setPulseId(null);
    requestAnimationFrame(() => setPulseId(id));
    setTimeout(() => setPulseId(null), 2400);
  };

  const updateBrief = (k: keyof Brief, v: string) =>
    setBrief((b) => (b ? { ...b, [k]: v } : b));

  const copy = async (s: string, msg = "Copied") => {
    try {
      await navigator.clipboard.writeText(s);
      sfx("tap");
      flash(msg);
    } catch {
      flash("Copy failed");
    }
  };

  const everythingText = () => {
    if (!result || !brief) return "";
    return [
      "BRIEF",
      briefText(brief),
      "",
      "QUESTIONS",
      ...qs.map((q, i) => `${i + 1}. ${q}`),
    ].join("\n");
  };

  const downloadTxt = () => {
    const s = everythingText();
    if (!s) return;
    sfx("tap");
    downloadFile("briefready-brief.txt", s, "text/plain;charset=utf-8");
  };

  const makeReceipt = async () => {
    if (!result || !brief) return;
    const ts = new Date().toISOString();
    const hash = await sha256Hex(`${auditedText}\n---\n${JSON.stringify(brief)}\n---\n${ts}`);
    setReceipt(
      `BRIEFREADY SCOPE RECEIPT\nSHA-256: ${hash}\nUTC: ${ts}\nChannel: ${PRESETS[preset]}\n\nBrief:\n${Object.entries(
        brief
      )
        .map(([k, v]) => `- ${k}: ${v}`)
        .join("\n")}`
    );
    sfx("ok");
  };

  const saveLead = async () => {
    if (!result || !brief) return;
    await persistLeads([
      { id: uid(), at: new Date().toISOString(), text: auditedText, result, brief, answers },
      ...leads,
    ]);
    sfx("ok");
    flash("Saved (AES-GCM encrypted)");
  };

  const loadLead = (l: Lead) => {
    setText(l.text);
    setAuditedText(l.text);
    setResult(l.result);
    setBrief(l.brief);
    setAnswers(l.answers ?? {});
    setQs(l.result.questions.map((q) => toneify(q, tone)));
    setChecked({});
    setDrawer(false);
    setTab(0);
  };

  const openHistory = (s: Saved) => {
    setText(s.text);
    setAuditedText(s.text);
    setResult(s.result);
    setBrief(s.result.brief);
    setAnswers(s.answers ?? {});
    setQs(s.result.questions.map((q) => toneify(q, tone)));
    setChecked({});
    setTab(0);
  };

  const segs = useMemo(
    () => (result ? segment(auditedText, result.items) : []),
    [result, auditedText]
  );

  const stress = useMemo(() => {
    if (!result) return { score: 0, label: "—" };
    const conf = result.items.filter((i) => i.status === "Confirmed").length;
    const p1 = result.items.filter((i) => i.priority === "P1").length;
    const tight = /asap|next week|tomorrow|friday|urgent|tk\b|days?/i.test(auditedText) ? 25 : 0;
    const openBlockers = result.missing.filter((m) => m.blocker && !answerOf(answers, m.id)).length;
    const score = Math.min(
      100,
      conf * 8 + p1 * 6 + result.contradictions.length * 15 + openBlockers * 6 + tight
    );
    return {
      score,
      label: score > 70 ? "High burnout risk" : score > 40 ? "Moderate risk" : "Manageable",
    };
  }, [result, auditedText, answers]);

  const risk = useMemo(
    () => (result ? ghostingRisk(result) : { score: 0, label: "—" }),
    [result]
  );
  const sequence = useMemo(() => (result ? staggeredFollowups(result) : []), [result]);

  const builder = useMemo(
    () =>
      result
        ? [
            ...result.items
              .filter((i) => i.owner === "Builder")
              .map((i) => ({ id: i.id, label: i.requirement, p: i.priority })),
            ...result.missing
              .filter((m) => m.owner === "Builder")
              .map((m) => ({ id: m.id, label: `${m.item} (${m.value})`, p: m.priority })),
          ]
        : [],
    [result]
  );

  const confirmedCount = result ? result.items.filter((i) => i.status === "Confirmed").length : 0;
  const unclearCount = result ? result.items.length - confirmedCount : 0;
  const missingCount = result ? result.missing.length : 0;
  const answeredCount = result ? result.missing.filter((m) => answerOf(answers, m.id)).length : 0;
  const openMissing = missingCount - answeredCount;
  const openBlockerCount = result
    ? result.missing.filter((m: MissingItem) => m.blocker && !answerOf(answers, m.id)).length
    : 0;
  const hasContra = !!result && result.contradictions.length > 0;
  const hasInjection =
    !!result && (result.injectionFlags.length > 0 || result.zeroWidthRemoved > 0);

  // Starting page: shown first; the app opens after pressing Enter
  if (!entered) return <Splash onEnter={() => setEntered(true)} />;

  return (
    <div className="texture flex min-h-screen text-slate-300">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-white/[0.05] bg-black/30 p-5 lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-cyan-400 to-violet-500 text-sm font-bold text-slate-950">
            B
          </div>
          <span className="glow-title text-xl font-bold tracking-tight text-cyan-200">
            BriefReady
          </span>
        </div>

        <p className={`${label} mt-8 mb-3`}>Workspace</p>
        <nav className="space-y-1">
          {TABS.map((n, i) => (
            <button
              key={n}
              onClick={() => setTab(i)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                tab === i
                  ? "bg-cyan-400/10 text-cyan-200"
                  : "text-slate-400 hover:bg-white/[0.03] hover:text-slate-200"
              }`}
            >
              {n}
              {tab === i && <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />}
            </button>
          ))}
          <button
            onClick={() => setDrawer(true)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/[0.03] hover:text-slate-200"
          >
            Lead queue <span className="text-xs text-slate-600">{leads.length}</span>
          </button>
          <button
            onClick={() => {
              refreshDevices();
              setDevOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/[0.03] hover:text-slate-200"
          >

            Devices <span className="text-xs text-slate-600">{devices.length}</span>
          </button>
        </nav>

        <div className="mt-auto space-y-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  trusted ? "bg-cyan-300 shadow-[0_0_8px_#22d3ee]" : "bg-rose-400"
                }`}
              />
              {trusted ? "Device trusted, encrypted" : "Unrecognized device"}
            </p>
          </div>
          {currentId && (
            <button
              onClick={() => revoke(currentId)}
              className="text-[11px] text-slate-600 underline underline-offset-4 hover:text-slate-300"
            >
              Lock & revoke this device
            </button>
          )}

        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] bg-slate-950/70 px-6 py-4 backdrop-blur-md">
          <div>
            <h1 className="glow-title text-3xl font-bold tracking-tight text-cyan-200 sm:text-4xl">
              Client Brief Console
            </h1>
            <p className="text-xs text-slate-500">Turn a raw message into a verified brief</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={toggleSound} className={btn} aria-pressed={soundOn}>
              {soundOn ? "Sound on" : "Sound off"}
            </button>
            <button onClick={() => setDevOpen(true)} className={`${btn} lg:hidden`}>
              Devices ({devices.length})
            </button>
            <button onClick={() => setDrawer(true)} className={primary}>
              Leads ({leads.length})
            </button>
          </div>
        </header>

        {result?.mock && (
          <div className="border-b border-amber-400/10 bg-amber-400/5 px-6 py-2 text-xs text-amber-200">
            Demo mode: <code className="text-amber-100">GEMINI_API_KEY</code> is not set, so a
            rule-based analyzer is used.
          </div>
        )}

        <main className="flex-1 space-y-6 p-6">
          {/* KPI row */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Kpi
              title="Confirmed"
              value={result ? String(confirmedCount) : "—"}
              hint="Requirements verified in source"
              accent="text-cyan-300"
            />
            <Kpi
              title="Missing"
              value={result ? String(openMissing) : "—"}
              hint={result ? `${answeredCount} answered, ${openMissing} open` : "Not yet asked"}
              accent="text-amber-300"
            />
            <Kpi
              title="Open blockers"
              value={result ? String(openBlockerCount) : "—"}
              hint="Unanswered items that stop work"
              accent="text-rose-300"
            />
            <Kpi
              title="Ghosting risk"
              value={risk.label}
              hint="Likelihood the client goes silent"
              accent="text-slate-100"
            >
              <Gauge value={risk.score} color={scoreColor(risk.score)} />
            </Kpi>
          </div>

          {hasContra && (
            <div className={`${panel} rise border-amber-400/20 bg-amber-400/5 text-sm text-amber-200`}>
              <p className={`${label} mb-2 text-amber-400/70`}>Contradiction detected</p>
              {result!.contradictions.map((c, i) => (
                <p key={i}>{c}</p>
              ))}
            </div>
          )}

          {hasInjection && (
            <div className={`${panel} rise border-rose-500/20 bg-rose-500/5 text-sm text-rose-200`}>
              <p className={`${label} mb-2 text-rose-400/70`}>Input safety</p>
              {result!.injectionFlags.length > 0 && (
                <p>Possible prompt-injection text was detected and treated as data only.</p>
              )}
              {result!.zeroWidthRemoved > 0 && (
                <p>{result!.zeroWidthRemoved} hidden zero-width characters were removed.</p>
              )}
            </div>
          )}

          <div className="grid gap-6 xl:grid-cols-5">
            {/* Left: composer and source */}
            <div className="space-y-6 xl:col-span-2">
              <section className={`${panel} space-y-4`}>
                <div className="flex items-center justify-between">
                  <p className={label}>New message</p>
                  <select
                    value={preset}
                    onChange={(e) => setPreset(Number(e.target.value))}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                  >
                    {PRESETS.map((p, i) => (
                      <option key={p} value={i}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {SAMPLES.map((s) => (
                    <button
                      key={s.label}
                      onClick={() => {
                        sfx("tap");
                        setText(s.text);
                        setPreset(s.preset);
                      }}
                      className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400 transition hover:border-cyan-400/50 hover:text-cyan-200"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <MediaIngest
                  disabled={!trusted}
                  onExtracted={(extracted, meta) => {
                    setText(extracted);
                    sfx("ok");
                    flash(`Loaded ${meta.kind}: ${meta.fileName}`);
                  }}
                />
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={5}
                  maxLength={8000}
                  placeholder="Paste a raw client message (English, Hindi or Hinglish)…"
                  className={`${field} resize-none leading-relaxed`}
                />

                <button
                  onClick={audit}
                  disabled={loading || !text.trim() || !trusted}
                  className={`${primary} w-full`}
                >
                  {loading ? "Analyzing…" : "Audit & generate brief"}
                </button>
                {error && <p className="text-sm text-rose-400">{error}</p>}
              </section>

              <section className={panel}>
                <div className="mb-4 flex items-center justify-between">
                  <p className={label}>Original message</p>
                  <div className="flex gap-4 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm bg-cyan-400/70" />
                      Confirmed
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm bg-amber-400/70" />
                      Unclear
                    </span>
                  </div>
                </div>
                <div className="min-h-[7rem] whitespace-pre-wrap rounded-xl bg-slate-950/60 p-4 text-sm leading-7 text-slate-300">
                  {!result && (
                    <span className="text-slate-600">Highlights appear after an audit.</span>
                  )}
                  
                  {result &&
                    segs.map((s, i) =>
                      s.id ? (
                        <mark
                          key={i}
                          className={`rounded px-0.5 text-slate-50 transition ${
                            s.status === "Confirmed" ? "bg-cyan-400/25" : "bg-amber-400/25"
                          } ${pulseId === s.id ? "pulse-quote" : ""}`}
                        >
                          {s.t}
                        </mark>
                      ) : (
                        <span key={i}>{s.t}</span>
                      )
                    )}
                </div>
              </section>
              {/* Past audits */}
              <HistoryPanel
              history={history}
              onOpen={openHistory}
              onClear={() => {
               clearHistory();
               setHistory([]);
              }}
            />

            </div>

            {/* Right: results workspace */}
            <section className={`${panel} xl:col-span-3`}>
              <div className="-mx-2 mb-6 flex gap-1 overflow-x-auto border-b border-white/[0.06]">
                {TABS.map((t, i) => (
                  <button key={t} onClick={() => setTab(i)} className={tabBtn(tab === i)}>
                    {t}
                    {tab === i && (
                      <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
                    )}
                  </button>
                ))}
              </div>

              {!result && (
                <div className="grid place-items-center py-20 text-center">
                  <div className="mb-4 h-14 w-14 rounded-2xl border border-white/10 bg-gradient-to-br from-cyan-400/20 to-violet-500/20" />
                  <p className="text-sm text-slate-500">Run an audit to see results.</p>
                </div>
              )}

              {/* Audit tab */}
              {result && tab === 0 && (
                <div className="rise space-y-7">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1 text-cyan-300">
                      Confirmed {confirmedCount}
                    </span>
                    <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-amber-300">
                      Unclear {unclearCount}
                    </span>
                    <span className="rounded-full border border-rose-400/40 bg-rose-400/10 px-3 py-1 text-rose-300">
                      Missing {openMissing} open
                    </span>
                  </div>

                  <ul className="space-y-3">
                    {result.items.map((it) => (
                      <li
                        key={it.id}
                        className="rounded-xl border border-white/[0.06] bg-slate-950/50 p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={
                              it.status === "Confirmed" ? "text-cyan-300" : "text-amber-300"
                            }
                          >
                            {it.status}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-px ${priorityCls[it.priority]}`}
                          >
                            {it.priority}
                          </span>
                          <span className="text-slate-500">Owner: {it.owner}</span>
                          <button
                            onClick={() => jump(it.id)}
                            className="ml-auto text-cyan-300 underline underline-offset-4"
                          >
                            Show in source
                          </button>
                        </div>
                        <p className="mt-2 text-sm text-slate-100">{it.requirement}</p>
                        <p className="mt-1 text-xs italic text-slate-500">"{it.source_quote}"</p>
                        {it.note && <p className="mt-1 text-xs text-slate-400">Note: {it.note}</p>}
                      </li>
                    ))}
                  </ul>
                  <ReplyResync
                    result={result}
                    answers={answers}
                    originalText={auditedText}
                    onApplied={async (out) => {
                      setResult(out.result);
                      setBrief(out.result.brief);
                      setAnswers(out.answers);
                      setAuditedText(out.mergedText);
                      sfx("ok");
                      flash(`Re-synced (${out.changes.length} update${out.changes.length === 1 ? "" : "s"})`);
                      if (activeHistId) {
                        setHistory(
                          await updateHistory<Saved>(activeHistId, {
                            result: out.result,
                            text: out.mergedText,
                            answers: out.answers,
                          })
                        );
                     }
                   }}
                 />
                  <div>
                    <h3 className={`${label} mb-3`}>Fill the gaps</h3>
                    <ul className="space-y-3">
                      {result.missing.map((m) => {
                        const answered = !!answerOf(answers, m.id);
                        return (
                          <li key={m.id} className="space-y-2 rounded-xl bg-slate-950/50 p-3.5">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  answered
                                    ? "bg-cyan-300"
                                    : m.blocker
                                      ? "bg-rose-400"
                                      : "bg-amber-400"
                                }`}
                              />
                              <span className="text-slate-200">{m.item}</span>
                              {m.blocker && (
                                <span className="rounded-full border border-rose-500/30 px-2 py-px text-[10px] text-rose-300">
                                  Blocker
                                </span>
                              )}
                              <span className="ml-auto text-xs text-slate-500">
                                {m.owner} · {m.priority}
                              </span>
                            </div>
                            <input
                              value={answers[m.id] ?? ""}
                              onChange={(e) => void updateAnswer(m.id, e.target.value)}
                              placeholder="Type the answer once the client replies"
                              className={field}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}

              {/* Brief tab */}
              {result && brief && tab === 1 && (
                <div className="rise space-y-7">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {BRIEF_FIELDS.map((f) => (
                      <div key={f.key}>
                        <label className={label}>{f.label}</label>
                        <textarea
                          value={brief[f.key]}
                          onChange={(e) => updateBrief(f.key, e.target.value)}
                          rows={2}
                          className={`${field} mt-2`}
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <h3 className={`${label} mb-3`}>Builder checklist</h3>
                    {builder.length === 0 && (
                      <p className="text-sm text-slate-600">No builder tasks found.</p>
                    )}
                    <ul className="space-y-2">
                      {builder.map((b) => (
                        <li key={b.id}>
                          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-950/50 p-3 text-sm transition hover:bg-slate-950">
                            <input
                              type="checkbox"
                              checked={!!checked[b.id]}
                              onChange={(e) => {
                                sfx("tap");
                                setChecked({ ...checked, [b.id]: e.target.checked });
                              }}
                              className="h-4 w-4 accent-cyan-400"
                            />
                            <span
                              className={
                                checked[b.id] ? "text-slate-600 line-through" : "text-slate-200"
                              }
                            >
                              {b.label}
                            </span>
                            <span className="ml-auto text-xs text-slate-500">{b.p}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex items-center gap-5 rounded-xl bg-slate-950/50 p-4">
                    <Gauge value={stress.score} color={scoreColor(stress.score)} />
                    <div className="min-w-0 flex-1">
                      <p className={label}>Scope-to-timeline stress</p>
                      <p className="mt-1 text-lg font-semibold text-slate-100">{stress.label}</p>
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${stress.score}%`,
                            background: scoreColor(stress.score),
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <Negotiation result={result} brief={brief} answers={answers} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <button
                      onClick={() => copy(briefText(brief), "Brief copied")}
                      className={btn}
                    >
                      Copy brief
                    </button>
                    <button
                      onClick={() => copy(everythingText(), "Brief and questions copied")}
                      className={btn}
                    >
                      Copy everything
                    </button>
                    <button onClick={downloadTxt} className={btn}>
                      Download .txt
                    </button>
                  </div>

                  <button onClick={saveLead} disabled={!trusted} className={`${primary} w-full`}>
                    Save to lead queue (encrypted)
                  </button>
                </div>
              )}

              {/* Questions tab */}
              {result && tab === 2 && (
                <div className="rise space-y-8">
                  <div>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <h3 className={label}>Clarifying questions</h3>
                      <select
                        value={tone}
                        onChange={(e) => changeTone(e.target.value as Tone)}
                        className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                      >
                        {TONES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-3 flex flex-wrap gap-2">
                      <button
                        onClick={() =>
                          copy(
                            qs.map((q, i) => `${i + 1}. ${q}`).join("\n"),
                            "All questions copied"
                          )
                        }
                        className={btn}
                      >
                        Copy all questions
                      </button>
                      <button
                        onClick={() => copy(everythingText(), "Brief and questions copied")}
                        className={btn}
                      >
                        Copy everything
                      </button>
                    </div>
                    <ol className="space-y-2">
                      {qs.map((q, i) => (
                        <li
                          key={i}
                          className="flex items-start justify-between gap-3 rounded-xl bg-slate-950/50 p-3 text-sm text-slate-200"
                        >
                          <span>
                            <span className="mr-2 font-mono text-cyan-400">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            {q}
                          </span>
                          <button
                            onClick={() => copy(q, "Question copied")}
                            className="shrink-0 text-xs text-cyan-300 underline underline-offset-4"
                          >
                            Copy
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <div className="mb-4 flex items-center gap-5 rounded-xl bg-slate-950/50 p-4">
                      <Gauge value={risk.score} color={scoreColor(risk.score)} />
                      <div>
                        <p className={label}>Anti-ghosting sequencer</p>
                        <p className="mt-1 text-lg font-semibold text-slate-100">{risk.label}</p>
                        <p className="text-xs text-slate-500">Three reminders, spaced out</p>
                      </div>
                    </div>
                    <ul className="space-y-2">
                      {sequence.map((f, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between gap-4 rounded-xl bg-slate-950/50 p-3 text-sm text-slate-200"
                        >
                          <span className="flex items-center gap-3">
                            <span className="grid h-6 w-6 place-items-center rounded-full bg-cyan-400/10 text-[11px] text-cyan-300">
                              {i + 1}
                            </span>
                            {f.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-violet-400/10 px-2.5 py-0.5 text-xs text-violet-300">
                            {formatCountdown(f.hours)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => {
                        sfx("tap");
                        downloadFile(
                          "briefready-followups.ics",
                          buildIcs(sequence),
                          "text/calendar;charset=utf-8"
                        );
                      }}
                      className={`${btn} mt-4 w-full`}
                    >
                      Download staggered .ics (24h, 72h, 7d)
                    </button>
                  </div>

                  <div>
                    <h3 className={`${label} mb-3`}>Scope-lock receipt</h3>
                    <button onClick={makeReceipt} className={`${primary} w-full`}>
                      Generate scope-lock hash
                    </button>
                    {receipt && (
                      <>
                        <pre className="mt-4 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-white/[0.06] bg-slate-950 p-4 font-mono text-xs text-cyan-200">
                          {receipt}
                        </pre>
                        <button
                          onClick={() => copy(receipt, "Receipt copied")}
                          className={`${btn} mt-3 w-full`}
                        >
                          Copy scope receipt
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Handoff tab */}
              {result && brief && tab === 3 && (
                <div className="rise space-y-5">
                  <ProposalSignoff
                    result={result}
                    brief={brief}
                    answers={answers}
                    channel={PRESETS[preset]}
                    originalText={auditedText}
                    onCopied={(msg) => {
                      sfx("tap");
                      flash(msg);
                    }}
                 />
                  <p className="text-sm text-slate-400">
                    Three packs built from the same audit. Answers from Fill the gaps appear in
                    each one.
                  </p>
                  <HandoffCard
                    title="Founder to team"
                    hint="Confirmed, unclear and missing items for sales or the team lead"
                    text={founderPack(result, brief, answers, PRESETS[preset])}
                    onCopy={() =>
                      copy(founderPack(result, brief, answers, PRESETS[preset]), "Founder pack copied")
                    }
                  />
                  <HandoffCard
                    title="Developer checklist"
                    hint="Builder tasks, open questions, and the definition of done"
                    text={developerPack(result, brief, answers)}
                    onCopy={() => copy(developerPack(result, brief, answers), "Developer pack copied")}
                  />
                  <HandoffCard
                    title="Client-facing scope summary"
                    hint="Safe to send. Contains no internal notes."
                    text={clientPack(result, answers, PRESETS[preset])}
                    onCopy={() => copy(clientPack(result, answers, PRESETS[preset]), "Client summary copied")}
                  />
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Lead queue: right slide-over */}
      {drawer && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={() => setDrawer(false)}
        >
          <aside
            className="rise h-full w-full max-w-md overflow-y-auto border-l border-white/[0.06] bg-slate-950 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Lead queue</h2>
                <p className="text-xs text-slate-500">Stored encrypted in this browser</p>
              </div>
              <button onClick={() => setDrawer(false)} className={btn}>
                Close
              </button>
            </div>
            {leads.length === 0 && <p className="text-sm text-slate-600">No saved leads yet.</p>}
            <ul className="space-y-3">
              {leads.map((l) => (
                <li key={l.id} className={`${panel} p-4`}>
                  <p className="text-sm text-slate-100">{l.brief.goal || "Untitled lead"}</p>
                  <p className="mt-1 text-xs text-slate-500">{new Date(l.at).toLocaleString()}</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => loadLead(l)} className={btn}>
                      Open
                    </button>
                    <button
                      onClick={() => persistLeads(leads.filter((x) => x.id !== l.id))}
                      className="rounded-lg border border-rose-500/30 px-3.5 py-2 text-sm text-rose-300 transition hover:bg-rose-500/10"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      {/* Devices modal */}
      {devOpen && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-6 backdrop-blur-sm"
          onClick={() => setDevOpen(false)}
        >
          <div className={`${panel} rise w-full max-w-md`} onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Trusted devices</h2>
                <p className="text-xs text-slate-500">Demo list, stored in this browser</p>
              </div>
              <button onClick={() => setDevOpen(false)} className={btn}>
                Close
              </button>
            </div>
            {devices.length === 0 && (
              <p className="text-sm text-slate-600">No devices registered.</p>
            )}
            <ul className="space-y-2">
              {devices.map((d, i) => {
                const isCurrent = d.id === currentId;
                return (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm text-slate-100">
                        {d.label || `Device ${i + 1}`}
                        {isCurrent && (
                          <span className="rounded-full bg-cyan-400/10 px-2 py-0.5 text-[10px] text-cyan-300">
                            This device
                          </span>
                        )}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-500">{d.id.slice(0, 8)}…</p>
                    </div>
                    <button
                      onClick={() => revoke(d.id)}
                      className="shrink-0 rounded-lg border border-rose-500/30 px-3 py-1.5 text-sm text-rose-300 transition hover:bg-rose-500/10"
                    >
                      Revoke
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Device approval gate */}
      {!trusted && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/90 p-6 backdrop-blur-md">
          <div className={`${panel} rise w-full max-w-sm border-cyan-400/20`}>
            <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-cyan-400/30 to-violet-500/30">
              <span className="h-3 w-3 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
            </div>
            <h2 className="text-lg font-semibold text-slate-100">New device detected</h2>
            <p className="mt-2 mb-6 text-sm leading-relaxed text-slate-400">
              This device isn't registered. Enter the admin approval code to unlock saving and
              auditing.
            </p>
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setCodeErr(false);
              }}
              onKeyDown={(e) => e.key === "Enter" && approve(code)}
              placeholder="Admin approval code"
              className={`${field} ${codeErr ? "border-rose-500/60" : ""}`}
            />
            {codeErr && <p className="mt-2 text-xs text-rose-400">Incorrect code.</p>}
            <button onClick={() => approve(code)} className={`${primary} mt-4 w-full`}>
              Approve device
            </button>
            {demoAvailable && (
              <button onClick={() => approve("", true)} className={`${btn} mt-2.5 w-full`}>
                 Enter Judge Demo Mode
              </button>
            )}

          </div>
        </div>
      )}

      {toast && (
        <div className="rise fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-cyan-400/30 bg-slate-900/90 px-5 py-2.5 text-sm text-cyan-200 shadow-[0_0_24px_-6px_rgba(34,211,238,0.5)] backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
