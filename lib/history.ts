const KEY = "audit-history";
const MAX_ITEMS = 10;

export type SavedAudit<T> = {
  id: string;
  title: string;
  savedAt: string;
  result: T;
};

export function loadHistory<T>(): SavedAudit<T>[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveToHistory<T>(result: T, title: string): SavedAudit<T>[] {
  const item: SavedAudit<T> = {
    id: crypto.randomUUID(),
    title,
    savedAt: new Date().toLocaleString(),
    result,
  };
  const next = [item, ...loadHistory<T>()].slice(0, MAX_ITEMS);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function clearHistory() {
  localStorage.removeItem(KEY);
}
export function updateHistory<T>(id: string, result: T): SavedAudit<T>[] {
  const next = loadHistory<T>().map((item) =>
    item.id === id ? { ...item, result } : item
  );
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
