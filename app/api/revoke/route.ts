import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEVICE_COOKIE, deviceIdFromToken, isValidDeviceToken } from "@/lib/device-auth";
import { revokeDeviceRecord } from "@/lib/registry";

// Any approved device can revoke any device (including itself).
export async function POST(req: Request) {
  const jar = await cookies();
  const token = jar.get(DEVICE_COOKIE)?.value;
  if (!isValidDeviceToken(token)) {
    return NextResponse.json({ error: "Device not approved" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Missing device id" }, { status: 400 });

  revokeDeviceRecord(id);
  const self = deviceIdFromToken(token) === id;
  if (self) jar.delete(DEVICE_COOKIE);
  return NextResponse.json({ ok: true, self });
}