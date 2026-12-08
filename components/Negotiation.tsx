"use client";

import type { AuditResult, Brief } from "@/lib/types";
import { panel, label, btn, beep } from "@/components/Parts";

export default function Negotiation({
  result,
  brief,
  answers,
}: {
  result: AuditResult;
  brief: Brief;
  answers: Record<string, string>;
}) {
  const openBlockers = result.missing.filter((m) => m.blocker && !answers[m.id]?.trim());
  const unclearCount = result.items.filter((i) => i.status !== "Confirmed").length;

  const counterReply = [
    `Thanks for sharing the details! Before locking the final quote (${brief.budget}) and timeline (${brief.timeline}), let's confirm ${openBlockers.length || "these"} key points:`,
    ...openBlockers.map((b, i) => `${i + 1}. ${b.item}`),
    "",
    "Once confirmed, I'll freeze v1 scope and share the milestone schedule.",
  ].join("\n");

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className={panel}>
        <div className="flex items-center justify-between">
          <p className={label}>Negotiation & Scope Guard</p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(counterReply);
              beep(740, 0.1);
            }}
            className={btn}
          >
            Copy Counter-Reply
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          {openBlockers.length > 0
            ? `Hold fixed pricing until ${openBlockers.length} blocker(s) and ${unclearCount} unclear term(s) are clarified.`
            : "All P1 blockers answered — safe to lock fixed scope and deposit."}
        </p>
        <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-slate-950/70 p-3 font-mono text-xs text-slate-300">
          {counterReply}
        </pre>
      </div>

      <div className={panel}>
        <p className={label}>Client Dependencies</p>
        <ul className="mt-3 space-y-2 text-xs text-slate-300">
          {result.missing
            .filter((m) => m.owner === "Client")
            .map((m) => {
              const done = !!answers[m.id]?.trim();
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-slate-950/50 px-3 py-2"
                >
                  <span className={done ? "text-slate-500 line-through" : "text-slate-200"}>
                    {m.item}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      done
                        ? "bg-emerald-500/15 text-emerald-300"
                        : m.blocker
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {done ? "Resolved" : m.blocker ? "Blocker" : "Pending"}
                  </span>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}
