"use client";

import { useRef, useState } from "react";
import { createWorker } from "tesseract.js";

export default function MediaIngest({
  disabled,
  onExtracted,
}: {
  disabled?: boolean;
  onExtracted: (text: string, meta: { kind: string; fileName: string; mock: boolean }) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");

  /** Upscales small chat screenshots 2x with high-contrast grayscale so Tesseract reads cleanly. */
  const preprocessImage = (file: File): Promise<Blob | File> =>
    new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = img.width < 1200 ? 2 : 1.5;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.filter = "grayscale(100%) contrast(155%) brightness(105%)";
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        canvas.toBlob((blob) => resolve(blob || file), "image/png");
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });

  const runBrowserOcr = async (file: File): Promise<string> => {
    setStatus(`Enhancing & reading ${file.name}…`);
    const enhanced = await preprocessImage(file);
    const worker = await createWorker("eng");
    try {
      const ret = await worker.recognize(enhanced);
      return ret.data.text
        .split("\n")
        .map((line) => line.replace(/[^\S\r\n]+/g, " ").trim())
        .filter((line) => line.length > 1)
        .join("\n")
        .trim();
    } finally {
      await worker.terminate();
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr("");
    setStatus(`Processing ${file.name}…`);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/ingest", { method: "POST", body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to process file");

      if (data.mock && file.type.startsWith("image/")) {
        const ocrText = await runBrowserOcr(file);
        if (!ocrText) {
          throw new Error("No clear text found. Crop closer to the chat message and try again.");
        }
        onExtracted(ocrText, { kind: "screenshot (OCR)", fileName: file.name, mock: false });
        setStatus(`Extracted text from ${file.name} — review & edit if needed`);
        return;
      }

      onExtracted(data.text, {
        kind: data.kind,
        fileName: file.name,
        mock: Boolean(data.mock),
      });
      setStatus(
        data.mock
          ? `Audio file loaded (${file.name}). For live voice-to-text without an API key, click Record Voice Note.`
          : `Extracted ${data.kind} (${file.name})`
      );
    } catch (e) {
      setErr((e as Error).message);
      setStatus("");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const toggleMic = () => {
    if (recording && recRef.current) {
      recRef.current.stop();
      setRecording(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: {
          results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (e: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: {
          results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (e: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setErr("Live voice recording requires Chrome or Edge.");
      return;
    }

    setErr("");
    const rec = new SR();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;

    let transcript = "";
    rec.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        parts.push(e.results[i][0].transcript.trim());
      }
      transcript = parts.filter(Boolean).join(" ");
      if (transcript) {
        onExtracted(transcript, {
          kind: "live voice-note",
          fileName: `Microphone (${voiceLang})`,
          mock: false,
        });
      }
    };

    rec.onerror = (e) => {
      setErr(`Mic error: ${e.error}`);
      setRecording(false);
    };

    rec.onend = () => {
      setRecording(false);
      if (transcript) {
        setStatus("Voice note transcribed — review text below before auditing");
      }
    };

    recRef.current = rec;
    setRecording(true);
    setStatus(`Listening (${voiceLang === "hi-IN" ? "Hindi" : "English / Hinglish"})… speak clearly, then click Stop`);
    rec.start();
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!disabled && !busy) void handleFile(e.dataTransfer.files?.[0]);
      }}
      className="rounded-xl border border-dashed border-cyan-400/25 bg-slate-950/50 p-3 transition hover:border-cyan-400/50"
    >
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,image/*,.ogg,.mp3,.wav,.m4a"
        onChange={(e) => void handleFile(e.target.files?.[0])}
        className="hidden"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-200">
            Voice Note &amp; Chat Screenshot Ingestion
          </p>
          <p className="text-[11px] text-slate-500">
            Crop screenshots closely to the message for sharpest OCR, or record live voice
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN")}
            disabled={recording}
            className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-300 focus:outline-none"
            title="Voice recognition language"
          >
            <option value="en-IN">Mic: EN / Hinglish</option>
            <option value="hi-IN">Mic: Hindi</option>
          </select>
          <button
            type="button"
            disabled={disabled || busy}
            onClick={toggleMic}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
              recording
                ? "border-rose-400/60 bg-rose-500/20 text-rose-200 animate-pulse"
                : "border-violet-400/30 bg-violet-400/10 text-violet-200 hover:bg-violet-400/20"
            }`}
          >
            {recording ? "Stop Recording" : "Record Voice Note"}
          </button>
          <button
            type="button"
            disabled={disabled || busy || recording}
            onClick={() => inputRef.current?.click()}
            className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-40"
          >
            {busy ? "Extracting…" : "Upload Screenshot"}
          </button>
        </div>
      </div>
      {status && <p className="mt-2 text-[11px] text-emerald-300">{status}</p>}
      {err && <p className="mt-2 text-[11px] text-rose-400">{err}</p>}
    </div>
  );
}
