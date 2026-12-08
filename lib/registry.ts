// Server-side record of approved and revoked devices (server only).
// Stored in a JSON file: ./.data/devices.json locally, or the OS temp folder if that is read-only.
// NOTE: on Vercel the filesystem is temporary, so for production use a real store (e.g. Upstash Redis / Vercel KV).
import fs from "fs";
import os from "os";
import path from "path";

export interface DeviceRecord {
  id: string;
  label: string;
  approvedAt: string;
  revoked: boolean;
  revokedAt?: string;
}

function storePath(): string {
  const dir = path.join(process.cwd(), ".data");
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return path.join(dir, "devices.json");
  } catch {
    return path.join(os.tmpdir(), "briefready-devices.json");
  }
}

function read(): DeviceRecord[] {
  try {
    return JSON.parse(fs.readFileSync(storePath(), "utf8")) as DeviceRecord[];
  } catch {
    return [];
  }
}

function write(list: DeviceRecord[]): void {
  try {
    fs.writeFileSync(storePath(), JSON.stringify(list.slice(0, 200), null, 2));
  } catch {
    /* ignore write errors; the signed cookie still works */
  }
}

export function listDevices(): DeviceRecord[] {
  return read();
}

export function registerDeviceRecord(id: string, label: string): void {
  write([{ id, label, approvedAt: new Date().toISOString(), revoked: false }, ...read()]);
}

export function isRevoked(id: string): boolean {
  return read().some((d) => d.id === id && d.revoked);
}

export function revokeDeviceRecord(id: string): void {
  const list = read();
  if (!list.some((d) => d.id === id)) {
    list.unshift({ id, label: "Unknown device", approvedAt: new Date().toISOString(), revoked: false });
  }
  write(
    list.map((d) => (d.id === id ? { ...d, revoked: true, revokedAt: new Date().toISOString() } : d))
  );
}