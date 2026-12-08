"use client";

import { useState } from "react";

// Put your picture at public/logo.svg (or change LOGO below).
// If the file is missing, the "B" tile is shown instead.
const LOGO = "/logo.svg";

export default function Splash({ onEnter }: { onEnter: () => void }) {
  const [imgOk, setImgOk] = useState(true);

  return (
    <main className="texture grid min-h-screen place-items-center bg-slate-950 p-6 text-slate-300">
      <div className="rise flex max-w-sm flex-col items-center text-center">
        {imgOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={LOGO}
            alt="BriefReady logo"
            onError={() => setImgOk(false)}
            className="h-32 w-32 rounded-3xl object-cover shadow-[0_0_40px_-8px_rgba(34,211,238,0.7)]"
          />
        ) : (
          <div className="grid h-32 w-32 place-items-center rounded-3xl bg-gradient-to-br from-cyan-400 to-violet-500 text-6xl font-bold text-slate-950 shadow-[0_0_40px_-8px_rgba(34,211,238,0.7)]">
            B
          </div>
        )}

        <h1 className="glow-title mt-6 text-4xl font-bold tracking-tight text-cyan-200">
          BriefReady
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Turn a raw client message into a verified brief.
        </p>

        <button
          onClick={onEnter}
          className="mt-8 rounded-lg bg-gradient-to-r from-cyan-400 to-sky-500 px-10 py-3 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_-8px_rgba(34,211,238,0.6)] transition hover:brightness-110 active:scale-[0.98]"
        >
          Enter
        </button>
      </div>
    </main>
  );
}