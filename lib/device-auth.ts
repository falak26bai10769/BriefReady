import { createHmac, timingSafeEqual } from "crypto";
import { isRevoked } from "@/lib/registry";

export const DEVICE_COOKIE = "br_device";

export function signDevice(id: string): string {
  const secret = process.env.DEVICE_SECRET;
  if (!secret) throw new Error("DEVICE_SECRET is not set");
  return `${id}.${createHmac("sha256", secret).update(id).digest("hex")}`;
}

/** Returns the device id if the token's signature is valid (ignores revocation). */
export function deviceIdFromToken(token: string | undefined): string | null {
  if (!token) return null;
  const [id, sig] = token.split(".");
  if (!id || !sig) return null;
  let expected: string;
  try {
    expected = signDevice(id).split(".")[1];
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

/** Valid = correctly signed AND not revoked. */
export function isValidDeviceToken(token: string | undefined): boolean {
  const id = deviceIdFromToken(token);
  return !!id && !isRevoked(id);
}