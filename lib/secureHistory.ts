// Past audits, stored AES-GCM encrypted in this browser (same helper as the Lead queue).
// Old plain-text entries from lib/history.ts ("audit-history") are migrated automatically.
import { decryptJSON, encryptJSON } from "@/lib/crypto";

const KEY = "br_history_enc";
const LEGACY_KEY = "audit-history";
const MAX_ITEMS = 10;

export type SavedAudit<T> = {
  id: string;
  title: string;
  savedAt: string;
  result: T;
};

const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

async function readEncrypted<T>(): Promise<SavedAudit<T>[]> {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  // decryptJSON returns null (it does not throw) when the data cannot be read.
  const list = await decryptJSON<SavedAudit<T>[]>(raw);
  if (!list || !Array.isArray(list)) {
    localStorage.removeItem(KEY); // unreadable (key changed or data damaged)
    return [];
  }
  return list;
}

async function writeEncrypted<T>(list: SavedAudit<T>[]): Promise<void> {
  localStorage.setItem(KEY, await encryptJSON(list));
}

export async function loadHistory<T>(): Promise<SavedAudit<T>[]> {
  if (typeof window === "undefined") return [];
  let list = await readEncrypted<T>();

  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) {
    try {
      const old = JSON.parse(legacy) as SavedAudit<T>[];
      list = [...list, ...old].slice(0, MAX_ITEMS);
      await writeEncrypted(list);
    } catch {
      /* ignore unreadable legacy data */
    }
    localStorage.removeItem(LEGACY_KEY); // plain-text copy is removed after migration
  }
  return list;
}

export async function saveToHistory<T>(result: T, title: string): Promise<SavedAudit<T>[]> {
  const item: SavedAudit<T> = {
    id: newId(),
    title,
    savedAt: new Date().toLocaleString(),
    result,
  };
  const next = [item, ...(await readEncrypted<T>())].slice(0, MAX_ITEMS);
  await writeEncrypted(next);
  return next;
}

export async function updateHistory<T>(id: string, result: T): Promise<SavedAudit<T>[]> {
  const next = (await readEncrypted<T>()).map((it) => (it.id === id ? { ...it, result } : it));
  await writeEncrypted(next);
  return next;
}

export function clearHistory(): void {
  localStorage.removeItem(KEY);
  localStorage.removeItem(LEGACY_KEY);
}