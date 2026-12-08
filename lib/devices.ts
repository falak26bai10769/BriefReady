export interface Device {
  id: string;
  name: string;
  addedAt: string;
  lastSeen: string;
}

const KEY = "br_devices";
export const CURRENT_KEY = "device_id";

// Reads the browser and OS from the user agent, e.g. "Chrome on Windows".
export function describeDevice(): string {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${browser} on ${os}`;
}

export function loadDevices(): Device[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as Device[];
  } catch {
    return [];
  }
}

function save(list: Device[]): Device[] {
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function registerDevice(id: string): Device[] {
  const now = new Date().toISOString();
  const rest = loadDevices().filter((d) => d.id !== id);
  return save([{ id, name: describeDevice(), addedAt: now, lastSeen: now }, ...rest]);
}

// Registers a device that was approved before this list existed, or refreshes lastSeen.
export function ensureDevice(id: string): Device[] {
  const list = loadDevices();
  if (!list.some((d) => d.id === id)) return registerDevice(id);
  const now = new Date().toISOString();
  return save(list.map((d) => (d.id === id ? { ...d, lastSeen: now } : d)));
}

export function revokeDevice(id: string): Device[] {
  return save(loadDevices().filter((d) => d.id !== id));
}
