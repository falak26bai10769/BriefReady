"use client";

import { useState } from "react";

export default function CopyBrief({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={handleCopy}
      className="rounded border px-3 py-2 text-sm hover:bg-gray-100"
    >
      {copied ? "Copied!" : "Copy brief"}
    </button>
  );
}
