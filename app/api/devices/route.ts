import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEVICE_COOKIE, isValidDeviceToken } from "@/lib/device-auth";
import { listDevices } from "@/lib/registry";

export async function GET() {
  const jar = await cookies();
  if (!isValidDeviceToken(jar.get(DEVICE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Device not approved" }, { status: 401 });
  }
  return NextResponse.json({ devices: listDevices() });
}