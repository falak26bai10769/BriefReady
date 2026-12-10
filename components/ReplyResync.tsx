"use client";

import { useState } from "react";
import type { AuditResult } from "@/lib/types";
import type { ResyncChange, ResyncOutput } from "@/lib/resync";
import { field, label, primary } from "@/components/Parts";

export default function ReplyResync({
  result,
  answers,
  originalText,
  onApplied,
}: {
  result: AuditResult;
  answers: Record<string, string>;
  originalText: string;
  onApplied: (out: ResyncOutput) => void;
}) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [changes, setChanges] = useState<ResyncChange[]>([]);

  const handleResync = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/resync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result, answers, reply, originalText }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Re-sync failed");
      setChanges(data.changes ?? []);
      setReply("");
      onApplied(data as ResyncOutput);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-cyan-400/20 bg-cyan-950/10 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className={`${label} text-cyan-300`}>Follow-Up Client Reply Re-Sync</p>
        <span className="text-[11px] text-slate-500">Auto-fills blockers &amp; upgrades scope</span>
      </div>

      <textarea
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        rows={3}
        placeholder="Paste client's reply here (e.g. 'Budget 150000 h, Razorpay use krna h, Friday 18 Dec tak chahiye')…"
        className={`${field} resize-none`}
      />

      {err && <p className="text-xs text-rose-400">{err}</p>}

      <button
        type="button"
        onClick={handleResync}
        disabled={busy || !reply.trim()}
        className={`${primary} w-full`}
      >
        {busy ? "Re-Syncing Scope…" : "Parse Reply & Re-Sync Audit"}
      </button>

      {changes.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            Scope Change Log ({changes.length})
          </p>
          <ul className="space-y-1 text-xs text-slate-200">
            {changes.map((c, i) => (
              <li key={i} className="flex items-start justify-between gap-2">
                <span>• {c.label}</span>
                <span className="font-mono text-[11px] text-emerald-300">{c.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
