"use client";

import { useState } from "react";
import type { Brief } from "@/lib/exportBrief";

const FIELDS = [
  { key: "goal", label: "Goal" },
  { key: "deliverables", label: "Deliverables (separate with ;)" },
  { key: "timeline", label: "Timeline" },
  { key: "budget", label: "Budget" },
  { key: "tech", label: "Tech" },
  { key: "dod", label: "Definition of done" },
];

function toInput(value: Brief[string]): string {
  return Array.isArray(value) ? value.join("; ") : value ?? "";
}

export default function FillGaps({
  brief,
  onUpdate,
}: {
  brief: Brief;
  onUpdate: (brief: Brief) => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, toInput(brief[f.key])]))
  );
  const [saved, setSaved] = useState(false);

  function handleSave() {
    const next: Brief = { ...brief };
    for (const f of FIELDS) {
      const text = draft[f.key].trim();
      if (!text) {
        next[f.key] = undefined;
      } else if (Array.isArray(brief[f.key])) {
        next[f.key] = text.split(";").map((s) => s.trim()).filter(Boolean);
      } else {
        next[f.key] = text;
      }
    }
    onUpdate(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <section className="mt-8 rounded-lg border p-4">
      <h2 className="text-lg font-semibold">Fill in the gaps</h2>
      <p className="text-sm text-slate-500">
        Type the client's answers. Empty fields stay "To be confirmed".
      </p>
      <div className="mt-4 space-y-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-sm">
            <span className="font-medium">{f.label}</span>
            <input
              value={draft[f.key]}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </label>
        ))}
      </div>
      <button
        onClick={handleSave}
        className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
      >
        {saved ? "Saved!" : "Update brief"}
      </button>
    </section>
  );
}
