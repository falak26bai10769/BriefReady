"use client";

import type { Device } from "@/lib/devices";

export default function DevicesDrawer({
  open,
  devices,
  currentId,
  onClose,
  onRevoke,
}: {
  open: boolean;
  devices: Device[];
  currentId: string;
  onClose: () => void;
  onRevoke: (id: string) => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/70"
      onClick={onClose}
    >
      <aside
        className="max-h-[85vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border-t border-lime-300/30 bg-neutral-950 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-neutral-700" />
        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-serif text-lg text-lime-300">Trusted devices</h2>
          <button onClick={onClose} className="text-sm text-neutral-400 hover:text-lime-200">
            Close
          </button>
        </div>

        {devices.length === 0 && (
          <p className="text-sm text-neutral-600">No devices registered.</p>
        )}

        <ul className="space-y-3">
          {devices.map((d, i) => {
            const isCurrent = d.id === currentId;
            return (
              <li
                key={d.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm text-lime-50">
                    Device {i + 1}
                    {isCurrent && (
                      <span className="rounded-full bg-lime-300/15 px-2 py-0.5 text-[10px] text-lime-300">
                        This device
                      </span>
                    )}
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-neutral-500">
                    {d.id.slice(0, 8)}…
                  </p>
                </div>
                <button
                  onClick={() => onRevoke(d.id)}
                  className="shrink-0 rounded-full border border-rose-500/40 px-4 py-2 text-sm text-rose-300 hover:bg-rose-500/10"
                >
                  Revoke
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
